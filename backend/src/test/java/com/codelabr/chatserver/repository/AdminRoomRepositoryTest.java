package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import com.codelabr.chatserver.util.QueryUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Admin room table queries: search (incl. direct-room participants), filters, hidden deleted rooms, stats. */
class AdminRoomRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private RoomRepository roomRepository;

    private long alice;
    private long bob;
    private long carol;

    @BeforeEach
    void users() {
        alice = insertUser("alice");
        bob = insertUser("bob");
        carol = insertUser("carol");
        jdbc.update("UPDATE users SET display_name = 'Alice Nguyen' WHERE id = ?", alice);
        jdbc.update("UPDATE users SET display_name = 'Konnek Admin' WHERE id = ?", bob);
        jdbc.update("UPDATE users SET display_name = 'Carol Tran' WHERE id = ?", carol);
    }

    private long insertRoom(String name, String type, boolean archived, long createdBy, long... memberIds) {
        jdbc.update("""
                INSERT INTO rooms (created_at, updated_at, is_archived, is_encrypted, is_public, name, type,
                                   created_by_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), ?, b'0', b'0', ?, ?, ?, 0)
                """, archived, name, type, createdBy);
        Long roomId = jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
        long id = roomId != null ? roomId : 0L;
        for (long memberId : memberIds) {
            jdbc.update("INSERT INTO room_participants (room_id, user_id) VALUES (?, ?)", id, memberId);
        }
        return id;
    }

    private void markDeleted(long roomId, long userId) {
        jdbc.update("""
                INSERT INTO user_room_settings (created_at, updated_at, is_deleted, is_manually_unread, is_muted,
                                                is_pinned, room_id, user_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), b'1', b'0', b'0', b'0', ?, ?, 0)
                """, roomId, userId);
    }

    private List<Long> search(String text, Room.RoomType type, Boolean archived) {
        String pattern = text == null ? null : "%" + QueryUtils.escapeLike(text.toLowerCase()) + "%";
        return roomRepository.searchForAdmin(pattern, type != null ? type.name() : null, archived,
                        PageRequest.of(0, 50))
                .map(Room::getId)
                .getContent();
    }

    @Test
    void searchMatchesRoomNamesAndDirectRoomParticipants() {
        long direct = insertRoom("Konnek Admin", "DIRECT", false, alice, alice, bob);
        long group = insertRoom("Project Phoenix", "GROUP", false, carol, carol, alice);

        assertThat(search("phoenix", null, null)).containsExactly(group);
        // Display name and username of a direct room's participant
        assertThat(search("alice nguyen", null, null)).containsExactly(direct);
        assertThat(search("bob", null, null)).containsExactly(direct);
        // A group is not found through its members
        assertThat(search("carol", null, null)).isEmpty();
        // Wildcards are literal
        assertThat(search("%", null, null)).isEmpty();
        assertThat(search(null, null, null)).containsExactlyInAnyOrder(direct, group);
    }

    @Test
    void filtersByTypeAndArchivedAndCountsTheSameRows() {
        long direct = insertRoom("dm", "DIRECT", false, alice, alice, bob);
        long group = insertRoom("group", "GROUP", false, alice, alice, bob);
        long channel = insertRoom("news", "CHANNEL", true, alice, alice);

        assertThat(search(null, Room.RoomType.DIRECT, null)).containsExactly(direct);
        assertThat(search(null, Room.RoomType.GROUP, null)).containsExactly(group);
        assertThat(search(null, null, true)).containsExactly(channel);
        assertThat(search(null, null, false)).containsExactlyInAnyOrder(direct, group);

        var page = roomRepository.searchForAdmin(null, null, false, PageRequest.of(0, 1));
        assertThat(page.getTotalElements()).isEqualTo(2);
        assertThat(page.getContent()).hasSize(1);
        assertThat(page.hasNext()).isTrue();
    }

    @Test
    void hidesRoomsDeletedForEveryoneOnly() {
        long deletedForAll = insertRoom("gone", "GROUP", false, alice, alice, bob);
        markDeleted(deletedForAll, alice);
        markDeleted(deletedForAll, bob);
        long deletedForOne = insertRoom("half", "GROUP", false, alice, alice, bob);
        markDeleted(deletedForOne, alice);
        long empty = insertRoom("empty", "GROUP", false, alice);

        assertThat(search(null, null, null)).containsExactlyInAnyOrder(deletedForOne, empty);
        assertThat(roomRepository.searchForAdmin(null, null, null, PageRequest.of(0, 10)).getTotalElements())
                .isEqualTo(2);
    }

    @Test
    void sortsByLatestActivity() {
        long quiet = insertRoom("quiet", "GROUP", false, alice, alice);
        long busy = insertRoom("busy", "GROUP", false, alice, alice);
        long fresh = insertRoom("fresh", "GROUP", false, alice, alice);
        jdbc.update("UPDATE rooms SET created_at = '2026-01-01 00:00:00' WHERE id IN (?, ?)", quiet, busy);
        jdbc.update("UPDATE rooms SET created_at = '2026-03-01 00:00:00' WHERE id = ?", fresh);
        long message = insertTextMessage(busy, alice, "hello");
        jdbc.update("UPDATE messages SET created_at = '2026-06-01 00:00:00' WHERE id = ?", message);

        assertThat(search(null, null, null)).containsExactly(busy, fresh, quiet);
    }

    @Test
    void statsCountMembersAndVisibleMessagesInOneQuery() {
        long room = insertRoom("stats", "GROUP", false, carol, alice, bob, carol);
        long quiet = insertRoom("quiet", "GROUP", false, alice, alice);
        insertTextMessage(room, alice, "one");
        insertTextMessage(room, bob, "two");
        long deleted = insertTextMessage(room, bob, "three");
        jdbc.update("UPDATE messages SET is_deleted = b'1' WHERE id = ?", deleted);
        long system = insertTextMessage(room, carol, "system");
        jdbc.update("UPDATE messages SET type = 'SYSTEM' WHERE id = ?", system);

        Map<Long, Object[]> stats = new HashMap<>();
        for (Object[] row : roomRepository.findAdminRoomStats(List.of(room, quiet))) {
            stats.put(((Number) row[0]).longValue(), row);
        }

        Object[] busyRow = stats.get(room);
        assertThat(((Number) busyRow[1]).longValue()).isEqualTo(3);
        assertThat(((Number) busyRow[2]).longValue()).isEqualTo(2);
        assertThat(busyRow[3]).isInstanceOf(Instant.class);
        assertThat(((Number) busyRow[4]).longValue()).isEqualTo(carol);
        assertThat(busyRow[5]).isEqualTo("carol");
        assertThat(busyRow[6]).isEqualTo("Carol Tran");

        Object[] quietRow = stats.get(quiet);
        assertThat(((Number) quietRow[1]).longValue()).isEqualTo(1);
        assertThat(((Number) quietRow[2]).longValue()).isZero();
        assertThat(quietRow[3]).isNull();
    }

    @Test
    void directParticipantsAreReturnedOnlyForDirectRooms() {
        long direct = insertRoom("dm", "DIRECT", false, alice, alice, bob);
        long group = insertRoom("group", "GROUP", false, alice, alice, carol);

        List<Object[]> rows = roomRepository.findDirectRoomParticipants(List.of(direct, group));

        assertThat(rows).hasSize(2);
        assertThat(rows).allSatisfy(row -> assertThat(((Number) row[0]).longValue()).isEqualTo(direct));
        assertThat(rows.stream().map(row -> (String) row[3]).toList())
                .containsExactlyInAnyOrder("Alice Nguyen", "Konnek Admin");
    }
}
