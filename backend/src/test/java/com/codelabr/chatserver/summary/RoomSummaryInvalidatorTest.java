package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class RoomSummaryInvalidatorTest {

    private static final Instant NOW = Instant.parse("2026-12-16T10:00:00Z");
    private static final long ROOM = 7L;

    private final RoomSummarySegmentRepository segments = mock(RoomSummarySegmentRepository.class);
    private final MessageRepository messages = mock(MessageRepository.class);
    private final SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
    private final RoomSummaryInvalidator invalidator = new RoomSummaryInvalidator(segments, messages, messaging,
            Clock.fixed(NOW, ZoneOffset.UTC));

    private void covering(long messageId) {
        RoomSummarySegment segment = RoomSummarySegment.builder().roomId(ROOM).fromMessageId(10L)
                .toMessageId(20L).build();
        segment.setId(5L);
        when(segments.findFirstByRoomIdAndFromMessageIdLessThanAndToMessageIdGreaterThanEqual(ROOM, messageId,
                messageId)).thenReturn(Optional.of(segment));
    }

    @Test
    void aChangedMessageMakesItsSegmentStale() {
        covering(15L);
        when(messages.countSummarizableBetween(ROOM, 10L, 20L)).thenReturn(9L);
        when(segments.markStale(5L, NOW)).thenReturn(1);

        invalidator.messageChanged(ROOM, 15L);

        verify(segments).markStale(5L, NOW);
        verify(segments, never()).deleteSegmentById(anyLong());
        verify(messaging).convertAndSend(eq("/topic/room.7"), any(Object.class));
    }

    @Test
    void aMessageOutsideEverySegmentChangesNothing() {
        when(segments.findFirstByRoomIdAndFromMessageIdLessThanAndToMessageIdGreaterThanEqual(ROOM, 25L, 25L))
                .thenReturn(Optional.empty());

        invalidator.messageChanged(ROOM, 25L);

        verify(segments, never()).markStale(anyLong(), any());
        verifyNoInteractions(messages, messaging);
    }

    @Test
    void theSegmentIsDeletedWhenItsLastMessageIsWithdrawn() {
        covering(15L);
        when(messages.countSummarizableBetween(ROOM, 10L, 20L)).thenReturn(0L);
        when(segments.deleteSegmentById(5L)).thenReturn(1);

        invalidator.messageChanged(ROOM, 15L);

        verify(segments).deleteSegmentById(5L);
        verify(segments, never()).markStale(anyLong(), any());
    }

    @Test
    void anAlreadyStaleSegmentIsNotAnnouncedAgain() {
        covering(15L);
        when(messages.countSummarizableBetween(ROOM, 10L, 20L)).thenReturn(9L);
        when(segments.markStale(5L, NOW)).thenReturn(0);

        invalidator.messageChanged(ROOM, 15L);

        verifyNoInteractions(messaging);
    }
}
