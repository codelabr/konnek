package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class RoomSummaryMaintenanceRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private RoomSummarySegmentRepository segments;

    @Autowired
    private MessageRepository messages;

    private RoomSummarySegment segment(long room, long from, long to, Instant first, Instant last) {
        return segments.saveAndFlush(RoomSummarySegment.builder().roomId(room).fromMessageId(from).toMessageId(to)
                .firstMessageAt(first).lastMessageAt(last).messageCount((int) (to - from)).language("en")
                .status(RoomSummarySegment.Status.READY).triggerType(RoomSummarySegment.Trigger.SCHEDULED).build());
    }

    @Test
    void findsTheSegmentCoveringAMessageAndMarksItStaleOnce() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        Instant now = Instant.now();
        RoomSummarySegment first = segment(room, 0, 10, now, now);
        segment(room, 10, 20, now, now);

        assertThat(segments.findFirstByRoomIdAndFromMessageIdLessThanAndToMessageIdGreaterThanEqual(room, 10L, 10L))
                .map(RoomSummarySegment::getId).contains(first.getId());
        assertThat(segments.findFirstByRoomIdAndFromMessageIdLessThanAndToMessageIdGreaterThanEqual(room, 21L, 21L))
                .isEmpty();

        assertThat(segments.markStale(first.getId(), now)).isEqualTo(1);
        assertThat(segments.markStale(first.getId(), now)).isZero();
        // A bulk update bypasses the persistence context, so read the row itself
        assertThat(jdbc.queryForObject("SELECT status FROM room_summary_segments WHERE id = ?", String.class,
                first.getId())).isEqualTo("STALE");
    }

    @Test
    void countsSummarizableMessagesInARange() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        long m1 = insertTextMessage(room, alice, "one");
        long m2 = insertTextMessage(room, alice, "two");
        jdbc.update("UPDATE messages SET is_deleted = b'1' WHERE id = ?", m2);

        assertThat(messages.countSummarizableBetween(room, m1 - 1, m2)).isEqualTo(1);
        assertThat(messages.countSummarizableBetween(room, m1, m2)).isZero();
        assertThat(messages.findFirstSummarizableId(room, m1 - 1, m2)).isEqualTo(m1);
        assertThat(messages.findFirstSummarizableId(room, m1, m2)).isNull();
    }

    @Test
    void retentionDeletesOldSegmentsAndThoseOlderThanMessageRetention() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        Instant now = Instant.now();
        Instant old = now.minus(Duration.ofDays(40));
        segment(room, 0, 10, old, old);                                  // past summary retention
        segment(room, 10, 20, now.minus(Duration.ofDays(12)), now);      // reaches before message retention
        segment(room, 20, 30, now.minus(Duration.ofDays(2)), now);       // kept

        int deleted = segments.deleteExpired(now.minus(Duration.ofDays(30)), now.minus(Duration.ofDays(10)));

        assertThat(deleted).isEqualTo(2);
        assertThat(segments.findAll()).extracting(RoomSummarySegment::getToMessageId).containsExactly(30L);
    }
}
