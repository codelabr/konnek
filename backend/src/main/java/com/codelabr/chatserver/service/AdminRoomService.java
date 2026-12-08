package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.AdminRoomDTO;
import com.codelabr.chatserver.dto.AdminRoomDetailDTO;
import com.codelabr.chatserver.dto.AdminRoomUpdateRequest;
import com.codelabr.chatserver.dto.AdminRoomUserDTO;
import com.codelabr.chatserver.dto.PageResponseDTO;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.exception.BusinessRuleException;
import com.codelabr.chatserver.exception.ResourceNotFoundException;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Room management for the admin portal (ADMIN and MODERATOR; deletion ADMIN only). Works on any room, not only the
 * caller's own, and reuses RoomService's member/delete/rename logic so chat clients get the same events.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AdminRoomService {

    static final int MAX_PAGE_SIZE = 100;
    static final int MAX_NAME_LENGTH = 255;
    static final int MAX_DESCRIPTION_LENGTH = 255;
    private static final String TARGET_TYPE = "ROOM";
    private static final String DIRECT_SEPARATOR = " ↔ ";

    private final RoomRepository roomRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final RoomService roomService;
    private final SettingsService settingsService;
    private final AuditService auditService;
    private final RoomArchiveNotifier roomArchiveNotifier;

    @Transactional(readOnly = true)
    public PageResponseDTO<AdminRoomDTO> search(String search, Room.RoomType type, Boolean archived,
                                                int page, int size) {
        String pattern = search == null || search.isBlank()
                ? null
                : "%" + QueryUtils.escapeLike(search.trim().toLowerCase()) + "%";
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        Page<Room> rooms = roomRepository.searchForAdmin(pattern, type != null ? type.name() : null, archived,
                pageRequest);

        List<Long> ids = rooms.getContent().stream().map(Room::getId).toList();
        Map<Long, Object[]> stats = ids.isEmpty() ? Map.of() : statsById(ids);
        Map<Long, List<String>> directNames = ids.isEmpty() ? Map.of() : directParticipantNames(ids);
        return PageResponseDTO.of(rooms, room -> toDTO(room, stats.get(room.getId()), directNames.get(room.getId())));
    }

    @Transactional(readOnly = true)
    public AdminRoomDetailDTO getRoom(Long roomId) {
        return detail(findRoom(roomId));
    }

    @Transactional
    public AdminRoomDetailDTO updateRoom(String actorKeycloakId, Long roomId, AdminRoomUpdateRequest request) {
        Room room = findRoom(roomId);
        if (room.getType() == Room.RoomType.DIRECT) {
            throw new BadRequestException("DIRECT_ROOM_FIXED", "Direct messages cannot be renamed");
        }

        String name = request.name() != null ? request.name().trim() : null;
        if (name != null && name.isEmpty()) {
            throw new BadRequestException("ROOM_NAME_REQUIRED", "Room name must not be empty");
        }
        if (name != null && name.length() > MAX_NAME_LENGTH) {
            throw new BadRequestException("ROOM_NAME_TOO_LONG", "Room name is too long");
        }
        String description = request.description() != null ? request.description().trim() : null;
        if (description != null && description.length() > MAX_DESCRIPTION_LENGTH) {
            throw new BadRequestException("ROOM_DESCRIPTION_TOO_LONG", "Room description is too long");
        }

        String newName = name != null && !name.equals(room.getName()) ? name : null;
        String currentDescription = room.getDescription() != null ? room.getDescription() : "";
        String newDescription = description != null && !description.equals(currentDescription) ? description : null;
        if (newName == null && newDescription == null) {
            return detail(room);
        }

        String oldName = room.getName();
        roomService.applyDetails(room, userService.findByKeycloakId(actorKeycloakId), newName, newDescription);

        Map<String, Object> details = new LinkedHashMap<>();
        List<String> fields = new ArrayList<>();
        if (newName != null) {
            fields.add("name");
            details.put("oldName", oldName);
            details.put("newName", newName);
        }
        if (newDescription != null) {
            fields.add("description");
        }
        details.put("fields", fields);
        auditService.record(AuditService.ROOM_UPDATED, TARGET_TYPE, roomId, details);
        return detail(room);
    }

    @Transactional
    public AdminRoomDetailDTO addMembers(String actorKeycloakId, Long roomId, Set<Long> userIds) {
        Room room = findRoom(roomId);
        requireMembersEditable(room);
        if (userIds == null || userIds.isEmpty()) {
            throw new BadRequestException("USER_IDS_REQUIRED", "Select at least one user to add");
        }

        Map<Long, User> users = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        for (Long userId : userIds) {
            User user = users.get(userId);
            if (user == null) {
                throw new ResourceNotFoundException("User", userId);
            }
            if (!Boolean.TRUE.equals(user.getEnabled())) {
                throw new BadRequestException("USER_DISABLED", "User " + user.getUsername() + " is disabled");
            }
        }

        Set<Long> currentIds = room.getParticipants().stream().map(User::getId).collect(Collectors.toSet());
        List<Long> newIds = userIds.stream().filter(id -> !currentIds.contains(id)).sorted().toList();
        if (newIds.isEmpty()) {
            return detail(room);
        }
        int maxMembers = settingsService.getServerSettings().getMaxRoomMembers();
        if (currentIds.size() + newIds.size() > maxMembers) {
            throw new BusinessRuleException("ROOM_MEMBER_LIMIT",
                    "The room would exceed the maximum of " + maxMembers + " members");
        }

        roomService.applyAddMembers(room, userService.findByKeycloakId(actorKeycloakId), Set.copyOf(newIds));
        auditService.record(AuditService.ROOM_MEMBERS_ADDED, TARGET_TYPE, roomId, Map.of("userIds", newIds));
        return detail(room);
    }

    @Transactional
    public AdminRoomDetailDTO removeMember(String actorKeycloakId, Long roomId, Long userId) {
        Room room = findRoom(roomId);
        requireMembersEditable(room);
        User member = room.getParticipants().stream()
                .filter(p -> p.getId().equals(userId))
                .findFirst()
                .orElseThrow(() -> new BadRequestException("NOT_A_MEMBER", "User is not a member of this room"));

        roomService.applyRemoveMember(room, userService.findByKeycloakId(actorKeycloakId), member);
        auditService.record(AuditService.ROOM_MEMBER_REMOVED, TARGET_TYPE, roomId,
                Map.of("userId", userId, "username", member.getUsername()));
        return detail(room);
    }

    @Transactional
    public AdminRoomDetailDTO setArchived(Long roomId, boolean archived) {
        Room room = findRoom(roomId);
        if (Boolean.TRUE.equals(room.getIsArchived()) == archived) {
            return detail(room);
        }
        room.setIsArchived(archived);
        Room saved = roomRepository.save(room);
        roomArchiveNotifier.notifyArchiveChange(saved);
        auditService.record(archived ? AuditService.ROOM_ARCHIVED : AuditService.ROOM_UNARCHIVED, TARGET_TYPE,
                roomId, Map.of("name", saved.getName(), "type", saved.getType().name()));
        log.info("[AdminRoom] Room {} {}", roomId, archived ? "archived" : "unarchived");
        return detail(saved);
    }

    /**
     * Deletes a room for everyone (any type). Only ADMIN; the controller enforces the role as well.
     */
    @Transactional
    public void deleteRoom(String actorKeycloakId, Long roomId) {
        User actor = userService.findByKeycloakId(actorKeycloakId);
        if (!actor.getRoles().contains(User.UserRole.KONNEK_ADMIN)) {
            throw new AccessDeniedException("ADMIN_ONLY", "Only administrators can delete rooms");
        }
        Room room = findRoom(roomId);
        roomService.hideRoomForAllParticipants(room);
        auditService.record(AuditService.ROOM_DELETED, TARGET_TYPE, roomId,
                Map.of("name", room.getName(), "type", room.getType().name(),
                        "memberCount", room.getParticipants().size()));
        log.info("[AdminRoom] Room {} deleted for everyone by {}", roomId, actor.getUsername());
    }

    private Room findRoom(Long roomId) {
        return roomRepository.findById(roomId).orElseThrow(() -> new ResourceNotFoundException("Room", roomId));
    }

    private static void requireMembersEditable(Room room) {
        if (room.getType() == Room.RoomType.DIRECT) {
            throw new BadRequestException("DIRECT_ROOM_MEMBERS_FIXED", "Members of a direct message cannot change");
        }
    }

    private AdminRoomDetailDTO detail(Room room) {
        Long creatorId = room.getCreatedBy().getId();
        List<User> participants = room.getParticipants().stream()
                .sorted(Comparator.comparing(AdminRoomService::nameOf, String.CASE_INSENSITIVE_ORDER))
                .toList();
        List<String> directNames = room.getType() == Room.RoomType.DIRECT
                ? participants.stream().map(AdminRoomService::nameOf).toList()
                : null;
        Object[] stats = statsById(List.of(room.getId())).get(room.getId());
        List<AdminRoomUserDTO> participantDTOs = participants.stream()
                .map(u -> new AdminRoomUserDTO(u.getId(), u.getUsername(), nameOf(u), u.getAvatarUrl(),
                        u.getStatus() != null ? u.getStatus().name() : null, u.getId().equals(creatorId)))
                .toList();
        return new AdminRoomDetailDTO(toDTO(room, stats, directNames), participantDTOs);
    }

    private Map<Long, Object[]> statsById(Collection<Long> ids) {
        Map<Long, Object[]> result = new HashMap<>();
        for (Object[] row : roomRepository.findAdminRoomStats(ids)) {
            result.put(((Number) row[0]).longValue(), row);
        }
        return result;
    }

    private Map<Long, List<String>> directParticipantNames(Collection<Long> ids) {
        Map<Long, List<String>> result = new HashMap<>();
        for (Object[] row : roomRepository.findDirectRoomParticipants(ids)) {
            String displayName = (String) row[3];
            String name = displayName != null && !displayName.isBlank() ? displayName : (String) row[2];
            result.computeIfAbsent(((Number) row[0]).longValue(), k -> new ArrayList<>()).add(name);
        }
        result.values().forEach(names -> names.sort(String.CASE_INSENSITIVE_ORDER));
        return result;
    }

    /** Maps a room plus a {@link RoomRepository#findAdminRoomStats} row (null when the room has none). */
    static AdminRoomDTO toDTO(Room room, Object[] stats, List<String> directNames) {
        AdminRoomUserDTO creator = stats != null
                ? new AdminRoomUserDTO(((Number) stats[4]).longValue(), (String) stats[5],
                        stats[6] != null ? (String) stats[6] : (String) stats[5], null, null, true)
                : null;
        return new AdminRoomDTO(
                room.getId(),
                room.getType().name(),
                room.getName(),
                displayName(room, directNames),
                room.getDescription(),
                room.getAvatarUrl(),
                stats != null ? ((Number) stats[1]).longValue() : 0,
                stats != null ? ((Number) stats[2]).longValue() : 0,
                stats != null ? (Instant) stats[3] : null,
                room.getCreatedAt(),
                creator,
                Boolean.TRUE.equals(room.getIsArchived()),
                Boolean.TRUE.equals(room.getIsPublic()));
    }

    static String displayName(Room room, List<String> directNames) {
        if (room.getType() == Room.RoomType.DIRECT && directNames != null && !directNames.isEmpty()) {
            return String.join(DIRECT_SEPARATOR, directNames);
        }
        return room.getName();
    }

    private static String nameOf(User user) {
        return user.getDisplayName() != null && !user.getDisplayName().isBlank()
                ? user.getDisplayName()
                : user.getUsername();
    }
}
