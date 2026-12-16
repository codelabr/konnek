package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.exception.ChatException;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.MessageUserDeletionRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserRoomSettingsRepository;
import com.codelabr.chatserver.search.MessageSearchService;
import com.codelabr.chatserver.summary.RoomSummaryInvalidator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Editing and deleting a message the caller may not change is a client error with a code (404, 403, 422), never a 500.
 */
class MessageServiceEditDeleteRulesTest {

    private static final String KC_ALICE = "kc-alice";
    private static final String KC_BOB = "kc-bob";
    private static final int LIMIT_MINUTES = 60;

    private MessageRepository messageRepository;
    private MessageService messageService;
    private User alice;
    private Room room;

    @BeforeEach
    void setUp() {
        messageRepository = mock(MessageRepository.class);
        UserService userService = mock(UserService.class);
        SettingsService settingsService = mock(SettingsService.class);
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder()
                .maxMessageLength(100)
                .messageEditTimeLimitMinutes(LIMIT_MINUTES)
                .messageWithdrawTimeLimitMinutes(LIMIT_MINUTES)
                .build());
        messageService = new MessageService(messageRepository, mock(MessageUserDeletionRepository.class),
                mock(RoomRepository.class), mock(RoomMembershipService.class), mock(MediaRepository.class),
                userService, mock(SimpMessagingTemplate.class), settingsService,
                mock(UserRoomSettingsRepository.class), mock(FriendRepository.class), mock(MessageSearchService.class),
                new MessageContentValidator(settingsService, new JsonMapper()), mock(RoomArchiveNotifier.class),
                mock(RoomSummaryInvalidator.class));

        alice = User.builder().username("alice").displayName("Alice").keycloakId(KC_ALICE).build();
        alice.setId(1L);
        User bob = User.builder().username("bob").displayName("Bob").keycloakId(KC_BOB).build();
        bob.setId(2L);
        room = Room.builder().name("Team").type(Room.RoomType.GROUP).createdBy(alice)
                .participants(new HashSet<>()).build();
        room.setId(9L);
        when(userService.findByKeycloakId(KC_ALICE)).thenReturn(alice);
        when(userService.findByKeycloakId(KC_BOB)).thenReturn(bob);
    }

    private Message aliceMessage(Message.MessageType type, Instant createdAt) {
        Message message = Message.builder().room(room).sender(alice).type(type)
                .content(new HashMap<>(Map.of("text", "hello"))).timestamp(createdAt).build();
        message.setId(5L);
        message.setCreatedAt(createdAt);
        when(messageRepository.findById(5L)).thenReturn(Optional.of(message));
        return message;
    }

    private static void assertError(Runnable action, HttpStatus status, String code) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(ChatException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(status);
            assertThat(e.getErrorCode()).isEqualTo(code);
        });
    }

    @Test
    void withdrawingAfterTheTimeLimitIsUnprocessable() {
        Message message = aliceMessage(Message.MessageType.TEXT,
                Instant.now().minus(Duration.ofMinutes(LIMIT_MINUTES + 1)));

        assertError(() -> messageService.deleteMessageForEveryone(KC_ALICE, 5L),
                HttpStatus.UNPROCESSABLE_ENTITY, "WITHDRAW_TIME_LIMIT_PASSED");
        assertThat(message.getIsDeleted()).isNotEqualTo(Boolean.TRUE);
        verify(messageRepository, never()).saveAndFlush(any(Message.class));
    }

    @Test
    void editingAfterTheTimeLimitIsUnprocessable() {
        Message message = aliceMessage(Message.MessageType.TEXT,
                Instant.now().minus(Duration.ofMinutes(LIMIT_MINUTES + 1)));

        assertError(() -> messageService.editMessage(KC_ALICE, 5L, "changed"),
                HttpStatus.UNPROCESSABLE_ENTITY, "EDIT_TIME_LIMIT_PASSED");
        assertThat(message.getContent()).containsEntry("text", "hello");
    }

    @Test
    void onlyTheSenderMayEditOrWithdraw() {
        aliceMessage(Message.MessageType.TEXT, Instant.now());

        assertError(() -> messageService.editMessage(KC_BOB, 5L, "changed"),
                HttpStatus.FORBIDDEN, "NOT_MESSAGE_SENDER");
        assertError(() -> messageService.deleteMessageForEveryone(KC_BOB, 5L),
                HttpStatus.FORBIDDEN, "NOT_MESSAGE_SENDER");
    }

    @Test
    void systemMessagesCannotBeDeleted() {
        aliceMessage(Message.MessageType.SYSTEM, Instant.now());

        assertError(() -> messageService.deleteMessageForMe(KC_ALICE, 5L),
                HttpStatus.UNPROCESSABLE_ENTITY, "SYSTEM_MESSAGE");
        assertError(() -> messageService.deleteMessageForEveryone(KC_ALICE, 5L),
                HttpStatus.UNPROCESSABLE_ENTITY, "SYSTEM_MESSAGE");
    }

    @Test
    void anUnknownMessageIsNotFound() {
        when(messageRepository.findById(404L)).thenReturn(Optional.empty());

        assertError(() -> messageService.editMessage(KC_ALICE, 404L, "x"), HttpStatus.NOT_FOUND, "NOT_FOUND");
        assertError(() -> messageService.deleteMessageForMe(KC_ALICE, 404L), HttpStatus.NOT_FOUND, "NOT_FOUND");
        assertError(() -> messageService.deleteMessageForEveryone(KC_ALICE, 404L), HttpStatus.NOT_FOUND, "NOT_FOUND");
    }
}
