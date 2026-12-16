package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/**
 * The summary pipeline's writes. A segment and the room's watermark change in one transaction, and the
 * watermark only ever moves forward, so segments of a room never overlap.
 */
@Service
public class RoomSummaryWriter {

    /** Backoff after failures: interval × 2^failures, at most this many intervals. */
    static final int MAX_BACKOFF_INTERVALS = 64;

    private final RoomSummarySegmentRepository segmentRepository;
    private final RoomSummaryStateRepository stateRepository;
    private final Clock clock;

    @Autowired
    public RoomSummaryWriter(RoomSummarySegmentRepository segmentRepository,
                             RoomSummaryStateRepository stateRepository) {
        this(segmentRepository, stateRepository, Clock.systemUTC());
    }

    RoomSummaryWriter(RoomSummarySegmentRepository segmentRepository, RoomSummaryStateRepository stateRepository,
                      Clock clock) {
        this.segmentRepository = segmentRepository;
        this.stateRepository = stateRepository;
        this.clock = clock;
    }

    /** A segment ready to store: its range, what it shows, and the validated summary. */
    public record SegmentDraft(long roomId, long fromMessageId, long toMessageId, Instant firstMessageAt,
                               Instant lastMessageAt, int messageCount, SummaryContent content, String language,
                               RoomSummarySegment.Trigger trigger, String model, String promptVersion,
                               Integer inputTokens, Integer outputTokens, int durationMs, int attempts) {
    }

    /**
     * Stores a READY segment (replacing the one with the same end, when regenerating) and moves the watermark to
     * its end. A regeneration does not count as a run, so it does not delay the room's next scheduled summary.
     */
    @Transactional
    public RoomSummarySegment saveSegment(SegmentDraft draft) {
        RoomSummarySegment segment = segmentRepository
                .findByRoomIdAndToMessageId(draft.roomId(), draft.toMessageId())
                .orElseGet(RoomSummarySegment::new);
        segment.setRoomId(draft.roomId());
        segment.setFromMessageId(draft.fromMessageId());
        segment.setToMessageId(draft.toMessageId());
        segment.setFirstMessageAt(draft.firstMessageAt());
        segment.setLastMessageAt(draft.lastMessageAt());
        segment.setMessageCount(draft.messageCount());
        segment.setContent(draft.content().toMap());
        segment.setLanguage(draft.language());
        segment.setStatus(RoomSummarySegment.Status.READY);
        segment.setTriggerType(draft.trigger());
        segment.setModel(draft.model());
        segment.setPromptVersion(draft.promptVersion());
        segment.setInputTokens(draft.inputTokens());
        segment.setOutputTokens(draft.outputTokens());
        segment.setDurationMs(draft.durationMs());
        segment.setAttempts(draft.attempts());
        RoomSummarySegment saved = segmentRepository.save(segment);

        RoomSummaryState state = stateFor(draft.roomId());
        advance(state, draft.toMessageId());
        if (draft.trigger() != RoomSummarySegment.Trigger.REGENERATE) {
            state.setLastRunAt(clock.instant());
        }
        state.setConsecutiveFailures(0);
        state.setBackoffUntil(null);
        stateRepository.save(state);
        return saved;
    }

    /** Moves the watermark past messages that need no segment (only SYSTEM messages in the range). */
    @Transactional
    public void skipTo(long roomId, long messageId) {
        RoomSummaryState state = stateFor(roomId);
        advance(state, messageId);
        stateRepository.save(state);
    }

    /** Removes a stale segment whose messages are all gone. */
    @Transactional
    public void deleteSegment(long segmentId) {
        segmentRepository.deleteById(segmentId);
    }

    /** Counts a failed attempt and puts the room in backoff; returns the consecutive failure count. */
    @Transactional
    public int recordFailure(long roomId, Duration interval) {
        RoomSummaryState state = stateFor(roomId);
        int failures = state.getConsecutiveFailures() + 1;
        state.setConsecutiveFailures(failures);
        state.setBackoffUntil(clock.instant().plus(backoff(interval, failures)));
        stateRepository.save(state);
        return failures;
    }

    static Duration backoff(Duration interval, int failures) {
        long intervals = failures >= 7 ? MAX_BACKOFF_INTERVALS : Math.min(1L << failures, MAX_BACKOFF_INTERVALS);
        return interval.multipliedBy(intervals);
    }

    private RoomSummaryState stateFor(long roomId) {
        return stateRepository.findByRoomId(roomId)
                .orElseGet(() -> RoomSummaryState.builder().roomId(roomId).build());
    }

    private static void advance(RoomSummaryState state, long messageId) {
        if (messageId > state.getLastSummarizedMessageId()) {
            state.setLastSummarizedMessageId(messageId);
        }
    }
}
