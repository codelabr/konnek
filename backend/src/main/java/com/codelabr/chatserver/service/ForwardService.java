package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Friend;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.ForwardTargetDTO;
import com.codelabr.chatserver.dto.ForwardTargetResponse;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ForwardService {

    private final RoomRepository roomRepository;
    private final FriendRepository friendRepository;
    private final MessageRepository messageRepository;
    private final UserService userService;

    @Transactional
    public ForwardTargetResponse getForwardTargets(String keycloakId, String query, String filter, int limit, int offset) {
        User currentUser = userService.findByKeycloakId(keycloakId);
        Long userId = currentUser.getId();

        // 1. Get all user's active rooms
        List<Room> rooms = roomRepository.findActiveRoomsByUserId(userId);

        // 2. Get all accepted friends
        List<Friend> friends = friendRepository.findByUserIdAndStatus(userId, Friend.FriendStatus.ACCEPTED);

        // 3. Build set of user IDs who have DIRECT rooms with current user
        Set<Long> usersWithDirectRooms = rooms.stream()
                .filter(r -> r.getType() == Room.RoomType.DIRECT)
                .flatMap(r -> r.getParticipants().stream())
                .map(User::getId)
                .filter(id -> !id.equals(userId))
                .collect(Collectors.toSet());

        // 4. Build combined list
        List<ForwardTargetDTO> allTargets = new ArrayList<>();

        // Add GROUP and CHANNEL rooms (not DIRECT - those become contacts)
        for (Room room : rooms) {
            if (room.getType() != Room.RoomType.DIRECT) {
                Instant lastActivity = getLastActivityForRoom(room.getId(), userId);
                ForwardTargetDTO dto = ForwardTargetDTO.builder()
                        .id(room.getId())
                        .type("ROOM")
                        .name(room.getName())
                        .avatarUrl(room.getAvatarUrl())
                        .roomType(room.getType())
                        .participantCount(room.getParticipants().size())
                        .lastActivity(lastActivity)
                        .build();
                allTargets.add(dto);
            }
        }

        // Deduplicate friends: bidirectional query can return 2 records per friendship pair.
        // Prefer the record where current user is the owner (f.user.id == userId) for nickname access.
        Map<Long, Friend> uniqueFriends = new LinkedHashMap<>();
        for (Friend f : friends) {
            Long otherUserId = f.getUser().getId().equals(userId) ? f.getFriend().getId() : f.getUser().getId();
            // Skip if the "other user" is somehow the current user (self-friendship edge case)
            if (otherUserId.equals(userId)) continue;
            Friend existing = uniqueFriends.get(otherUserId);
            if (existing == null || f.getUser().getId().equals(userId)) {
                uniqueFriends.put(otherUserId, f);
            }
        }

        // Add friends as contacts (including those with DIRECT rooms)
        for (Friend friend : uniqueFriends.values()) {
            // Resolve the other user correctly (current user may be on either side)
            User contact = friend.getUser().getId().equals(userId) ? friend.getFriend() : friend.getUser();

            // Get last activity - if they have a DIRECT room, use that room's activity
            Instant lastActivity = null;
            Long existingRoomId = null;

            if (usersWithDirectRooms.contains(contact.getId())) {
                // Find the DIRECT room with this contact
                Optional<Room> directRoom = rooms.stream()
                        .filter(r -> r.getType() == Room.RoomType.DIRECT)
                        .filter(r -> r.getParticipants().stream()
                                .anyMatch(p -> p.getId().equals(contact.getId())))
                        .findFirst();

                if (directRoom.isPresent()) {
                    existingRoomId = directRoom.get().getId();
                    lastActivity = getLastActivityForRoom(existingRoomId, userId);
                }
            }

            // If no room activity, use friend creation time
            if (lastActivity == null) {
                lastActivity = friend.getCreatedAt();
            }

            ForwardTargetDTO dto = ForwardTargetDTO.builder()
                    .id(existingRoomId) // Room ID if exists, null otherwise
                    .type("CONTACT")
                    .name(contact.getDisplayName() != null ? contact.getDisplayName() : contact.getUsername())
                    .avatarUrl(contact.getAvatarUrl())
                    .roomType(null)
                    .participantCount(null)
                    .lastActivity(lastActivity)
                    .contactUserId(contact.getId())
                    .build();
            allTargets.add(dto);
        }

        // 5. Apply search filter if query is provided
        if (query != null && !query.trim().isEmpty()) {
            String lowerQuery = query.toLowerCase().trim();
            allTargets = allTargets.stream()
                    .filter(t -> t.getName() != null && t.getName().toLowerCase().contains(lowerQuery))
                    .collect(Collectors.toList());
        }

        // 5b. Apply type filter if provided
        if (filter != null && !filter.trim().isEmpty()) {
            switch (filter.toUpperCase()) {
                case "CHANNEL":
                    allTargets = allTargets.stream()
                            .filter(t -> "ROOM".equals(t.getType()) && t.getRoomType() == Room.RoomType.CHANNEL)
                            .collect(Collectors.toList());
                    break;
                case "GROUP":
                    allTargets = allTargets.stream()
                            .filter(t -> "ROOM".equals(t.getType()) && t.getRoomType() == Room.RoomType.GROUP)
                            .collect(Collectors.toList());
                    break;
                case "DIRECT":
                    allTargets = allTargets.stream()
                            .filter(t -> "CONTACT".equals(t.getType()) && t.getId() != null)
                            .collect(Collectors.toList());
                    break;
                case "CONTACT":
                    allTargets = allTargets.stream()
                            .filter(t -> "CONTACT".equals(t.getType()) && t.getId() == null)
                            .collect(Collectors.toList());
                    break;
                default:
                    break; // Unknown filter = no filtering (show all)
            }
        }

        // 6. Sort by lastActivity DESC (recent first), then by name ASC
        allTargets.sort((a, b) -> {
            // Compare by lastActivity (nulls last)
            if (a.getLastActivity() == null && b.getLastActivity() == null) {
                return compareNames(a.getName(), b.getName());
            }
            if (a.getLastActivity() == null) return 1;
            if (b.getLastActivity() == null) return -1;

            int activityCompare = b.getLastActivity().compareTo(a.getLastActivity()); // DESC
            if (activityCompare != 0) return activityCompare;

            return compareNames(a.getName(), b.getName());
        });

        // 7. Apply pagination
        int totalCount = allTargets.size();
        int fromIndex = Math.min(offset, totalCount);
        int toIndex = Math.min(offset + limit, totalCount);

        List<ForwardTargetDTO> pagedItems = allTargets.subList(fromIndex, toIndex);
        boolean hasMore = toIndex < totalCount;

        return ForwardTargetResponse.builder()
                .items(pagedItems)
                .hasMore(hasMore)
                .totalCount(totalCount)
                .build();
    }

    private Instant getLastActivityForRoom(Long roomId, Long userId) {
        var latestMessages = messageRepository.findLatestByRoomId(roomId, userId, null, PageRequest.of(0, 1));
        if (!latestMessages.isEmpty()) {
            return latestMessages.get(0).getTimestamp();
        }
        return null;
    }

    private int compareNames(String a, String b) {
        if (a == null && b == null) return 0;
        if (a == null) return 1;
        if (b == null) return -1;
        return a.compareToIgnoreCase(b);
    }
}
