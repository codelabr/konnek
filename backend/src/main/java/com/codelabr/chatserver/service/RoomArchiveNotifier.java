package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.RoomDTO;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Tells clients that a room was archived or restored. Archived rooms are left out of room lists, so an archive is a
 * ROOM_DELETED on the room topic (clients drop the room) and a restore is a ROOM_CREATED on every participant's
 * personal queue (clients add it back). Used by the admin archive toggle, the auto-archive job and the restore
 * caused by a new message in an archived room. The payload is built immediately (inside the caller's transaction)
 * and sent after commit.
 */
@Component
@RequiredArgsConstructor
public class RoomArchiveNotifier {

    private final SimpMessagingTemplate messagingTemplate;

    public void notifyArchiveChange(Room room) {
        Long roomId = room.getId();
        if (Boolean.TRUE.equals(room.getIsArchived())) {
            WebSocketMessage message = message(WebSocketMessage.MessageType.ROOM_DELETED, Map.of("roomId", roomId));
            afterCommit(() -> messagingTemplate.convertAndSend("/topic/room." + roomId, message));
            return;
        }
        WebSocketMessage message = message(WebSocketMessage.MessageType.ROOM_CREATED, RoomDTO.fromEntity(room));
        List<String> keycloakIds = room.getParticipants().stream()
                .map(User::getKeycloakId)
                .filter(Objects::nonNull)
                .toList();
        afterCommit(() -> keycloakIds.forEach(keycloakId ->
                messagingTemplate.convertAndSendToUser(keycloakId, "/queue/notifications", message)));
    }

    private static WebSocketMessage message(WebSocketMessage.MessageType type, Object data) {
        return WebSocketMessage.builder()
                .type(type)
                .timestamp(Instant.now())
                .data(data)
                .build();
    }

    private static void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}
