package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The per-room switch. Turning summaries off deletes the room's existing summaries and bookkeeping in the same
 * transaction; members are told after commit so open Summary panels close.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RoomSummarySettingsService {

    private final RoomSummaryAccess access;
    private final RoomRepository roomRepository;
    private final RoomSummarySegmentRepository segmentRepository;
    private final RoomSummaryStateRepository stateRepository;
    private final AuditService auditService;
    private final SimpMessagingTemplate messagingTemplate;

    /** Returns whether summaries are now disabled for the room. */
    @Transactional
    public boolean setDisabled(String keycloakId, Long roomId, boolean disabled) {
        RoomSummaryAccess.Context context = access.resolve(keycloakId, roomId, true);
        if (!context.canManage()) {
            throw new AccessDeniedException("Only the room's creator or an admin can change this");
        }
        Room room = context.room();
        if (Boolean.TRUE.equals(room.getSummariesDisabled()) == disabled) {
            return disabled;
        }
        room.setSummariesDisabled(disabled);
        roomRepository.save(room);
        Map<String, Object> details = new LinkedHashMap<>();
        if (disabled) {
            int deleted = segmentRepository.deleteByRoomId(roomId);
            stateRepository.deleteByRoomId(roomId);
            details.put("segmentsDeleted", deleted);
        }
        auditService.record(disabled ? AuditService.ROOM_SUMMARIES_DISABLED : AuditService.ROOM_SUMMARIES_ENABLED,
                "ROOM", roomId, details);
        log.info("[Summary] Summaries {} for room {} by {}", disabled ? "disabled" : "enabled", roomId,
                context.user().getUsername());
        notifyAfterCommit(roomId, disabled);
        return disabled;
    }

    private void notifyAfterCommit(long roomId, boolean disabled) {
        Runnable send = () -> {
            try {
                messagingTemplate.convertAndSend("/topic/room." + roomId, WebSocketMessage.builder()
                        .type(WebSocketMessage.MessageType.ROOM_SUMMARY_UPDATED)
                        .timestamp(Instant.now())
                        .data(Map.of("roomId", roomId, "summariesDisabled", disabled))
                        .build());
            } catch (RuntimeException e) {
                log.warn("[Summary] Could not notify room {}: {}", roomId, e.getMessage());
            }
        };
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            send.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                send.run();
            }
        });
    }
}
