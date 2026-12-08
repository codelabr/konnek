package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The batched room-list query must give exactly what the per-room queries give (last visible message and unread
 * count), for every combination of watermark, delete-for-me and cleared history.
 */
class RoomListStatsRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private UserRoomSettingsRepository settingsRepository;

    private record Stats(Long lastMessageId, int unread) { }

    private Map<Long, Stats> stats(List<Long> roomIds, long userId) {
        Map<Long, Stats> result = new HashMap<>();
        for (Object[] row : messageRepository.findRoomListStats(roomIds, userId)) {
            result.put(((Number) row[0]).longValue(), new Stats(
                    row[1] != null ? ((Number) row[1]).longValue() : null,
                    ((Number) row[2]).intValue()));
        }
        return result;
    }

    @Test
    void matchesThePerRoomQueries() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");

        // Room A: alice read up to the second message, then bob wrote two more
        long roomA = insertGroupRoom(alice, alice, bob);
        insertTextMessage(roomA, bob, "a1");
        long a2 = insertTextMessage(roomA, bob, "a2");
        insertTextMessage(roomA, bob, "a3");
        long a4 = insertTextMessage(roomA, bob, "a4");
        settingsRepository.advanceLastRead(alice, roomA, a2);

        // Room B: the newest message was deleted for alice only
        long roomB = insertGroupRoom(alice, alice, bob);
        long b1 = insertTextMessage(roomB, bob, "b1");
        long b2 = insertTextMessage(roomB, bob, "b2");
        jdbc.update("""
                INSERT INTO message_user_deletions (created_at, updated_at, deleted_at, message_id, user_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), ?, ?, 0)
                """, b2, alice);

        // Room C: alice cleared the history after c1
        long roomC = insertGroupRoom(alice, alice, bob);
        long c1 = insertTextMessage(roomC, bob, "c1");
        long c2 = insertTextMessage(roomC, bob, "c2");
        jdbc.update("""
                INSERT INTO user_room_settings (created_at, updated_at, is_deleted, is_manually_unread, is_muted,
                                                is_pinned, room_id, user_id, history_deleted_at_message_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), b'0', b'0', b'0', b'0', ?, ?, ?, 0)
                """, roomC, alice, c1);

        // Room D: empty
        long roomD = insertGroupRoom(alice, alice, bob);

        Map<Long, Stats> batched = stats(List.of(roomA, roomB, roomC, roomD), alice);

        assertThat(batched.get(roomA)).isEqualTo(new Stats(a4, 2));
        assertThat(batched.get(roomB)).isEqualTo(new Stats(b1, 1));
        assertThat(batched.get(roomC)).isEqualTo(new Stats(c2, 1));
        assertThat(batched.get(roomD)).isEqualTo(new Stats(null, 0));

        // Cross-check against the single-room queries the batch replaces
        for (long room : List.of(roomA, roomB, roomC)) {
            Long cleared = room == roomC ? c1 : null;
            Long read = room == roomA ? a2 : null;
            var latest = messageRepository.findLatestByRoomId(room, alice, cleared, PageRequest.of(0, 1));
            long unreadAfter = Math.max(read != null ? read : 0L, cleared != null ? cleared : 0L);
            assertThat(batched.get(room).lastMessageId()).isEqualTo(latest.get(0).getId());
            assertThat(batched.get(room).unread())
                    .isEqualTo((int) messageRepository.countUnreadByRoomIdAndUserId(room, alice, unreadAfter));
        }
    }
}
