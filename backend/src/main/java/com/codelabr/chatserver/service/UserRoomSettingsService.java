package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.domain.UserClassification;
import com.codelabr.chatserver.domain.UserRoomSettings;
import com.codelabr.chatserver.dto.UpdateRoomSettingsRequest;
import com.codelabr.chatserver.dto.UserRoomSettingsDTO;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserClassificationRepository;
import com.codelabr.chatserver.repository.UserRoomSettingsRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserRoomSettingsService {

    private final UserRoomSettingsRepository roomSettingsRepository;
    private final UserClassificationRepository classificationRepository;
    private final RoomRepository roomRepository;
    private final RoomMembershipService roomMembershipService;
    private final MessageRepository messageRepository;
    private final UserService userService;

    // Setter injection with @Lazy breaks a potential circular dependency
    private SimpMessagingTemplate messagingTemplate;

    @Lazy
    @org.springframework.beans.factory.annotation.Autowired
    public void setMessagingTemplate(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    /**
     * Get or create room settings for a user/room combination
     */
    @Transactional
    public UserRoomSettings getOrCreateSettings(User user, Room room) {
        return roomSettingsRepository.findByUserIdAndRoomId(user.getId(), room.getId())
                .orElseGet(() -> {
                    UserRoomSettings settings = UserRoomSettings.builder()
                            .user(user)
                            .room(room)
                            .build();
                    return roomSettingsRepository.save(settings);
                });
    }

    /**
     * Get room settings for a user
     */
    @Transactional
    public UserRoomSettingsDTO getRoomSettings(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Verify user is participant
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new RuntimeException("Not a participant of this room");
        }

        return roomSettingsRepository.findByUserIdAndRoomId(user.getId(), roomId)
                .map(UserRoomSettingsDTO::fromEntity)
                .orElse(null);
    }

    /**
     * Get all room settings for a user
     */
    @Transactional
    public List<UserRoomSettingsDTO> getAllRoomSettings(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        return roomSettingsRepository.findByUserId(user.getId()).stream()
                .map(UserRoomSettingsDTO::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Update room settings
     */
    @Transactional
    public UserRoomSettingsDTO updateRoomSettings(String keycloakId, Long roomId, UpdateRoomSettingsRequest request) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Verify user is participant
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new RuntimeException("Not a participant of this room");
        }

        UserRoomSettings settings = getOrCreateSettings(user, room);

        // Handle pin/unpin
        if (request.getIsPinned() != null) {
            settings.setIsPinned(request.getIsPinned());
            settings.setPinnedAt(request.getIsPinned() ? Instant.now() : null);
        }

        // Handle classification
        if (request.getClassificationId() != null) {
            if (request.getClassificationId() == 0) {
                // 0 means clear classification
                settings.setClassification(null);
            } else {
                UserClassification classification = classificationRepository.findByIdAndUserId(
                        request.getClassificationId(), user.getId())
                        .orElseThrow(() -> new RuntimeException("Classification not found"));
                settings.setClassification(classification);
            }
        }

        // Handle manual unread
        if (request.getIsManuallyUnread() != null) {
            settings.setIsManuallyUnread(request.getIsManuallyUnread());
        }

        // Handle mute
        if (request.getIsMuted() != null) {
            settings.setIsMuted(request.getIsMuted());
            settings.setMutedAt(request.getIsMuted() ? Instant.now() : null);
        }

        // Handle deletion
        if (request.getIsDeleted() != null) {
            settings.setIsDeleted(request.getIsDeleted());
            if (request.getIsDeleted()) {
                settings.setDeletedAt(Instant.now());
                // Store the last message ID at deletion time
                Long lastMessageId = messageRepository.findLastMessageIdInRoom(roomId);
                settings.setDeletedAtMessageId(lastMessageId);
                // Also set historyDeletedAtMessageId to permanently hide messages before deletion
                // This ensures old messages stay hidden even when the room is restored
                settings.setHistoryDeletedAtMessageId(lastMessageId);
                settings.setHistoryDeletedAt(Instant.now());
            } else {
                settings.setDeletedAt(null);
                settings.setDeletedAtMessageId(null);
                // Note: We intentionally do NOT clear historyDeletedAtMessageId here
                // This ensures that deleted messages remain hidden after room restoration
            }
        }

        UserRoomSettings saved = roomSettingsRepository.save(settings);
        log.info("Room settings updated for room {} by user {}", roomId, user.getUsername());

        // Broadcast to user's connected devices
        broadcastRoomSettingsChange(keycloakId, roomId, UserRoomSettingsDTO.fromEntity(saved));

        return UserRoomSettingsDTO.fromEntity(saved);
    }

    /**
     * Pin a room
     */
    @Transactional
    public UserRoomSettingsDTO pinRoom(String keycloakId, Long roomId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .isPinned(true)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Unpin a room
     */
    @Transactional
    public UserRoomSettingsDTO unpinRoom(String keycloakId, Long roomId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .isPinned(false)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Classify a room
     */
    @Transactional
    public UserRoomSettingsDTO classifyRoom(String keycloakId, Long roomId, Long classificationId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .classificationId(classificationId)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Mark a room as manually unread
     */
    @Transactional
    public UserRoomSettingsDTO markAsUnread(String keycloakId, Long roomId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .isManuallyUnread(true)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Clear manual unread flag
     */
    @Transactional
    public UserRoomSettingsDTO markAsRead(String keycloakId, Long roomId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .isManuallyUnread(false)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Mute a room (disable notifications)
     */
    @Transactional
    public UserRoomSettingsDTO muteRoom(String keycloakId, Long roomId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .isMuted(true)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Unmute a room (enable notifications)
     */
    @Transactional
    public UserRoomSettingsDTO unmuteRoom(String keycloakId, Long roomId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .isMuted(false)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Soft delete a room (hide it from view)
     */
    @Transactional
    public UserRoomSettingsDTO deleteRoom(String keycloakId, Long roomId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .isDeleted(true)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Restore a deleted room
     */
    @Transactional
    public UserRoomSettingsDTO restoreRoom(String keycloakId, Long roomId) {
        UpdateRoomSettingsRequest request = UpdateRoomSettingsRequest.builder()
                .isDeleted(false)
                .build();
        return updateRoomSettings(keycloakId, roomId, request);
    }

    /**
     * Clear conversation history (hide all messages but keep room visible)
     * Unlike deleteRoom, the room remains in the room list.
     */
    @Transactional
    public UserRoomSettingsDTO clearHistory(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Verify user is participant
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new RuntimeException("Not a participant of this room");
        }

        UserRoomSettings settings = getOrCreateSettings(user, room);

        // Store the last message ID - all messages up to this point will be hidden
        Long lastMessageId = messageRepository.findLastMessageIdInRoom(roomId);
        settings.setHistoryDeletedAtMessageId(lastMessageId);
        settings.setHistoryDeletedAt(Instant.now());

        UserRoomSettings saved = roomSettingsRepository.save(settings);
        log.info("Conversation history cleared for room {} by user {}", roomId, user.getUsername());

        // Broadcast to user's connected devices
        broadcastRoomSettingsChange(keycloakId, roomId, UserRoomSettingsDTO.fromEntity(saved));

        return UserRoomSettingsDTO.fromEntity(saved);
    }

    /**
     * Get IDs of rooms that are deleted (hidden) for a user
     */
    @Transactional
    public Set<Long> getDeletedRoomIds(Long userId) {
        return roomSettingsRepository.findDeletedRoomIdsByUserId(userId);
    }

    /**
     * Get IDs of rooms that are pinned for a user
     */
    @Transactional
    public Set<Long> getPinnedRoomIds(Long userId) {
        return roomSettingsRepository.findPinnedRoomIdsByUserId(userId);
    }

    /**
     * Check if a room should be restored (new messages since deletion)
     */
    @Transactional
    public void checkAndRestoreDeletedRooms(Long userId, Long roomId, Long newMessageId) {
        roomSettingsRepository.findByUserIdAndRoomId(userId, roomId)
                .ifPresent(settings -> {
                    if (settings.getIsDeleted() && settings.getDeletedAtMessageId() != null) {
                        if (newMessageId > settings.getDeletedAtMessageId()) {
                            settings.setIsDeleted(false);
                            settings.setDeletedAt(null);
                            settings.setDeletedAtMessageId(null);
                            roomSettingsRepository.save(settings);
                            log.info("Room {} restored for user {} due to new message", roomId, userId);

                            // Broadcast restoration to user
                            User user = settings.getUser();
                            broadcastRoomSettingsChange(user.getKeycloakId(), roomId, UserRoomSettingsDTO.fromEntity(settings));
                        }
                    }
                });
    }

    /**
     * Broadcast room settings change to user's connected devices
     */
    private void broadcastRoomSettingsChange(String keycloakId, Long roomId, UserRoomSettingsDTO settings) {
        Map<String, Object> data = new HashMap<>();
        data.put("roomId", roomId);
        data.put("settings", settings);

        WebSocketMessage message = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.ROOM_SETTINGS_UPDATED)
                .timestamp(Instant.now())
                .data(data)
                .build();

        // Broadcast to web clients via STOMP
        messagingTemplate.convertAndSendToUser(
                keycloakId,
                "/queue/notifications",
                message
        );

        log.debug("Broadcast room settings change to user {}: roomId={}", keycloakId, roomId);
    }
}
