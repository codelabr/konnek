package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.exception.ChatException;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.ReactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;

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
 * Pinning and reacting to a message that does not exist, in a room the caller is not in, or past the pin limit
 * is a client error with a code (404, 403, 422), never a 500.
 */
class PinAndReactionRulesTest {

    private static final String KC = "kc-alice";

    private MessageRepository messageRepository;
    private RoomMembershipService membership;
    private PinMessageService pinMessageService;
    private ReactionService reactionService;

    @BeforeEach
    void setUp() {
        messageRepository = mock(MessageRepository.class);
        membership = mock(RoomMembershipService.class);
        UserService userService = mock(UserService.class);
        SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
        pinMessageService = new PinMessageService(messageRepository, membership, userService, messagingTemplate);
        reactionService = new ReactionService(mock(ReactionRepository.class), messageRepository, membership,
                userService, messagingTemplate);

        User alice = User.builder().username("alice").displayName("Alice").keycloakId(KC).build();
        alice.setId(1L);
        when(userService.findByKeycloakId(KC)).thenReturn(alice);

        Room room = Room.builder().name("Team").type(Room.RoomType.GROUP).createdBy(alice)
                .participants(new HashSet<>()).build();
        room.setId(9L);
        Message message = Message.builder().room(room).sender(alice).type(Message.MessageType.TEXT)
                .content(new HashMap<>(Map.of("text", "hello"))).timestamp(Instant.now()).build();
        message.setId(5L);
        when(messageRepository.findById(5L)).thenReturn(Optional.of(message));
        when(messageRepository.findById(404L)).thenReturn(Optional.empty());
    }

    private static void assertError(Runnable action, HttpStatus status, String code) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(ChatException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(status);
            assertThat(e.getErrorCode()).isEqualTo(code);
        });
    }

    @Test
    void anUnknownMessageIsNotFound() {
        assertError(() -> pinMessageService.pinMessage(KC, 404L), HttpStatus.NOT_FOUND, "NOT_FOUND");
        assertError(() -> pinMessageService.unpinMessage(KC, 404L), HttpStatus.NOT_FOUND, "NOT_FOUND");
        assertError(() -> reactionService.addReaction(KC, 404L, "👍"), HttpStatus.NOT_FOUND, "NOT_FOUND");
        assertError(() -> reactionService.removeReaction(KC, 404L), HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    @Test
    void pinningOutsideTheRoomIsForbidden() {
        when(membership.isMember(9L, 1L)).thenReturn(false);

        assertError(() -> pinMessageService.pinMessage(KC, 5L), HttpStatus.FORBIDDEN, "NOT_ROOM_MEMBER");
        assertError(() -> pinMessageService.unpinMessage(KC, 5L), HttpStatus.FORBIDDEN, "NOT_ROOM_MEMBER");
        assertError(() -> pinMessageService.getPinnedMessages(KC, 9L), HttpStatus.FORBIDDEN, "NOT_ROOM_MEMBER");
    }

    @Test
    void pinningPastTheLimitIsUnprocessable() {
        when(membership.isMember(9L, 1L)).thenReturn(true);
        when(messageRepository.countPinnedByRoomId(9L, 1L)).thenReturn(50L);

        assertError(() -> pinMessageService.pinMessage(KC, 5L), HttpStatus.UNPROCESSABLE_ENTITY, "PIN_LIMIT_REACHED");
        verify(messageRepository, never()).save(any(Message.class));
    }
}
