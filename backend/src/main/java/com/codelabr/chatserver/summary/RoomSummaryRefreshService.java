package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.dto.SummaryRefreshResultDTO;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.exception.SummaryLimitException;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.security.RateLimiter;
import com.codelabr.chatserver.service.SettingsService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

/**
 * "Summarize now". Checks run cheapest first and the caller's quota is spent only when a job is actually queued:
 * <ol>
 *   <li>feature available and LLM circuit closed, else 503;</li>
 *   <li>member with summaries on for the room, room allows them, button not switched off, else 404/403;</li>
 *   <li>too few new messages: {@code UP_TO_DATE}, no quota used;</li>
 *   <li>a job for the room is already waiting or running: {@code QUEUED}, no quota used;</li>
 *   <li>room cooldown since its last summary, else 429;</li>
 *   <li>too many manual jobs waiting across the server, else 503;</li>
 *   <li>the caller's hourly and daily quota (Redis token buckets, fail closed), else 429;</li>
 *   <li>queue a MANUAL job (highest priority): {@code QUEUED}.</li>
 * </ol>
 */
@Slf4j
@Service
public class RoomSummaryRefreshService {

    static final Duration UNAVAILABLE_RETRY = Duration.ofMinutes(5);
    static final Duration BUSY_RETRY = Duration.ofMinutes(1);

    private final RoomSummaryAccess access;
    private final SummaryEligibility eligibility;
    private final SummaryCircuitBreaker circuitBreaker;
    private final SummaryJobPublisher publisher;
    private final SettingsService settingsService;
    private final RoomSummaryStateRepository stateRepository;
    private final MessageRepository messageRepository;
    private final RateLimiter rateLimiter;
    private final Clock clock;

    @Autowired
    public RoomSummaryRefreshService(RoomSummaryAccess access, SummaryEligibility eligibility,
                                     SummaryCircuitBreaker circuitBreaker, SummaryJobPublisher publisher,
                                     SettingsService settingsService, RoomSummaryStateRepository stateRepository,
                                     MessageRepository messageRepository, RateLimiter rateLimiter) {
        this(access, eligibility, circuitBreaker, publisher, settingsService, stateRepository, messageRepository,
                rateLimiter, Clock.systemUTC());
    }

    RoomSummaryRefreshService(RoomSummaryAccess access, SummaryEligibility eligibility,
                              SummaryCircuitBreaker circuitBreaker, SummaryJobPublisher publisher,
                              SettingsService settingsService, RoomSummaryStateRepository stateRepository,
                              MessageRepository messageRepository, RateLimiter rateLimiter, Clock clock) {
        this.access = access;
        this.eligibility = eligibility;
        this.circuitBreaker = circuitBreaker;
        this.publisher = publisher;
        this.settingsService = settingsService;
        this.stateRepository = stateRepository;
        this.messageRepository = messageRepository;
        this.rateLimiter = rateLimiter;
        this.clock = clock;
    }

    public SummaryRefreshResultDTO refresh(String keycloakId, Long roomId) {
        if (!eligibility.isFeatureAvailable() || circuitBreaker.isOpen()) {
            throw new SummaryLimitException(HttpStatus.SERVICE_UNAVAILABLE, SummaryLimitException.UNAVAILABLE,
                    "Summaries are not available right now", UNAVAILABLE_RETRY);
        }
        RoomSummaryAccess.Context context = access.resolve(keycloakId, roomId, false);
        ServerSettingsDTO settings = settingsService.getServerSettings();
        int perHour = orZero(settings.getSummaryManualPerHour());
        int perDay = orZero(settings.getSummaryManualPerDay());
        if (!context.enabledForUser() || Boolean.TRUE.equals(context.room().getSummariesDisabled())
                || Boolean.TRUE.equals(context.room().getIsArchived()) || perHour <= 0 || perDay <= 0) {
            throw new AccessDeniedException("SUMMARIES_OFF", "Summaries are turned off for this room");
        }

        Optional<RoomSummaryState> state = stateRepository.findByRoomId(roomId);
        long watermark = state.map(RoomSummaryState::getLastSummarizedMessageId).orElse(0L);
        if (messageRepository.countSummarizableAfter(roomId, watermark)
                < Math.max(1, orZero(settings.getSummaryManualMinNewMessages()))) {
            return SummaryRefreshResultDTO.builder().status(SummaryRefreshResultDTO.UP_TO_DATE).build();
        }
        if (publisher.isQueued(roomId)) {
            return SummaryRefreshResultDTO.builder().status(SummaryRefreshResultDTO.QUEUED).build();
        }

        Instant now = clock.instant();
        Instant lastRun = state.map(RoomSummaryState::getLastRunAt).orElse(null);
        if (lastRun != null) {
            Instant cooldownUntil = lastRun.plus(Duration.ofMinutes(orZero(settings.getSummaryRoomCooldownMinutes())));
            if (cooldownUntil.isAfter(now)) {
                throw new SummaryLimitException(HttpStatus.TOO_MANY_REQUESTS, SummaryLimitException.ROOM_COOLDOWN,
                        "This room was summarized a moment ago", Duration.between(now, cooldownUntil));
            }
        }
        if (publisher.manualQueuedCount() >= Math.max(1, orZero(settings.getSummaryMaxQueuedManual()))) {
            throw new SummaryLimitException(HttpStatus.SERVICE_UNAVAILABLE, SummaryLimitException.BUSY,
                    "Summaries are busy; try again shortly", BUSY_RETRY);
        }

        RateLimiter.Decision day = rateLimiter.check("summary:manual:day:" + keycloakId, perDay, Duration.ofDays(1), true);
        if (!day.allowed()) {
            throw quota(day);
        }
        RateLimiter.Decision hour = rateLimiter.check("summary:manual:hour:" + keycloakId, perHour, Duration.ofHours(1),
                true);
        if (!hour.allowed()) {
            throw quota(hour);
        }

        publisher.publish(SummaryJob.manual(roomId));
        log.info("[Summary] Manual summary of room {} requested by {}", roomId, context.user().getUsername());
        return SummaryRefreshResultDTO.builder()
                .status(SummaryRefreshResultDTO.QUEUED)
                .remainingThisHour(hour.remaining())
                .remainingToday(day.remaining())
                .build();
    }

    private static SummaryLimitException quota(RateLimiter.Decision decision) {
        return new SummaryLimitException(HttpStatus.TOO_MANY_REQUESTS, SummaryLimitException.QUOTA,
                decision.unavailable() ? "Summaries are not available right now" : "Summary request limit reached",
                decision.retryAfter());
    }

    private static int orZero(Integer value) {
        return value == null ? 0 : value;
    }
}
