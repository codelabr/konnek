package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.exception.BusinessRuleException;
import com.codelabr.chatserver.exception.ResourceNotFoundException;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class PinMessageService {

    private final MessageRepository messageRepository;
    private final RoomMembershipService roomMembershipService;
    private final UserService userService;
    private final SimpMessagingTemplate messagingTemplate;

    private static final int MAX_PINNED_PER_ROOM = 50;

    @Transactional
    public MessageDTO pinMessage(String keycloakId, Long messageId) {
        User user = userService.findByKeycloakId(keycloakId);
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException("Message", messageId));

        // Verify user is in room
        if (!roomMembershipService.isMember(message.getRoom().getId(), user.getId())) {
            throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
        }

        // Check if already pinned
        if (message.getIsPinned()) {
            return MessageDTO.fromEntity(message);
        }

        // Check max pins limit
        long pinnedCount = messageRepository.countPinnedByRoomId(message.getRoom().getId(), user.getId());
        if (pinnedCount >= MAX_PINNED_PER_ROOM) {
            throw new BusinessRuleException("PIN_LIMIT_REACHED", "A room can have at most " + MAX_PINNED_PER_ROOM + " pinned messages");
        }

        message.setIsPinned(true);
        message.setPinnedAt(Instant.now());
        message.setPinnedBy(user);

        Message saved = messageRepository.save(message);
        MessageDTO dto = MessageDTO.fromEntity(saved);

        Long roomId = message.getRoom().getId();

        // Broadcast to room via STOMP (web)
        broadcastToRoom(roomId, WebSocketMessage.MessageType.MESSAGE_PINNED, dto);

        return dto;
    }

    @Transactional
    public void unpinMessage(String keycloakId, Long messageId) {
        User user = userService.findByKeycloakId(keycloakId);
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException("Message", messageId));

        // Verify user is in room
        if (!roomMembershipService.isMember(message.getRoom().getId(), user.getId())) {
            throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
        }

        if (!message.getIsPinned()) {
            return;
        }

        Long roomId = message.getRoom().getId();

        message.setIsPinned(false);
        message.setPinnedAt(null);
        message.setPinnedBy(null);

        messageRepository.save(message);

        // Broadcast to room via STOMP (web)
        PinEvent event = new PinEvent(messageId);
        broadcastToRoom(roomId, WebSocketMessage.MessageType.MESSAGE_UNPINNED, event);
    }

    @Transactional
    public List<MessageDTO> getPinnedMessages(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);

        // Verify user is in room
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
        }

        return messageRepository.findPinnedByRoomId(roomId, user.getId()).stream()
                .map(MessageDTO::fromEntity)
                .collect(Collectors.toList());
    }

    private void broadcastToRoom(Long roomId, WebSocketMessage.MessageType type, Object data) {
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(type)
                .timestamp(Instant.now())
                .data(data)
                .build();

        messagingTemplate.convertAndSend("/topic/room." + roomId, wsMessage);
    }

    record PinEvent(Long messageId) {}
}
