package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.dto.RoomSummaryCatchUpDTO;
import com.codelabr.chatserver.dto.RoomSummaryPageDTO;
import com.codelabr.chatserver.dto.RoomSummarySegmentDTO;
import com.codelabr.chatserver.dto.RoomSummaryStateDTO;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.repository.UserRoomSettingsRepository;
import com.codelabr.chatserver.service.SettingsService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * Summaries as a member sees them. A member sees READY segments only while the feature is available, they have
 * summaries on for the room's type and the room allows them; a segment that starts before the member's cleared
 * history is hidden from them.
 */
@Service
@RequiredArgsConstructor
public class RoomSummaryQueryService {

    public static final int DEFAULT_PAGE_SIZE = 10;
    public static final int MAX_PAGE_SIZE = 30;
    /** Unread messages before the "you missed" card appears. */
    public static final int CATCH_UP_THRESHOLD = 20;
    static final int CATCH_UP_SEGMENTS = 5;

    private final RoomSummaryAccess access;
    private final SummaryEligibility eligibility;
    private final SummaryJobPublisher publisher;
    private final SettingsService settingsService;
    private final RoomSummarySegmentRepository segmentRepository;
    private final RoomSummaryStateRepository stateRepository;
    private final MessageRepository messageRepository;
    private final UserRoomSettingsRepository userRoomSettingsRepository;

    @Transactional(readOnly = true)
    public RoomSummaryPageDTO list(String keycloakId, Long roomId, Long before, Integer limit) {
        RoomSummaryAccess.Context context = access.resolve(keycloakId, roomId, false);
        RoomSummaryStateDTO state = state(context);
        if (!canRead(state)) {
            return RoomSummaryPageDTO.builder().segments(List.of()).state(state).build();
        }
        int size = Math.clamp(limit == null ? DEFAULT_PAGE_SIZE : limit, 1, MAX_PAGE_SIZE);
        List<RoomSummarySegment> rows = segmentRepository.findVisible(roomId, historyCutoff(context),
                before != null ? before : Long.MAX_VALUE, PageRequest.of(0, size + 1));
        boolean more = rows.size() > size;
        List<RoomSummarySegment> page = more ? rows.subList(0, size) : rows;
        return RoomSummaryPageDTO.builder()
                .segments(page.stream().map(this::toDto).toList())
                .nextCursor(more ? page.getLast().getToMessageId() : null)
                .state(state)
                .build();
    }

    @Transactional(readOnly = true)
    public RoomSummaryCatchUpDTO catchUp(String keycloakId, Long roomId) {
        RoomSummaryAccess.Context context = access.resolve(keycloakId, roomId, false);
        if (!eligibility.isFeatureAvailable() || !context.enabledForUser()
                || Boolean.TRUE.equals(context.room().getSummariesDisabled())) {
            return RoomSummaryCatchUpDTO.builder().unreadCount(0).segments(List.of()).build();
        }
        long userId = context.user().getId();
        long lastRead = orZero(userRoomSettingsRepository.getLastReadMessageId(userId, roomId));
        long cutoff = historyCutoff(context);
        long after = Math.max(lastRead, cutoff);
        long unread = messageRepository.countUnreadByRoomIdAndUserId(roomId, userId, after);
        List<RoomSummarySegmentDTO> segments = unread < CATCH_UP_THRESHOLD ? List.of()
                : segmentRepository.findVisibleAfter(roomId, cutoff, after, PageRequest.of(0, CATCH_UP_SEGMENTS))
                        .stream().map(this::toDto).toList();
        return RoomSummaryCatchUpDTO.builder()
                .unreadCount(unread)
                .lastReadMessageId(after)
                .segments(segments)
                .build();
    }

    @Transactional(readOnly = true)
    public RoomSummaryStateDTO state(RoomSummaryAccess.Context context) {
        ServerSettingsDTO settings = settingsService.getServerSettings();
        Long roomId = context.room().getId();
        boolean available = eligibility.isFeatureAvailable();
        boolean enabled = context.enabledForUser();
        boolean roomDisabled = Boolean.TRUE.equals(context.room().getSummariesDisabled());
        RoomSummaryStateDTO.RoomSummaryStateDTOBuilder state = RoomSummaryStateDTO.builder()
                .available(available)
                .enabledForUser(enabled)
                .roomDisabled(roomDisabled)
                .canManage(context.canManage())
                .manualPerHour(orZero(settings.getSummaryManualPerHour()))
                .manualPerDay(orZero(settings.getSummaryManualPerDay()))
                .manualMinNewMessages(orZero(settings.getSummaryManualMinNewMessages()));
        if (!available || !enabled || roomDisabled) {
            return state.build();
        }
        Optional<RoomSummaryState> row = stateRepository.findByRoomId(roomId);
        long pending = messageRepository.countSummarizableAfter(roomId,
                row.map(RoomSummaryState::getLastSummarizedMessageId).orElse(0L));
        Instant now = Instant.now();
        Instant lastRun = row.map(RoomSummaryState::getLastRunAt).orElse(null);
        Instant nextScheduled = null;
        if (pending >= orZero(settings.getSummaryMinNewMessages())) {
            Instant due = lastRun == null ? now
                    : lastRun.plus(Duration.ofMinutes(orZero(settings.getSummaryIntervalMinutes())));
            nextScheduled = due.isAfter(now) ? due : now;
        }
        Instant cooldownUntil = lastRun == null ? null
                : lastRun.plus(Duration.ofMinutes(orZero(settings.getSummaryRoomCooldownMinutes())));
        return state
                .pendingMessages(pending)
                .queued(publisher.isQueued(roomId))
                .nextScheduledAt(nextScheduled)
                .cooldownUntil(cooldownUntil != null && cooldownUntil.isAfter(now) ? cooldownUntil : null)
                .build();
    }

    private RoomSummarySegmentDTO toDto(RoomSummarySegment segment) {
        RoomSummarySegmentDTO dto = RoomSummarySegmentDTO.fromEntity(segment);
        dto.setFirstMessageId(messageRepository.findFirstSummarizableId(segment.getRoomId(),
                segment.getFromMessageId(), segment.getToMessageId()));
        return dto;
    }

    private static boolean canRead(RoomSummaryStateDTO state) {
        return state.isAvailable() && state.isEnabledForUser() && !state.isRoomDisabled();
    }

    private long historyCutoff(RoomSummaryAccess.Context context) {
        return orZero(userRoomSettingsRepository.getHistoryDeletedAtMessageId(context.user().getId(),
                context.room().getId()));
    }

    private static long orZero(Long value) {
        return value == null ? 0L : value;
    }

    private static int orZero(Integer value) {
        return value == null ? 0 : value;
    }
}
