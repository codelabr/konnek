package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.service.SettingsService;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/**
 * Every minute on one worker: queues the rooms whose interval has passed and that have enough new messages, and
 * the stale segments to regenerate. Each room keeps its own rhythm (due {@code summaryIntervalMinutes} after its
 * last summary), so load spreads out instead of peaking at fixed times. Nothing is queued while the feature is
 * off, the LLM circuit is open, or the queue already holds more than two runs' worth of jobs.
 */
@Slf4j
@Component
public class SummaryPlanner {

    private final SummaryEligibility eligibility;
    private final SummaryCircuitBreaker circuitBreaker;
    private final SummaryJobPublisher publisher;
    private final SettingsService settingsService;
    private final RoomSummaryStateRepository stateRepository;
    private final RoomSummarySegmentRepository segmentRepository;
    private final Clock clock;

    @Autowired
    public SummaryPlanner(SummaryEligibility eligibility, SummaryCircuitBreaker circuitBreaker,
                          SummaryJobPublisher publisher, SettingsService settingsService,
                          RoomSummaryStateRepository stateRepository, RoomSummarySegmentRepository segmentRepository) {
        this(eligibility, circuitBreaker, publisher, settingsService, stateRepository, segmentRepository,
                Clock.systemUTC());
    }

    SummaryPlanner(SummaryEligibility eligibility, SummaryCircuitBreaker circuitBreaker,
                   SummaryJobPublisher publisher, SettingsService settingsService,
                   RoomSummaryStateRepository stateRepository, RoomSummarySegmentRepository segmentRepository,
                   Clock clock) {
        this.eligibility = eligibility;
        this.circuitBreaker = circuitBreaker;
        this.publisher = publisher;
        this.settingsService = settingsService;
        this.stateRepository = stateRepository;
        this.segmentRepository = segmentRepository;
        this.clock = clock;
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    @SchedulerLock(name = "summary-plan", lockAtMostFor = "PT5M")
    public void plan() {
        try {
            int queued = planOnce();
            if (queued > 0) {
                log.info("[Summary] Queued {} summary job(s)", queued);
            }
        } catch (RuntimeException e) {
            log.error("[Summary] Planning failed: {}", e.getMessage(), e);
        }
    }

    /** Returns the number of jobs queued. */
    int planOnce() {
        if (!eligibility.isFeatureAvailable() || circuitBreaker.isOpen()) {
            return 0;
        }
        ServerSettingsDTO settings = settingsService.getServerSettings();
        int cap = positive(settings.getSummaryMaxRoomsPerRun(), 50);
        if (publisher.queueDepth() > 2L * cap) {
            log.info("[Summary] Queue backlog above {}; not adding more", 2 * cap);
            return 0;
        }
        Instant now = clock.instant();
        Duration interval = Duration.ofMinutes(positive(settings.getSummaryIntervalMinutes(), 30));
        int queued = 0;
        for (RoomSummaryStateRepository.DueRoom room : stateRepository.findDueRooms(now.minus(interval), now,
                now.minus(RoomSummaryGenerator.INITIAL_LOOKBACK), positive(settings.getSummaryMinNewMessages(), 10),
                cap)) {
            if (!publisher.isQueued(room.getRoomId())) {
                publisher.publish(SummaryJob.scheduled(room.getRoomId()));
                queued++;
            }
        }
        for (RoomSummarySegment stale : segmentRepository.findByStatusOrderByUpdatedAtAsc(
                RoomSummarySegment.Status.STALE, PageRequest.of(0, cap))) {
            if (!publisher.isQueued(stale.getRoomId())) {
                publisher.publish(SummaryJob.regenerate(stale.getRoomId(), stale.getId()));
                queued++;
            }
        }
        return queued;
    }

    private static int positive(Integer value, int fallback) {
        return value != null && value > 0 ? value : fallback;
    }
}
