package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class RoomSummaryDueRoomsRepositoryTest extends AbstractMySqlRepositoryTest {

    private static final Instant LONG_AGO = Instant.parse("2000-01-01T00:00:00Z");

    @Autowired
    private RoomSummaryStateRepository stateRepository;

    @Autowired
    private RoomSummarySegmentRepository segmentRepository;

    @Autowired
    private MessageRepository messageRepository;

    private void summariesOn(long userId, boolean direct, boolean group, boolean channel) {
        jdbc.update("""
                INSERT INTO user_settings (created_at, updated_at, version, user_id, summary_enabled, summary_direct,
                                           summary_group, summary_channel)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 0, ?, 1, ?, ?, ?)
                """, userId, direct, group, channel);
    }

    private void messages(long room, long sender, int count) {
        for (int i = 0; i < count; i++) {
            insertTextMessage(room, sender, "m" + i);
        }
    }

    private List<Long> due(int minNew) {
        Instant now = Instant.now().plusSeconds(1);
        return stateRepository.findDueRooms(now, now, LONG_AGO, minNew, 50).stream()
                .map(RoomSummaryStateRepository.DueRoom::getRoomId).toList();
    }

    @Test
    void aRoomIsDueWhenAMemberSubscribedToItsTypeAndEnoughMessagesArrived() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");
        long room = insertGroupRoom(alice, alice, bob);
        messages(room, bob, 3);

        assertThat(due(3)).isEmpty(); // nobody turned summaries on

        summariesOn(alice, true, false, true); // on, but not for groups
        assertThat(due(3)).isEmpty();

        assertThat(stateRepository.countSubscribed(room)).isZero();

        jdbc.update("UPDATE user_settings SET summary_group = 1 WHERE user_id = ?", alice);
        assertThat(due(3)).containsExactly(room);
        assertThat(stateRepository.countSubscribed(room)).isEqualTo(1L);
        assertThat(due(4)).isEmpty(); // below the threshold
    }

    @Test
    void systemAndWithdrawnMessagesDoNotCount() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        summariesOn(alice, true, true, true);
        messages(room, alice, 2);
        long withdrawn = insertTextMessage(room, alice, "oops");
        jdbc.update("UPDATE messages SET is_deleted = b'1' WHERE id = ?", withdrawn);
        long system = insertTextMessage(room, alice, "joined");
        jdbc.update("UPDATE messages SET type = 'SYSTEM' WHERE id = ?", system);

        assertThat(due(2)).containsExactly(room);
        assertThat(due(3)).isEmpty();
        assertThat(messageRepository.countSummarizableAfter(room, 0L)).isEqualTo(2);
    }

    @Test
    void disabledArchivedRecentlyRunAndBackedOffRoomsAreSkipped() {
        long alice = insertUser("alice");
        summariesOn(alice, true, true, true);
        long disabled = insertGroupRoom(alice, alice);
        long archived = insertGroupRoom(alice, alice);
        long recent = insertGroupRoom(alice, alice);
        long backedOff = insertGroupRoom(alice, alice);
        long ok = insertGroupRoom(alice, alice);
        for (long room : List.of(disabled, archived, recent, backedOff, ok)) {
            messages(room, alice, 2);
        }
        jdbc.update("UPDATE rooms SET summaries_disabled = b'1' WHERE id = ?", disabled);
        jdbc.update("UPDATE rooms SET is_archived = b'1' WHERE id = ?", archived);
        Instant now = Instant.now();
        state(recent, 0L, now, null);
        state(backedOff, 0L, now.minus(2, ChronoUnit.HOURS), now.plus(1, ChronoUnit.HOURS));

        Instant dueBefore = now.minus(30, ChronoUnit.MINUTES);
        List<Long> due = stateRepository.findDueRooms(dueBefore, now, LONG_AGO, 1, 50).stream()
                .map(RoomSummaryStateRepository.DueRoom::getRoomId).toList();

        assertThat(due).containsExactly(ok);
    }

    @Test
    void onlyMessagesAfterTheWatermarkCountAndNewRoomsLookBackALimitedTime() {
        long alice = insertUser("alice");
        summariesOn(alice, true, true, true);
        long summarized = insertGroupRoom(alice, alice);
        messages(summarized, alice, 3);
        long watermark = insertTextMessage(summarized, alice, "last summarized");
        insertTextMessage(summarized, alice, "new");
        state(summarized, watermark, LONG_AGO, null);

        long fresh = insertGroupRoom(alice, alice);
        long old = insertTextMessage(fresh, alice, "old");
        jdbc.update("UPDATE messages SET timestamp = ? WHERE id = ?", java.sql.Timestamp.from(LONG_AGO), old);
        insertTextMessage(fresh, alice, "recent");

        Instant now = Instant.now().plusSeconds(1);
        List<RoomSummaryStateRepository.DueRoom> due = stateRepository.findDueRooms(now, now,
                now.minus(7, ChronoUnit.DAYS), 1, 50);

        assertThat(due).extracting(RoomSummaryStateRepository.DueRoom::getRoomId)
                .containsExactlyInAnyOrder(summarized, fresh);
        assertThat(due).allSatisfy(room -> assertThat(room.getPending()).isEqualTo(1L));
    }

    @Test
    void theCapKeepsTheRoomsWaitingLongest() {
        long alice = insertUser("alice");
        summariesOn(alice, true, true, true);
        long first = insertGroupRoom(alice, alice);
        long second = insertGroupRoom(alice, alice);
        messages(first, alice, 1);
        messages(second, alice, 1);

        Instant now = Instant.now().plusSeconds(1);
        assertThat(stateRepository.findDueRooms(now, now, LONG_AGO, 1, 1))
                .extracting(RoomSummaryStateRepository.DueRoom::getRoomId).containsExactly(first);
    }

    @Test
    void loadsMessagesInRangeWithTheirSenders() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        long a = insertTextMessage(room, alice, "a");
        long b = insertTextMessage(room, alice, "b");
        long withdrawn = insertTextMessage(room, alice, "c");
        jdbc.update("UPDATE messages SET is_deleted = b'1' WHERE id = ?", withdrawn);
        long d = insertTextMessage(room, alice, "d");

        List<Message> loaded = messageRepository.findForSummary(room, a, Long.MAX_VALUE, PageRequest.of(0, 10));

        assertThat(loaded).extracting(Message::getId).containsExactly(b, d);
        assertThat(loaded.getFirst().getSender().getUsername()).isEqualTo("alice");
        assertThat(messageRepository.findForSummary(room, a, b, PageRequest.of(0, 10)))
                .extracting(Message::getId).containsExactly(b);
    }

    @Test
    void findsStaleSegmentsOldestFirst() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        segmentRepository.saveAndFlush(segment(room, 0, 10, RoomSummarySegment.Status.READY));
        RoomSummarySegment stale = segmentRepository.saveAndFlush(segment(room, 10, 20, RoomSummarySegment.Status.STALE));

        assertThat(segmentRepository.findByStatusOrderByUpdatedAtAsc(RoomSummarySegment.Status.STALE,
                PageRequest.of(0, 10))).extracting(RoomSummarySegment::getId).containsExactly(stale.getId());
    }

    private void state(long room, long watermark, Instant lastRunAt, Instant backoffUntil) {
        jdbc.update("""
                INSERT INTO room_summary_state (created_at, updated_at, version, room_id, last_summarized_message_id,
                                                last_run_at, consecutive_failures, backoff_until)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 0, ?, ?, ?, 0, ?)
                """, room, watermark, java.sql.Timestamp.from(lastRunAt),
                backoffUntil == null ? null : java.sql.Timestamp.from(backoffUntil));
    }

    private static RoomSummarySegment segment(long room, long from, long to, RoomSummarySegment.Status status) {
        return RoomSummarySegment.builder().roomId(room).fromMessageId(from).toMessageId(to)
                .messageCount((int) (to - from)).language("en").status(status)
                .triggerType(RoomSummarySegment.Trigger.SCHEDULED).build();
    }
}
