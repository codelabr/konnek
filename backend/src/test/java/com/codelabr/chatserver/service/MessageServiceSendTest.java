package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.MessageUserDeletionRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserRoomSettingsRepository;
import com.codelabr.chatserver.search.MessageSearchService;
import com.codelabr.chatserver.summary.RoomSummaryInvalidator;
import com.codelabr.chatserver.websocket.model.SendMessageRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Sending and editing: maxMessageLength on every user-written text field (400, not 500), non-string text, the
 * content size bound, the clientMessageId echo, and the restore of an archived room by a new message.
 */
class MessageServiceSendTest {

    private static final String KC = "kc-alice";
    private static final int MAX_LENGTH = 10;

    private MessageRepository messageRepository;
    private RoomRepository roomRepository;
    private RoomArchiveNotifier archiveNotifier;
    private MessageService messageService;
    private SimpMessagingTemplate messagingTemplate;
    private User alice;
    private Room room;

    @BeforeEach
    void setUp() {
        messageRepository = mock(MessageRepository.class);
        roomRepository = mock(RoomRepository.class);
        archiveNotifier = mock(RoomArchiveNotifier.class);
        messagingTemplate = mock(SimpMessagingTemplate.class);
        RoomMembershipService membership = mock(RoomMembershipService.class);
        UserService userService = mock(UserService.class);
        SettingsService settingsService = mock(SettingsService.class);
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder()
                .maxMessageLength(MAX_LENGTH)
                .messageEditTimeLimitMinutes(60)
                .build());
        messageService = new MessageService(messageRepository, mock(MessageUserDeletionRepository.class),
                roomRepository, membership, mock(MediaRepository.class), userService,
                messagingTemplate, settingsService, mock(UserRoomSettingsRepository.class),
                mock(FriendRepository.class), mock(MessageSearchService.class),
                new MessageContentValidator(settingsService, new JsonMapper()), archiveNotifier,
                mock(RoomSummaryInvalidator.class));

        alice = User.builder().username("alice").displayName("Alice").keycloakId(KC).build();
        alice.setId(1L);
        room = Room.builder().name("Team").type(Room.RoomType.GROUP).createdBy(alice)
                .participants(new HashSet<>()).build();
        room.setId(9L);
        room.addParticipant(alice);
        when(userService.findByKeycloakId(KC)).thenReturn(alice);
        when(roomRepository.findById(9L)).thenReturn(Optional.of(room));
        when(membership.isMember(9L, 1L)).thenReturn(true);
        when(messageRepository.save(any(Message.class))).thenAnswer(invocation -> {
            Message message = invocation.getArgument(0);
            if (message.getId() == null) {
                message.setId(100L);
            }
            return message;
        });
    }

    private MessageDTO send(Map<String, Object> content) {
        return messageService.sendMessage(KC, SendMessageRequest.builder()
                .roomId(9L)
                .type(Message.MessageType.TEXT)
                .content(content)
                .clientMessageId("pending-1")
                .build());
    }

    private static void assertBadRequest(Runnable action, String code) {
        assertThatThrownBy(action::run)
                .isInstanceOfSatisfying(BadRequestException.class, e -> assertThat(e.getErrorCode()).isEqualTo(code));
    }

    @Test
    void textWithinTheLimitIsSentAndEchoesTheClientMessageId() {
        MessageDTO dto = send(new HashMap<>(Map.of("text", "0123456789")));

        assertThat(dto.getId()).isEqualTo(100L);
        assertThat(dto.getClientMessageId()).isEqualTo("pending-1");
    }

    @Test
    void newMessageIsBroadcastOnlyAfterCommit() {
        TransactionSynchronizationManager.initSynchronization();
        try {
            send(new HashMap<>(Map.of("text", "hi")));
            verify(messagingTemplate, never()).convertAndSend(anyString(), any(Object.class));

            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            verify(messagingTemplate).convertAndSend(org.mockito.ArgumentMatchers.eq("/topic/room.9"), any(Object.class));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void tooLongTextCaptionOrPersonalMessageIsABadRequest() {
        assertBadRequest(() -> send(new HashMap<>(Map.of("text", "01234567890"))), "MESSAGE_TOO_LONG");
        assertBadRequest(() -> send(new HashMap<>(Map.of("text", "ok", "personalMessage", "01234567890"))),
                "MESSAGE_TOO_LONG");
        assertBadRequest(() -> send(new HashMap<>(Map.of("caption", "01234567890"))), "MESSAGE_TOO_LONG");
        verify(messageRepository, never()).save(any(Message.class));
    }

    @Test
    void nonStringTextIsABadRequest() {
        assertBadRequest(() -> send(new HashMap<>(Map.of("text", 42))), "INVALID_MESSAGE_CONTENT");
        assertBadRequest(() -> send(new HashMap<>(Map.of("text", Map.of("nested", "x")))), "INVALID_MESSAGE_CONTENT");
        verify(messageRepository, never()).save(any(Message.class));
    }

    @Test
    void oversizedContentIsABadRequest() {
        String padding = "x".repeat((int) MessageContentValidator.maxContentBytes(MAX_LENGTH));
        assertBadRequest(() -> send(new HashMap<>(Map.of("text", "ok", "filename", padding))),
                "MESSAGE_CONTENT_TOO_LARGE");
    }

    @Test
    void emojiCountsAsOneCharacter() {
        // 10 emoji = 20 UTF-16 units but 10 characters
        assertThat(send(new HashMap<>(Map.of("text", "😀".repeat(MAX_LENGTH)))).getId()).isEqualTo(100L);
    }

    @Test
    void editIsLimitedLikeSend() {
        Message message = Message.builder().room(room).sender(alice).type(Message.MessageType.TEXT)
                .content(new HashMap<>(Map.of("text", "old"))).timestamp(Instant.now()).build();
        message.setId(5L);
        message.setCreatedAt(Instant.now());
        when(messageRepository.findById(5L)).thenReturn(Optional.of(message));

        assertBadRequest(() -> messageService.editMessage(KC, 5L, "01234567890"), "MESSAGE_TOO_LONG");
        assertThat(message.getContent()).containsEntry("text", "old");

        assertThat(messageService.editMessage(KC, 5L, "new").getContent()).containsEntry("text", "new");
    }

    @Test
    void aNewMessageUnarchivesTheRoomAndNotifiesLikeAnUnarchive() {
        room.setIsArchived(true);

        send(new HashMap<>(Map.of("text", "back")));

        assertThat(room.getIsArchived()).isFalse();
        verify(roomRepository).save(room);
        verify(archiveNotifier).notifyArchiveChange(room);
    }

    @Test
    void aMessageInAnActiveRoomDoesNotTouchTheArchiveState() {
        send(new HashMap<>(Map.of("text", "hi")));

        verify(archiveNotifier, never()).notifyArchiveChange(any());
    }
}
