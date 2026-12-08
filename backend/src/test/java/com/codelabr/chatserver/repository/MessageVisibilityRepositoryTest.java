package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@link MessageRepository#findVisibleIdsForUser} is the gate that re-checks every search-index hit, so a stale
 * index can never leak a message. Each rule gets its own case.
 */
class MessageVisibilityRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private MessageRepository messageRepository;

    private List<Long> visible(List<Long> ids, long userId) {
        return messageRepository.findVisibleIdsForUser(ids, userId).stream().map(Number::longValue).toList();
    }

    @Test
    void membersSeeRoomMessages() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");
        long room = insertGroupRoom(alice, alice, bob);
        long message = insertTextMessage(room, bob, "hello");

        assertThat(visible(List.of(message), alice)).containsExactly(message);
    }

    @Test
    void nonMembersSeeNothing() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");
        long mallory = insertUser("mallory");
        long room = insertGroupRoom(alice, alice, bob);
        long message = insertTextMessage(room, bob, "private");

        assertThat(visible(List.of(message), mallory)).isEmpty();
    }

    @Test
    void deletedMessagesAreHidden() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        long message = insertTextMessage(room, alice, "withdrawn");
        jdbc.update("UPDATE messages SET is_deleted = b'1' WHERE id = ?", message);

        assertThat(visible(List.of(message), alice)).isEmpty();
    }

    @Test
    void deleteForMeHidesTheMessageOnlyForThatUser() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");
        long room = insertGroupRoom(alice, alice, bob);
        long message = insertTextMessage(room, bob, "hide me");
        jdbc.update("""
                INSERT INTO message_user_deletions (created_at, updated_at, deleted_at, message_id, user_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), ?, ?, 0)
                """, message, alice);

        assertThat(visible(List.of(message), alice)).isEmpty();
        assertThat(visible(List.of(message), bob)).containsExactly(message);
    }

    @Test
    void clearedHistoryHidesOlderMessages() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");
        long room = insertGroupRoom(alice, alice, bob);
        long before = insertTextMessage(room, bob, "before clearing");
        long after = insertTextMessage(room, bob, "after clearing");
        jdbc.update("""
                INSERT INTO user_room_settings (created_at, updated_at, is_deleted, is_manually_unread, is_muted,
                                                is_pinned, room_id, user_id, history_deleted_at_message_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), b'0', b'0', b'0', b'0', ?, ?, ?, 0)
                """, room, alice, before);

        assertThat(visible(List.of(before, after), alice)).containsExactly(after);
    }
}
