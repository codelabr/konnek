package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;

/** maxRoomsPerUser counts groups and channels the user created, not archived and not deleted for everyone. */
class RoomLimitRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private RoomRepository roomRepository;

    private long alice;
    private long bob;

    @BeforeEach
    void users() {
        alice = insertUser("alice");
        bob = insertUser("bob");
    }

    private long insertRoom(String type, boolean archived, long createdBy, long... memberIds) {
        jdbc.update("""
                INSERT INTO rooms (created_at, updated_at, is_archived, is_encrypted, is_public, name, type,
                                   created_by_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), ?, b'0', b'0', 'room', ?, ?, 0)
                """, archived, type, createdBy);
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

    @Test
    void countsOnlyActiveGroupsAndChannelsTheUserCreated() {
        insertRoom("GROUP", false, alice, alice, bob);
        insertRoom("CHANNEL", false, alice, alice);
        // Not counted: direct room, archived group, a group bob created that alice is in
        insertRoom("DIRECT", false, alice, alice, bob);
        insertRoom("GROUP", true, alice, alice, bob);
        insertRoom("GROUP", false, bob, bob, alice);

        assertThat(roomRepository.countCreatedGroupsAndChannels(alice)).isEqualTo(2);
        assertThat(roomRepository.countCreatedGroupsAndChannels(bob)).isEqualTo(1);
    }

    @Test
    void roomDeletedForEveryoneNoLongerCountsButDeletedForOneMemberDoes() {
        long deletedForEveryone = insertRoom("GROUP", false, alice, alice, bob);
        markDeleted(deletedForEveryone, alice);
        markDeleted(deletedForEveryone, bob);
        long deletedForAliceOnly = insertRoom("CHANNEL", false, alice, alice, bob);
        markDeleted(deletedForAliceOnly, alice);

        assertThat(roomRepository.countCreatedGroupsAndChannels(alice)).isEqualTo(1);
    }
}
