package com.codelabr.chatserver.service;

import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.exception.BusinessRuleException;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.UserRoomSettings;
import com.codelabr.chatserver.dto.RoomDTO;
import com.codelabr.chatserver.dto.UserDTO;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class RoomService {

    private final RoomRepository roomRepository;

    private final RoomMembershipService roomMembershipService;
    private final com.codelabr.chatserver.repository.MessageRepository messageRepository;
    private final com.codelabr.chatserver.repository.UserRoomSettingsRepository roomSettingsRepository;
    private final com.codelabr.chatserver.repository.FriendRepository friendRepository;
    private final UserService userService;
    private final MessageService messageService;
    private final SimpMessagingTemplate messagingTemplate;
    private final S3Client s3Client;
    private final SettingsService settingsService;
    private final ContactCacheService contactCacheService;
    private final UserVisibilityService userVisibilityService;
    private final MediaService mediaService;
    private final com.codelabr.chatserver.websocket.web.WebSocketSessionRegistry webSocketSessionRegistry;
    private final String bucketName = "chat-media";

    // System message event types
    public static final String EVENT_MEMBER_JOIN = "MEMBER_JOIN";
    public static final String EVENT_MEMBER_LEAVE = "MEMBER_LEAVE";
    public static final String EVENT_MEMBER_ADDED = "MEMBER_ADDED";
    public static final String EVENT_MEMBERS_ADDED = "MEMBERS_ADDED";
    public static final String EVENT_MEMBER_REMOVED = "MEMBER_REMOVED";
    public static final String EVENT_ROOM_NAME_CHANGED = "ROOM_NAME_CHANGED";
    public static final String EVENT_ROOM_AVATAR_CHANGED = "ROOM_AVATAR_CHANGED";
    public static final String EVENT_ROOM_AVATAR_REMOVED = "ROOM_AVATAR_REMOVED";

    @Transactional
    public RoomDTO createRoom(String keycloakId, CreateRoomRequest request) {
        User creator = userService.findByKeycloakId(keycloakId);

        // Direct rooms have their own endpoint (one room per pair of users)
        Room.RoomType roomType = request.type();
        if (roomType != Room.RoomType.GROUP && roomType != Room.RoomType.CHANNEL) {
            throw new BadRequestException("INVALID_ROOM_TYPE", "Room type must be GROUP or CHANNEL");
        }
        requireRoomCreationAllowed(creator);
        boolean isEncrypted = Boolean.TRUE.equals(request.isEncrypted());

        // Channels are public by default
        boolean isPublic = roomType == Room.RoomType.CHANNEL;

        Room room = Room.builder()
                .name(request.name())
                .type(roomType)
                .description(request.description())
                .createdBy(creator)
                .isEncrypted(isEncrypted)
                .isArchived(false)
                .isPublic(isPublic)
                .participants(new HashSet<>())
                .build();

        room.addParticipant(creator);

        // Add other participants
        if (request.participantIds() != null) {
            Set<Long> others = new HashSet<>(request.participantIds());
            others.remove(creator.getId());
            requireMemberLimit(others.size() + 1);

            for (Long participantId : others) {
                User participant = userService.findById(participantId);
                room.addParticipant(participant);
            }
        }

        Room saved = roomRepository.save(room);

        // Invalidate contact cache for all participants (they now share a room)
        Set<Long> participantIds = saved.getParticipants().stream()
                .map(User::getId)
                .collect(Collectors.toSet());
        contactCacheService.invalidateUsersContacts(participantIds);

        log.info("Created room: {} by user: {}", saved.getName(), creator.getUsername());

        return RoomDTO.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public List<RoomDTO> getUserRooms(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);

        // Get deleted room IDs to filter them out
        Set<Long> deletedRoomIds = roomSettingsRepository.findDeletedRoomIdsByUserId(user.getId());

        var visibleRooms = roomRepository.findActiveRoomsByUserId(user.getId()).stream()
                .filter(room -> !deletedRoomIds.contains(room.getId()))
                .toList();
        List<RoomDTO> rooms = enrichRoomDTOs(visibleRooms, user.getId());

        // Sort: pinned first (by pinnedAt), then by lastMessage timestamp
        rooms.sort((a, b) -> {
            // Pinned rooms first
            if (Boolean.TRUE.equals(a.getIsPinned()) && !Boolean.TRUE.equals(b.getIsPinned())) {
                return -1;
            }
            if (!Boolean.TRUE.equals(a.getIsPinned()) && Boolean.TRUE.equals(b.getIsPinned())) {
                return 1;
            }
            // Both pinned - sort by pinnedAt
            if (Boolean.TRUE.equals(a.getIsPinned()) && Boolean.TRUE.equals(b.getIsPinned())) {
                if (a.getPinnedAt() != null && b.getPinnedAt() != null) {
                    return a.getPinnedAt().compareTo(b.getPinnedAt());
                }
            }
            // Not pinned - sort by last message timestamp (newest first)
            Instant aTime = a.getLastMessage() != null ? a.getLastMessage().getTimestamp() : a.getCreatedAt();
            Instant bTime = b.getLastMessage() != null ? b.getLastMessage().getTimestamp() : b.getCreatedAt();
            if (aTime != null && bTime != null) {
                return bTime.compareTo(aTime);
            }
            return 0;
        });

        return rooms;
    }

    /**
     * Room list: the same data as enrichRoomDTO for every room, but with a fixed number of queries
     * (settings, last message ids + unread counts, last messages, nicknames) instead of four per room.
     */
    private List<RoomDTO> enrichRoomDTOs(List<Room> rooms, Long userId) {
        if (rooms.isEmpty()) {
            return new ArrayList<>();
        }
        List<Long> roomIds = rooms.stream().map(Room::getId).toList();

        Map<Long, UserRoomSettings> settingsByRoom = roomSettingsRepository.findByUserIdAndRoomIdIn(userId, roomIds)
                .stream()
                .collect(Collectors.toMap(s -> s.getRoom().getId(), s -> s));

        Map<Long, Long> lastMessageIdByRoom = new HashMap<>();
        Map<Long, Integer> unreadByRoom = new HashMap<>();
        for (Object[] row : messageRepository.findRoomListStats(roomIds, userId)) {
            Long roomId = ((Number) row[0]).longValue();
            if (row[1] != null) {
                lastMessageIdByRoom.put(roomId, ((Number) row[1]).longValue());
            }
            unreadByRoom.put(roomId, row[2] != null ? ((Number) row[2]).intValue() : 0);
        }
        Map<Long, Message> lastMessages = lastMessageIdByRoom.isEmpty()
                ? Map.of()
                : messageRepository.findWithSenderByIdIn(lastMessageIdByRoom.values()).stream()
                        .collect(Collectors.toMap(Message::getId, m -> m));

        List<RoomDTO> result = new ArrayList<>(rooms.size());
        for (Room room : rooms) {
            RoomDTO roomDTO = RoomDTO.fromEntity(room);
            UserRoomSettings settings = settingsByRoom.get(room.getId());
            if (settings != null) {
                applySettings(roomDTO, settings);
            }
            Long lastMessageId = lastMessageIdByRoom.get(room.getId());
            Message lastMessage = lastMessageId != null ? lastMessages.get(lastMessageId) : null;
            if (lastMessage != null) {
                applyLastMessage(roomDTO, lastMessage);
            }
            roomDTO.setUnreadCount(unreadByRoom.getOrDefault(room.getId(), 0));
            result.add(roomDTO);
        }
        enrichDirectRoomNicknames(result, userId);
        return result;
    }

    private static void applySettings(RoomDTO roomDTO, UserRoomSettings settings) {
        roomDTO.setIsPinned(settings.getIsPinned());
        roomDTO.setPinnedAt(settings.getPinnedAt());
        roomDTO.setIsMuted(settings.getIsMuted());
        roomDTO.setMutedAt(settings.getMutedAt());
        roomDTO.setIsManuallyUnread(settings.getIsManuallyUnread());
        if (settings.getClassification() != null) {
            roomDTO.setClassification(
                com.codelabr.chatserver.dto.UserClassificationDTO.fromEntity(settings.getClassification())
            );
        }
    }

    private static void applyLastMessage(RoomDTO roomDTO, Message lastMessage) {
        var content = lastMessage.getContent();
        String messageText = content != null && content.containsKey("text")
                ? content.get("text").toString()
                : null;

        roomDTO.setLastMessage(RoomDTO.LastMessageDTO.builder()
                .id(lastMessage.getId())
                .content(messageText)
                .sender(lastMessage.getSender().getDisplayName())
                .senderId(lastMessage.getSender().getId())
                .type(lastMessage.getType().name())
                .timestamp(lastMessage.getTimestamp())
                .build());
    }

    /** Nicknames for the other participant of every DIRECT room, in one query. */
    private void enrichDirectRoomNicknames(List<RoomDTO> rooms, Long viewingUserId) {
        List<UserDTO> otherParticipants = rooms.stream()
                .filter(r -> r.getType() == Room.RoomType.DIRECT && r.getParticipants() != null)
                .flatMap(r -> r.getParticipants().stream())
                .filter(p -> !p.getId().equals(viewingUserId))
                .toList();
        if (otherParticipants.isEmpty()) {
            return;
        }
        Set<Long> otherIds = otherParticipants.stream().map(UserDTO::getId).collect(Collectors.toSet());
        Map<Long, String> nicknameMap = friendRepository.findNicknamesForFriends(viewingUserId, otherIds)
                .stream()
                .collect(Collectors.toMap(
                        friend -> friend.getFriend().getId(),
                        com.codelabr.chatserver.domain.Friend::getNickname
                ));
        for (UserDTO participant : otherParticipants) {
            String nickname = nicknameMap.get(participant.getId());
            if (nickname != null) {
                participant.setNickname(nickname);
            }
        }
    }

    @Transactional(readOnly = true)
    public RoomDTO getRoomById(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);

        // All users can only view rooms they're participants in
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new RuntimeException("User not in room");
        }

        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        return RoomDTO.fromEntity(room);
    }

    @Transactional
    public void joinRoom(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Self-service join is only for public channels; DMs and groups require being added by a member
        if (room.getType() != Room.RoomType.CHANNEL || !Boolean.TRUE.equals(room.getIsPublic())) {
            throw new AccessDeniedException("ROOM_NOT_JOINABLE", "This room cannot be joined");
        }

        if (!roomMembershipService.isMember(roomId, user.getId())) {
            requireMemberLimit(room.getParticipants().size() + 1);

            room.addParticipant(user);
            roomRepository.save(room);

            // Invalidate contact cache for joining user and all existing participants
            Set<Long> participantIds = room.getParticipants().stream()
                    .map(User::getId)
                    .collect(Collectors.toSet());
            contactCacheService.invalidateUsersContacts(participantIds);

            // Broadcast user joined
            broadcastToRoom(roomId, WebSocketMessage.MessageType.USER_JOINED,
                    new UserJoined(user.getId(), user.getUsername()));

            // Create system message for join
            messageService.createSystemMessage(room, user, EVENT_MEMBER_JOIN, null, null);

            log.info("User {} joined room {}", user.getUsername(), room.getName());
        }
    }

    @Transactional
    public void leaveRoom(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Prevent creator from leaving their own GROUP
        if (room.getType() == Room.RoomType.GROUP && room.getCreatedBy().getId().equals(user.getId())) {
            throw new RuntimeException("Group creator cannot leave. Delete the group instead.");
        }

        if (roomMembershipService.isMember(roomId, user.getId())) {
            // Store participant IDs before removing (includes the leaving user)
            Set<Long> participantIds = room.getParticipants().stream()
                    .map(User::getId)
                    .collect(Collectors.toSet());

            // Create system message for leave (before removing participant)
            messageService.createSystemMessage(room, user, EVENT_MEMBER_LEAVE, null, null);

            room.removeParticipant(user);
            roomRepository.save(room);

            // Invalidate contact cache for leaving user and all remaining participants
            contactCacheService.invalidateUsersContacts(participantIds);

            // Broadcast user left (for web clients via STOMP)
            broadcastToRoom(roomId, WebSocketMessage.MessageType.USER_LEFT,
                    new UserLeft(user.getId(), user.getUsername()));
            webSocketSessionRegistry.closeUserSessionsAfterCommit(user.getKeycloakId(), "left room");

            log.info("User {} left room {}", user.getUsername(), room.getName());
        }
    }

    @Transactional
    public RoomDTO updateRoom(String keycloakId, Long roomId, UpdateRoomRequest request, boolean isAdminOrModerator) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Permission check:
        // - For DIRECT: either participant can update (for font style, etc.)
        // - For GROUP: only creator can update
        // - For CHANNEL: admin or moderator can update
        boolean isCreator = room.getCreatedBy().getId().equals(user.getId());
        boolean isParticipant = room.getParticipants().stream()
                .anyMatch(p -> p.getId().equals(user.getId()));
        boolean canUpdate = (room.getType() == Room.RoomType.DIRECT && isParticipant)
                || (room.getType() == Room.RoomType.CHANNEL && isAdminOrModerator)
                || isCreator;

        if (!canUpdate) {
            throw new RuntimeException("You don't have permission to update this room");
        }

        String oldName = room.getName();
        boolean nameChanged = request.name() != null && !request.name().equals(oldName);

        if (request.name() != null) room.setName(request.name());
        if (request.description() != null) room.setDescription(request.description());
        if (request.avatarUrl() != null) {
            // Only this room's own uploaded avatar (the old file is deleted on the next upload)
            String ownAvatar = "^/api/media/room-avatars/" + room.getId() + "-[A-Za-z0-9-]+(\\.[A-Za-z0-9]{1,10})?$";
            if (!request.avatarUrl().matches(ownAvatar)) {
                throw new BadRequestException("INVALID_MEDIA_URL", "Room avatar must be uploaded through the upload endpoint");
            }
            room.setAvatarUrl(request.avatarUrl());
        }
        if (request.fontStyle() != null) {
            // Empty string clears the font style (reset to default)
            room.setFontStyle(request.fontStyle().isEmpty() ? null : request.fontStyle());
        }

        Room saved = roomRepository.save(room);
        RoomDTO dto = RoomDTO.fromEntity(saved);

        // Create system message for name change
        if (nameChanged) {
            log.info("About to create system message for name change in room {}", roomId);
            messageService.createSystemMessageWithExtra(room, user, EVENT_ROOM_NAME_CHANGED, request.name());
            log.info("System message created for name change in room {}", roomId);
        }

        // Broadcast room updated (STOMP for web)
        broadcastToRoom(roomId, WebSocketMessage.MessageType.ROOM_UPDATED, dto);

        return dto;
    }

    /**
     * Sets a new name and/or description (null leaves a field unchanged), posts the rename system message and
     * notifies room subscribers. Used by the admin path; runs in the caller's transaction after its checks.
     */
    RoomDTO applyDetails(Room room, User actor, String name, String description) {
        boolean nameChanged = name != null && !name.equals(room.getName());
        if (name != null) room.setName(name);
        if (description != null) room.setDescription(description.isEmpty() ? null : description);

        Room saved = roomRepository.save(room);
        RoomDTO dto = RoomDTO.fromEntity(saved);
        if (nameChanged) {
            messageService.createSystemMessageWithExtra(saved, actor, EVENT_ROOM_NAME_CHANGED, name);
        }
        broadcastToRoom(saved.getId(), WebSocketMessage.MessageType.ROOM_UPDATED, dto);
        return dto;
    }

    @Transactional
    public RoomDTO uploadRoomAvatar(String keycloakId, Long roomId, MultipartFile file, boolean isAdminOrModerator) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Permission check:
        // - For GROUP: only creator can upload avatar
        // - For CHANNEL: admin or moderator can upload avatar
        boolean isCreator = room.getCreatedBy().getId().equals(user.getId());
        boolean canUpdate = (room.getType() == Room.RoomType.CHANNEL && isAdminOrModerator) || isCreator;

        if (!canUpdate) {
            throw new RuntimeException("You don't have permission to update this room's avatar");
        }
        requireRoomAvatarAllowed(file);

        try {
            String contentType = file.getContentType();

            // Delete old avatar if exists
            if (room.getAvatarUrl() != null && room.getAvatarUrl().contains("room-avatars/")) {
                String oldKey = room.getAvatarUrl().substring(room.getAvatarUrl().lastIndexOf("room-avatars/"));
                try {
                    s3Client.deleteObject(DeleteObjectRequest.builder()
                            .bucket(bucketName)
                            .key(oldKey)
                            .build());
                } catch (Exception e) {
                    log.warn("Failed to delete old avatar: {}", oldKey, e);
                }
            }

            // Generate storage key
            String extension = file.getOriginalFilename() != null && file.getOriginalFilename().contains(".")
                    ? file.getOriginalFilename().substring(file.getOriginalFilename().lastIndexOf("."))
                    : ".jpg";
            String storageKey = "room-avatars/" + roomId + "-" + java.util.UUID.randomUUID() + extension;

            // Upload to S3
            PutObjectRequest putRequest = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(storageKey)
                    .contentType(contentType)
                    .build();

            s3Client.putObject(putRequest, RequestBody.fromInputStream(file.getInputStream(), file.getSize()));

            // Update room avatar URL (served through the backend media proxy)
            String avatarUrl = "/api/media/" + storageKey;
            room.setAvatarUrl(avatarUrl);

            Room saved = roomRepository.save(room);
            RoomDTO dto = RoomDTO.fromEntity(saved);

            // Create system message for avatar change
            log.info("About to create system message for avatar change in room {}", roomId);
            messageService.createSystemMessageWithExtra(room, user, EVENT_ROOM_AVATAR_CHANGED, null);
            log.info("System message created for avatar change in room {}", roomId);

            // Broadcast room updated (STOMP for web)
            broadcastToRoom(roomId, WebSocketMessage.MessageType.ROOM_UPDATED, dto);

            log.info("Uploaded avatar for room: {} by user: {}", room.getName(), user.getUsername());

            return dto;
        } catch (Exception e) {
            log.error("Error uploading room avatar", e);
            throw new RuntimeException("Failed to upload avatar", e);
        }
    }

    @Transactional
    public RoomDTO deleteRoomAvatar(String keycloakId, Long roomId, boolean isAdminOrModerator) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Permission check:
        // - For GROUP: only creator can delete avatar
        // - For CHANNEL: admin or moderator can delete avatar
        boolean isCreator = room.getCreatedBy().getId().equals(user.getId());
        boolean canUpdate = (room.getType() == Room.RoomType.CHANNEL && isAdminOrModerator) || isCreator;

        if (!canUpdate) {
            throw new RuntimeException("You don't have permission to delete this room's avatar");
        }

        // Delete from S3 if exists
        if (room.getAvatarUrl() != null && room.getAvatarUrl().contains("room-avatars/")) {
            String oldKey = room.getAvatarUrl().substring(room.getAvatarUrl().lastIndexOf("room-avatars/"));
            try {
                s3Client.deleteObject(DeleteObjectRequest.builder()
                        .bucket(bucketName)
                        .key(oldKey)
                        .build());
            } catch (Exception e) {
                log.warn("Failed to delete avatar from storage: {}", oldKey, e);
            }
        }

        room.setAvatarUrl(null);
        Room saved = roomRepository.save(room);
        RoomDTO dto = RoomDTO.fromEntity(saved);

        // Create system message for avatar removal
        log.info("About to create system message for avatar removal in room {}", roomId);
        messageService.createSystemMessageWithExtra(room, user, EVENT_ROOM_AVATAR_REMOVED, null);
        log.info("System message created for avatar removal in room {}", roomId);

        // Broadcast room updated (STOMP for web)
        broadcastToRoom(roomId, WebSocketMessage.MessageType.ROOM_UPDATED, dto);

        log.info("Deleted avatar for room: {} by user: {}", room.getName(), user.getUsername());

        return dto;
    }

    /**
     * Soft delete a room for all members (hide from everyone's view).
     * Only the room creator can perform this action for GROUP rooms.
     * The room data is preserved but hidden from all participants.
     */
    @Transactional
    public void deleteRoomForEveryone(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Cannot delete DIRECT rooms for everyone
        if (room.getType() == Room.RoomType.DIRECT) {
            throw new RuntimeException("Cannot delete direct message rooms for everyone");
        }

        // Permission check: only creator can delete for everyone
        boolean isCreator = room.getCreatedBy().getId().equals(user.getId());
        if (!isCreator) {
            throw new RuntimeException("Only the room creator can delete this room for everyone");
        }

        hideRoomForAllParticipants(room);

        log.info("Soft deleted room for everyone: {} (ID: {}) by user: {}", room.getName(), roomId, user.getUsername());
    }

    /**
     * Hides a room from every participant's room list and tells their clients to drop it. Shared by the creator's
     * "delete for everyone" and the admin delete; runs in the caller's transaction after its permission checks.
     * A later message in the room makes it visible again (see MessageService).
     */
    void hideRoomForAllParticipants(Room room) {
        Long roomId = room.getId();

        // Soft delete for all participants
        for (User participant : room.getParticipants()) {
            UserRoomSettings settings = roomSettingsRepository
                    .findByUserIdAndRoomId(participant.getId(), roomId)
                    .orElseGet(() -> {
                        UserRoomSettings newSettings = new UserRoomSettings();
                        newSettings.setUser(participant);
                        newSettings.setRoom(room);
                        return newSettings;
                    });

            settings.setIsDeleted(true);
            roomSettingsRepository.save(settings);
        }

        // Invalidate contact cache for all participants
        Set<Long> participantIds = room.getParticipants().stream()
                .map(User::getId)
                .collect(Collectors.toSet());
        contactCacheService.invalidateUsersContacts(participantIds);

        // Broadcast room deleted to all participants so their UI updates
        broadcastToRoom(roomId, WebSocketMessage.MessageType.ROOM_DELETED, Map.of("roomId", roomId));
    }

    private void broadcastToRoom(Long roomId, WebSocketMessage.MessageType type, Object data) {
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(type)
                .timestamp(Instant.now())
                .data(data)
                .build();

        messagingTemplate.convertAndSend("/topic/room." + roomId, wsMessage);
    }

    /**
     * Broadcast a message to all participants' personal notification queues.
     * Used for new room creation where participants aren't subscribed to the room topic yet.
     */
    private void broadcastToParticipants(Set<User> participants, WebSocketMessage.MessageType type, Object data) {
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(type)
                .timestamp(Instant.now())
                .data(data)
                .build();

        for (User participant : participants) {
            if (participant.getKeycloakId() != null) {
                messagingTemplate.convertAndSendToUser(
                        participant.getKeycloakId(),
                        "/queue/notifications",
                        wsMessage
                );
                log.debug("Sent {} to user {}", type, participant.getUsername());
            }
        }
    }

    /**
     * Server setting maxRoomsPerUser: groups and channels the user created that are not archived and not deleted for
     * everyone (direct rooms do not count). Checked by every creation path.
     */
    private void requireRoomCreationAllowed(User creator) {
        int max = settingsService.getServerSettings().getMaxRoomsPerUser();
        if (roomRepository.countCreatedGroupsAndChannels(creator.getId()) >= max) {
            throw new BusinessRuleException("ROOM_LIMIT_REACHED",
                    "You have reached the maximum of " + max + " groups and channels you can create. "
                            + "Delete or archive one first.");
        }
    }

    /** Server setting maxRoomMembers, checked against the member count a change would produce. */
    private void requireMemberLimit(int resultingMemberCount) {
        int max = settingsService.getServerSettings().getMaxRoomMembers();
        if (resultingMemberCount > max) {
            throw new BusinessRuleException("ROOM_MEMBER_LIMIT",
                    "The room would exceed the maximum of " + max + " members");
        }
    }

    /** Room avatars must be images within the general upload limit (413 FILE_TOO_LARGE otherwise). */
    private void requireRoomAvatarAllowed(MultipartFile file) {
        String contentType = file.getContentType();
        if (contentType == null || !contentType.startsWith("image/")) {
            throw new BadRequestException("INVALID_FILE_TYPE", "Only image files are allowed for room avatars");
        }
        mediaService.requireWithinUploadLimit(file.getSize());
    }

    public record CreateRoomRequest(String name, Room.RoomType type, String description,
                                     Boolean isEncrypted, Set<Long> participantIds) {}

    public record UpdateRoomRequest(String name, String description, String avatarUrl, String fontStyle) {}

    @Transactional
    public RoomDTO createDirectRoom(String keycloakId, Long targetUserId) {
        User creator = userService.findByKeycloakId(keycloakId);
        User target = userService.findById(targetUserId);

        // Check if DIRECT room already exists
        var existing = roomRepository.findDirectRoomBetweenUsers(creator.getId(), targetUserId);
        if (existing.isPresent()) {
            Room existingRoom = existing.get();
            log.info("DIRECT room already exists between {} and {} (roomId={})",
                    creator.getUsername(), target.getUsername(), existingRoom.getId());

            // Restore the room for current user if it was soft-deleted
            roomSettingsRepository.findByUserIdAndRoomId(creator.getId(), existingRoom.getId())
                    .ifPresent(settings -> {
                        if (settings.getIsDeleted()) {
                            settings.setIsDeleted(false);
                            settings.setDeletedAt(null);
                            settings.setDeletedAtMessageId(null);
                            roomSettingsRepository.save(settings);
                            log.info("Restored soft-deleted room {} for user {}",
                                    existingRoom.getId(), creator.getUsername());
                        }
                    });

            return RoomDTO.fromEntity(existingRoom);
        }

        // No new DM between users where either side has blocked the other
        if (friendRepository.isBlocked(creator.getId(), targetUserId)) {
            throw new AccessDeniedException("USER_BLOCKED", "You cannot start a conversation with this user");
        }

        // Auto-generate name: other participant's displayName
        String roomName = target.getDisplayName();

        Room room = Room.builder()
                .name(roomName)
                .type(Room.RoomType.DIRECT)
                .createdBy(creator)
                .isEncrypted(false)
                .isArchived(false)
                .isPublic(false)
                .participants(new HashSet<>())
                .build();

        room.addParticipant(creator);
        room.addParticipant(target);

        Room saved = roomRepository.save(room);

        // Invalidate contact cache for both users (they now share a room)
        contactCacheService.invalidateUserContacts(creator.getId());
        contactCacheService.invalidateUserContacts(target.getId());

        log.info("Created NEW DIRECT room: {} (id={}) between {} and {}",
                saved.getName(), saved.getId(), creator.getUsername(), target.getUsername());

        return RoomDTO.fromEntity(saved);
    }

    @Transactional
    public RoomDTO createGroupRoom(String keycloakId, String name, Set<Long> participantIds,
                                     MultipartFile avatar, Integer avatarPositionX,
                                     Integer avatarPositionY, Double avatarZoom) {
        User creator = userService.findByKeycloakId(keycloakId);

        // Validate name
        if (name == null || name.trim().isEmpty()) {
            throw new RuntimeException("Group name is required");
        }
        String trimmedName = name.trim();
        if (trimmedName.length() < 2 || trimmedName.length() > 50) {
            throw new RuntimeException("Group name must be between 2 and 50 characters");
        }

        // Validate minimum participants (creator + at least 2 others for a group)
        if (participantIds == null || participantIds.size() < 2) {
            throw new RuntimeException("Group must have at least 2 other participants");
        }

        Set<Long> others = new HashSet<>(participantIds);
        others.remove(creator.getId());
        requireMemberLimit(others.size() + 1);
        requireRoomCreationAllowed(creator);
        if (avatar != null && !avatar.isEmpty()) {
            requireRoomAvatarAllowed(avatar);
        }

        // Get all participants
        Set<User> participants = new HashSet<>();
        participants.add(creator);
        for (Long participantId : others) {
            User participant = userService.findById(participantId);
            participants.add(participant);
        }

        Room room = Room.builder()
                .name(trimmedName)
                .type(Room.RoomType.GROUP)
                .createdBy(creator)
                .isEncrypted(false)
                .isArchived(false)
                .isPublic(false)
                .avatarPositionX(avatarPositionX != null ? avatarPositionX : 50)
                .avatarPositionY(avatarPositionY != null ? avatarPositionY : 50)
                .avatarZoom(avatarZoom != null ? avatarZoom : 1.0)
                .participants(new HashSet<>())
                .build();

        for (User participant : participants) {
            room.addParticipant(participant);
        }

        // Save room first to get ID for avatar storage
        Room saved = roomRepository.save(room);

        // Upload avatar if provided
        if (avatar != null && !avatar.isEmpty()) {
            try {
                String contentType = avatar.getContentType();

                String extension = avatar.getOriginalFilename() != null && avatar.getOriginalFilename().contains(".")
                        ? avatar.getOriginalFilename().substring(avatar.getOriginalFilename().lastIndexOf("."))
                        : ".jpg";
                String storageKey = "room-avatars/" + saved.getId() + "-" + java.util.UUID.randomUUID() + extension;

                PutObjectRequest putRequest = PutObjectRequest.builder()
                        .bucket(bucketName)
                        .key(storageKey)
                        .contentType(contentType)
                        .build();

                s3Client.putObject(putRequest, RequestBody.fromInputStream(avatar.getInputStream(), avatar.getSize()));

                saved.setAvatarUrl("/api/media/" + storageKey);
                saved = roomRepository.save(saved);
            } catch (Exception e) {
                log.error("Failed to upload group avatar", e);
                // Continue without avatar - don't fail the group creation
            }
        }

        // Invalidate contact cache for all participants (they now share a room)
        Set<Long> participantUserIds = participants.stream()
                .map(User::getId)
                .collect(Collectors.toSet());
        contactCacheService.invalidateUsersContacts(participantUserIds);

        log.info("Created GROUP room: {} with {} participants", saved.getName(), participants.size());

        // Broadcast new room to all participants
        RoomDTO roomDTO = RoomDTO.fromEntity(saved);
        broadcastToParticipants(participants, WebSocketMessage.MessageType.ROOM_CREATED, roomDTO);

        return roomDTO;
    }

    @Transactional(readOnly = true)
    public List<RoomDTO> searchPublicChannels(String search) {
        String searchQuery = com.codelabr.chatserver.util.QueryUtils.escapeLike(search != null ? search : "");
        return roomRepository.findPublicChannels(searchQuery).stream()
                .map(this::toPublicChannelDTO)
                .collect(Collectors.toList());
    }

    /**
     * Search public channels with pagination and sorting.
     */
    @Transactional(readOnly = true)
    public PublicChannelsResponse searchPublicChannelsPaginated(String search, String sortBy, int limit, int offset) {
        String searchQuery = com.codelabr.chatserver.util.QueryUtils.escapeLike(search != null ? search : "");
        log.info("Searching public channels: search='{}', sortBy='{}', limit={}, offset={}", searchQuery, sortBy, limit, offset);

        try {
            List<RoomDTO> channels;
            long total;

            if ("name".equalsIgnoreCase(sortBy)) {
                // Use JPQL query with Page for name sorting
                log.info("Using findPublicChannelsSortByNameAsc query");
                int pageNumber = offset / limit;
                org.springframework.data.domain.Pageable pageable = org.springframework.data.domain.PageRequest.of(pageNumber, limit);
                org.springframework.data.domain.Page<Room> page = roomRepository.findPublicChannelsSortByNameAsc(searchQuery, pageable);

                channels = page.getContent().stream()
                        .map(this::toPublicChannelDTO)
                        .collect(Collectors.toList());
                total = page.getTotalElements();
                log.info("JPQL query returned {} channels, total: {}", channels.size(), total);
            } else {
                // Use native query for member count sorting
                log.info("Using findPublicChannelsSortByMembersDescNative query");
                List<Room> rooms = roomRepository.findPublicChannelsSortByMembersDescNative(searchQuery, limit, offset);
                total = roomRepository.countPublicChannels(searchQuery);

                channels = rooms.stream()
                        .map(this::toPublicChannelDTO)
                        .collect(Collectors.toList());
                log.info("Native query returned {} channels, total: {}", channels.size(), total);
            }

            boolean hasMore = offset + channels.size() < total;
            return new PublicChannelsResponse(channels, total, hasMore);

        } catch (Exception e) {
            log.error("Error searching public channels, falling back to simple query", e);

            // Fallback to simple query
            List<Room> allChannels = roomRepository.findPublicChannels(searchQuery);
            log.info("Fallback query returned {} channels", allChannels.size());

            // Manual pagination
            int start = Math.min(offset, allChannels.size());
            int end = Math.min(offset + limit, allChannels.size());
            List<RoomDTO> channels = allChannels.subList(start, end).stream()
                    .map(this::toPublicChannelDTO)
                    .collect(Collectors.toList());

            return new PublicChannelsResponse(channels, allChannels.size(), end < allChannels.size());
        }
    }

    /**
     * Get room members with pagination.
     */
    @Transactional(readOnly = true)
    public RoomMembersResponse getRoomMembers(String keycloakId, Long roomId, int limit, int offset) {
        // Verify room exists
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Members of DMs and private groups are only visible to people inside; public channels are open
        boolean publicChannel = room.getType() == Room.RoomType.CHANNEL && Boolean.TRUE.equals(room.getIsPublic());
        User viewer = userService.findByKeycloakId(keycloakId);
        if (!publicChannel) {
            if (!roomMembershipService.isMember(roomId, viewer.getId())) {
                throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
            }
        }

        // Convert offset/limit to page number
        int pageNumber = offset / limit;
        org.springframework.data.domain.Pageable pageable = org.springframework.data.domain.PageRequest.of(pageNumber, limit);

        org.springframework.data.domain.Page<User> page = roomRepository.findRoomMembers(roomId, pageable);

        // Contact details only for the viewer's friends / room-mates (non-members browsing a public channel see public profiles)
        List<com.codelabr.chatserver.dto.UserDTO> members = userVisibilityService.forViewer(page.getContent().stream()
                .map(com.codelabr.chatserver.dto.UserDTO::fromEntity)
                .collect(Collectors.toList()), viewer.getId());

        long total = page.getTotalElements();
        boolean hasMore = offset + members.size() < total;

        return new RoomMembersResponse(members, total, hasMore);
    }

    /** Channel discovery is visible to everyone, so member/creator profiles carry no contact details. */
    private RoomDTO toPublicChannelDTO(Room room) {
        RoomDTO dto = RoomDTO.fromEntity(room);
        userVisibilityService.stripPrivateFields(dto);
        return dto;
    }

    // Response records for paginated endpoints
    public record PublicChannelsResponse(List<RoomDTO> channels, long total, boolean hasMore) {}
    public record RoomMembersResponse(List<com.codelabr.chatserver.dto.UserDTO> members, long total, boolean hasMore) {}

    /**
     * Add members to a room.
     * For private groups: any participant can add members.
     * For public channels: only admin/moderator (room creator) can add members.
     */
    @Transactional
    public RoomDTO addMembers(String keycloakId, Long roomId, Set<Long> memberIds) {
        User actor = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Verify actor is in room
        if (!roomMembershipService.isMember(roomId, actor.getId())) {
            throw new RuntimeException("User not in room");
        }

        // A DM is strictly two people; adding a third would expose the whole private history
        if (room.getType() == Room.RoomType.DIRECT) {
            throw new AccessDeniedException("DIRECT_ROOM_MEMBERS_FIXED", "Members cannot be added to a direct message");
        }

        // For CHANNEL type, only creator can add members
        if (room.getType() == Room.RoomType.CHANNEL && !room.getCreatedBy().getId().equals(actor.getId())) {
            throw new RuntimeException("Only admin can add members to a channel");
        }

        return applyAddMembers(room, actor, memberIds);
    }

    /**
     * Adds members, posts the system message and notifies clients. Shared by the member path and the admin path;
     * runs in the caller's transaction after its permission checks. Ids that are already members are skipped.
     */
    RoomDTO applyAddMembers(Room room, User actor, Set<Long> memberIds) {
        Long roomId = room.getId();

        // Only ids that are not members yet count towards the limit
        List<Long> newIds = memberIds.stream()
                .filter(memberId -> !roomMembershipService.isMember(roomId, memberId))
                .toList();
        if (!newIds.isEmpty()) {
            requireMemberLimit(room.getParticipants().size() + newIds.size());
        }

        // Add members and collect their info for system message
        List<Long> addedIds = new java.util.ArrayList<>();
        List<String> addedNames = new java.util.ArrayList<>();
        Set<User> addedUsers = new HashSet<>();

        for (Long memberId : newIds) {
            User member = userService.findById(memberId);
            room.addParticipant(member);
            addedIds.add(member.getId());
            addedNames.add(member.getDisplayName());
            addedUsers.add(member);
        }

        if (!addedIds.isEmpty()) {
            roomRepository.save(room);

            // Invalidate contact cache for all participants (new members and existing)
            Set<Long> allParticipantIds = room.getParticipants().stream()
                    .map(User::getId)
                    .collect(Collectors.toSet());
            contactCacheService.invalidateUsersContacts(allParticipantIds);

            // Create system message
            String event = addedIds.size() == 1 ? EVENT_MEMBER_ADDED : EVENT_MEMBERS_ADDED;
            messageService.createSystemMessage(room, actor, event, addedIds, addedNames);

            // Broadcast room updated
            RoomDTO roomDTO = RoomDTO.fromEntity(room);
            broadcastToRoom(roomId, WebSocketMessage.MessageType.ROOM_UPDATED, roomDTO);

            // New members are not subscribed to the room topic yet; their personal queue adds the room to their list
            broadcastToParticipants(addedUsers, WebSocketMessage.MessageType.ROOM_CREATED, roomDTO);

            log.info("User {} added {} members to room {}", actor.getUsername(), addedIds.size(), room.getName());
        }

        return RoomDTO.fromEntity(room);
    }

    /**
     * Remove a member from a room.
     * For public channels: only admin/moderator (room creator) can remove members.
     * Users cannot remove themselves using this method - use leaveRoom instead.
     */
    @Transactional
    public RoomDTO removeMember(String keycloakId, Long roomId, Long memberId) {
        User actor = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Verify actor is in room
        if (!roomMembershipService.isMember(roomId, actor.getId())) {
            throw new RuntimeException("User not in room");
        }

        // Cannot remove yourself - use leaveRoom instead
        if (actor.getId().equals(memberId)) {
            throw new RuntimeException("Cannot remove yourself. Use leave room instead.");
        }

        // Only creator can remove members
        if (!room.getCreatedBy().getId().equals(actor.getId())) {
            throw new RuntimeException("Only admin can remove members");
        }

        // Check if member is in room
        if (!roomMembershipService.isMember(roomId, memberId)) {
            throw new RuntimeException("User is not a member of this room");
        }

        User member = userService.findById(memberId);

        return applyRemoveMember(room, actor, member);
    }

    /**
     * Removes a member, posts the system message and notifies room subscribers. Shared by the member path and the
     * admin path; runs in the caller's transaction after its permission checks.
     */
    RoomDTO applyRemoveMember(Room room, User actor, User member) {
        Long roomId = room.getId();

        // Store all participant IDs before removing (includes the removed member)
        Set<Long> participantIds = room.getParticipants().stream()
                .map(User::getId)
                .collect(Collectors.toSet());

        // Create system message before removing
        messageService.createSystemMessage(room, actor, EVENT_MEMBER_REMOVED,
                List.of(member.getId()), List.of(member.getDisplayName()));

        room.removeParticipant(member);
        roomRepository.save(room);

        // Invalidate contact cache for removed member and all remaining participants
        contactCacheService.invalidateUsersContacts(participantIds);

        // Broadcast user removed
        broadcastToRoom(roomId, WebSocketMessage.MessageType.USER_LEFT,
                new UserLeft(member.getId(), member.getUsername()));
        // End the removed member's room subscriptions (they reconnect and can no longer subscribe to this room)
        webSocketSessionRegistry.closeUserSessionsAfterCommit(member.getKeycloakId(), "removed from room");

        log.info("User {} removed {} from room {}", actor.getUsername(), member.getUsername(), room.getName());

        return RoomDTO.fromEntity(room);
    }

    record UserJoined(Long userId, String username) {}
    record UserLeft(Long userId, String username) {}

    /**
     * Get channel name suggestions based on query.
     * Returns similar channel names and whether an exact match exists.
     */
    @Transactional(readOnly = true)
    public ChannelNameSuggestionsResponse getChannelNameSuggestions(String query, int limit) {
        if (query == null || query.trim().isEmpty()) {
            return new ChannelNameSuggestionsResponse(List.of(), false);
        }

        String trimmedQuery = query.trim();
        org.springframework.data.domain.Pageable pageable = org.springframework.data.domain.PageRequest.of(0, limit);

        List<String> names = roomRepository.findChannelNameSuggestions(trimmedQuery, pageable);
        boolean exactMatch = roomRepository.existsChannelByName(trimmedQuery);

        return new ChannelNameSuggestionsResponse(names, exactMatch);
    }

    public record ChannelNameSuggestionsResponse(List<String> names, boolean exactMatch) {}

    /**
     * Create a public channel.
     */
    @Transactional
    public RoomDTO createPublicChannel(String keycloakId, String name, String description,
                                       MultipartFile avatar, Integer avatarPositionX,
                                       Integer avatarPositionY, Double avatarZoom) {
        User creator = userService.findByKeycloakId(keycloakId);

        // Validate name
        if (name == null || name.trim().isEmpty()) {
            throw new RuntimeException("Channel name is required");
        }
        String trimmedName = name.trim();
        if (trimmedName.length() < 2) {
            throw new RuntimeException("Channel name must be at least 2 characters");
        }
        if (trimmedName.length() > 50) {
            throw new RuntimeException("Channel name must be at most 50 characters");
        }

        // Validate description length
        if (description != null && description.length() > 200) {
            throw new RuntimeException("Description must be at most 200 characters");
        }

        // Check if channel name already exists
        if (roomRepository.existsChannelByName(trimmedName)) {
            throw new RuntimeException("A channel with this name already exists");
        }

        requireRoomCreationAllowed(creator);
        if (avatar != null && !avatar.isEmpty()) {
            requireRoomAvatarAllowed(avatar);
        }

        Room room = Room.builder()
                .name(trimmedName)
                .description(description != null ? description.trim() : null)
                .type(Room.RoomType.CHANNEL)
                .createdBy(creator)
                .isEncrypted(false)
                .isArchived(false)
                .isPublic(true)
                .avatarPositionX(avatarPositionX != null ? avatarPositionX : 50)
                .avatarPositionY(avatarPositionY != null ? avatarPositionY : 50)
                .avatarZoom(avatarZoom != null ? avatarZoom : 1.0)
                .participants(new HashSet<>())
                .build();

        room.addParticipant(creator);

        // Save room first to get ID for avatar storage
        Room saved = roomRepository.save(room);

        // Upload avatar if provided
        if (avatar != null && !avatar.isEmpty()) {
            try {
                String contentType = avatar.getContentType();

                String extension = avatar.getOriginalFilename() != null && avatar.getOriginalFilename().contains(".")
                        ? avatar.getOriginalFilename().substring(avatar.getOriginalFilename().lastIndexOf("."))
                        : ".jpg";
                String storageKey = "room-avatars/" + saved.getId() + "-" + java.util.UUID.randomUUID() + extension;

                PutObjectRequest putRequest = PutObjectRequest.builder()
                        .bucket(bucketName)
                        .key(storageKey)
                        .contentType(contentType)
                        .build();

                s3Client.putObject(putRequest, RequestBody.fromInputStream(avatar.getInputStream(), avatar.getSize()));

                saved.setAvatarUrl("/api/media/" + storageKey);
                saved = roomRepository.save(saved);
            } catch (Exception e) {
                log.error("Failed to upload channel avatar", e);
                // Continue without avatar - don't fail the channel creation
            }
        }

        // Invalidate contact cache for creator
        contactCacheService.invalidateUserContacts(creator.getId());

        log.info("Created PUBLIC CHANNEL: {} by user: {}", saved.getName(), creator.getUsername());

        return RoomDTO.fromEntity(saved);
    }
}
