package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;

import static org.assertj.core.api.Assertions.assertThat;

class RoomSummaryVisibilityRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private RoomSummarySegmentRepository segments;

    @Autowired
    private RoomSummaryStateRepository states;

    private long room;

    private RoomSummarySegment segment(long from, long to, RoomSummarySegment.Status status) {
        return segments.saveAndFlush(RoomSummarySegment.builder().roomId(room).fromMessageId(from).toMessageId(to)
                .messageCount((int) (to - from)).language("en").status(status)
                .triggerType(RoomSummarySegment.Trigger.SCHEDULED).build());
    }

    private void setUpRoom() {
        long alice = insertUser("alice");
        room = insertGroupRoom(alice, alice);
    }

    @Test
    void listsReadySegmentsNewestFirstWithACursor() {
        setUpRoom();
        segment(0, 10, RoomSummarySegment.Status.READY);
        segment(10, 20, RoomSummarySegment.Status.READY);
        segment(20, 30, RoomSummarySegment.Status.STALE);
        segment(30, 40, RoomSummarySegment.Status.READY);

        assertThat(segments.findVisible(room, 0L, Long.MAX_VALUE, PageRequest.of(0, 2)))
                .extracting(RoomSummarySegment::getToMessageId).containsExactly(40L, 20L);
        assertThat(segments.findVisible(room, 0L, 20L, PageRequest.of(0, 2)))
                .extracting(RoomSummarySegment::getToMessageId).containsExactly(10L);
    }

    @Test
    void segmentsReachingIntoClearedHistoryAreHidden() {
        setUpRoom();
        segment(0, 10, RoomSummarySegment.Status.READY);
        segment(10, 20, RoomSummarySegment.Status.READY);
        segment(20, 30, RoomSummarySegment.Status.READY);

        // history cleared at message 15: the segment (10, 20] would reveal messages 11..15
        assertThat(segments.findVisible(room, 15L, Long.MAX_VALUE, PageRequest.of(0, 10)))
                .extracting(RoomSummarySegment::getToMessageId).containsExactly(30L);
    }

    @Test
    void catchUpFindsTheSegmentsCoveringUnreadMessages() {
        setUpRoom();
        segment(0, 10, RoomSummarySegment.Status.READY);
        segment(10, 20, RoomSummarySegment.Status.READY);
        segment(20, 30, RoomSummarySegment.Status.READY);

        assertThat(segments.findVisibleAfter(room, 0L, 15L, PageRequest.of(0, 10)))
                .extracting(RoomSummarySegment::getToMessageId).containsExactly(20L, 30L);
    }

    @Test
    void deletesARoomsSegmentsAndState() {
        setUpRoom();
        segment(0, 10, RoomSummarySegment.Status.READY);
        states.saveAndFlush(RoomSummaryState.builder().roomId(room).lastSummarizedMessageId(10L).build());

        assertThat(segments.deleteByRoomId(room)).isEqualTo(1);
        assertThat(states.deleteByRoomId(room)).isEqualTo(1);
        assertThat(segments.findVisible(room, 0L, Long.MAX_VALUE, PageRequest.of(0, 10))).isEmpty();
        assertThat(states.findByRoomId(room)).isEmpty();
    }
}
