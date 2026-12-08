package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;

class ReadWatermarkRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private UserRoomSettingsRepository settingsRepository;

    @Autowired
    private MessageRepository messageRepository;

    @Test
    void advanceLastReadCreatesTheSettingsRowAndNeverMovesBackwards() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");
        long room = insertGroupRoom(alice, alice, bob);

        settingsRepository.advanceLastRead(alice, room, 10L);
        assertThat(settingsRepository.getLastReadMessageId(alice, room)).isEqualTo(10L);

        // A late or out-of-order receipt (another tab, a batch) must not undo newer reads
        settingsRepository.advanceLastRead(alice, room, 7L);
        assertThat(settingsRepository.getLastReadMessageId(alice, room)).isEqualTo(10L);

        settingsRepository.advanceLastRead(alice, room, 15L);
        assertThat(settingsRepository.getLastReadMessageId(alice, room)).isEqualTo(15L);
    }

    @Test
    void unreadCountsOnlyOtherPeoplesMessagesAfterTheWatermark() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");
        long room = insertGroupRoom(alice, alice, bob);

        long first = insertTextMessage(room, bob, "one");
        insertTextMessage(room, bob, "two");
        insertTextMessage(room, alice, "my own message");
        insertTextMessage(room, bob, "three");

        assertThat(messageRepository.countUnreadByRoomIdAndUserId(room, alice, 0L)).isEqualTo(3);
        assertThat(messageRepository.countUnreadByRoomIdAndUserId(room, alice, first)).isEqualTo(2);
    }

    @Test
    void readWatermarksListOnlyCurrentMembers() {
        long alice = insertUser("alice");
        long bob = insertUser("bob");
        long carol = insertUser("carol");
        long room = insertGroupRoom(alice, alice, bob);

        settingsRepository.advanceLastRead(alice, room, 5L);
        settingsRepository.advanceLastRead(bob, room, 3L);
        // carol left (or never joined): her old watermark must not count as "read by"
        settingsRepository.advanceLastRead(carol, room, 9L);

        assertThat(settingsRepository.findReadWatermarks(room))
                .extracting(row -> ((Number) row[0]).longValue())
                .containsExactlyInAnyOrder(alice, bob);
    }
}
