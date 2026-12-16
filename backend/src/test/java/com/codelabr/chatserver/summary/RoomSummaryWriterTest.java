package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RoomSummaryWriterTest {

    private static final Instant NOW = Instant.parse("2026-12-16T10:00:00Z");

    private final RoomSummarySegmentRepository segments = mock(RoomSummarySegmentRepository.class);
    private final RoomSummaryStateRepository states = mock(RoomSummaryStateRepository.class);
    private final RoomSummaryWriter writer = new RoomSummaryWriter(segments, states, Clock.fixed(NOW, ZoneOffset.UTC));

    private static RoomSummaryWriter.SegmentDraft draft(long from, long to, RoomSummarySegment.Trigger trigger) {
        return new RoomSummaryWriter.SegmentDraft(7, from, to, NOW, NOW, (int) (to - from),
                new SummaryContent("o", List.of(), List.of(), List.of(), List.of()), "en", trigger, "m", "1",
                100, 20, 1500, 1);
    }

    private RoomSummaryState savedState() {
        ArgumentCaptor<RoomSummaryState> state = ArgumentCaptor.forClass(RoomSummaryState.class);
        verify(states).save(state.capture());
        return state.getValue();
    }

    @Test
    void aNewSegmentStartsTheStateAndMovesTheWatermark() {
        when(segments.findByRoomIdAndToMessageId(7L, 20L)).thenReturn(Optional.empty());
        when(segments.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(states.findByRoomId(7L)).thenReturn(Optional.empty());

        RoomSummarySegment saved = writer.saveSegment(draft(10, 20, RoomSummarySegment.Trigger.SCHEDULED));

        assertThat(saved.getStatus()).isEqualTo(RoomSummarySegment.Status.READY);
        assertThat(saved.getContent()).containsEntry("overview", "o");
        RoomSummaryState state = savedState();
        assertThat(state.getRoomId()).isEqualTo(7L);
        assertThat(state.getLastSummarizedMessageId()).isEqualTo(20L);
        assertThat(state.getLastRunAt()).isEqualTo(NOW);
    }

    @Test
    void regeneratingReplacesTheSegmentWithoutMovingTheWatermarkBackOrCountingAsARun() {
        RoomSummarySegment stale = RoomSummarySegment.builder().roomId(7L).fromMessageId(10L).toMessageId(20L)
                .status(RoomSummarySegment.Status.STALE).build();
        when(segments.findByRoomIdAndToMessageId(7L, 20L)).thenReturn(Optional.of(stale));
        when(segments.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        Instant lastRun = NOW.minusSeconds(600);
        when(states.findByRoomId(7L)).thenReturn(Optional.of(RoomSummaryState.builder().roomId(7L)
                .lastSummarizedMessageId(50L).lastRunAt(lastRun).consecutiveFailures(2).build()));

        RoomSummarySegment saved = writer.saveSegment(draft(10, 20, RoomSummarySegment.Trigger.REGENERATE));

        assertThat(saved).isSameAs(stale);
        assertThat(saved.getStatus()).isEqualTo(RoomSummarySegment.Status.READY);
        RoomSummaryState state = savedState();
        assertThat(state.getLastSummarizedMessageId()).isEqualTo(50L);
        assertThat(state.getLastRunAt()).isEqualTo(lastRun);
        assertThat(state.getConsecutiveFailures()).isZero();
    }

    @Test
    void skippingNeverMovesTheWatermarkBack() {
        when(states.findByRoomId(7L)).thenReturn(Optional.of(RoomSummaryState.builder().roomId(7L)
                .lastSummarizedMessageId(50L).build()));

        writer.skipTo(7L, 40L);

        assertThat(savedState().getLastSummarizedMessageId()).isEqualTo(50L);
    }

    @Test
    void failuresBackOffExponentiallyUpToSixtyFourIntervals() {
        Duration interval = Duration.ofMinutes(30);
        when(states.findByRoomId(7L)).thenReturn(Optional.of(RoomSummaryState.builder().roomId(7L)
                .consecutiveFailures(2).build()));

        assertThat(writer.recordFailure(7L, interval)).isEqualTo(3);
        assertThat(savedState().getBackoffUntil()).isEqualTo(NOW.plus(interval.multipliedBy(8)));

        assertThat(RoomSummaryWriter.backoff(interval, 1)).isEqualTo(interval.multipliedBy(2));
        assertThat(RoomSummaryWriter.backoff(interval, 6)).isEqualTo(interval.multipliedBy(64));
        assertThat(RoomSummaryWriter.backoff(interval, 40)).isEqualTo(interval.multipliedBy(64));
    }
}
