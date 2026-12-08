package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Friend;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.FriendDTO;
import com.codelabr.chatserver.dto.UserDTO;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import org.springframework.messaging.simp.user.SimpUserRegistry;


import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class FriendService {

    private final FriendRepository friendRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final ContactCacheService contactCacheService;
    private final SimpUserRegistry simpUserRegistry;

    // Use setter injection with @Lazy to break potential circular dependency
    private SimpMessagingTemplate messagingTemplate;

    @Lazy
    @org.springframework.beans.factory.annotation.Autowired
    public void setMessagingTemplate(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional
    public FriendDTO sendFriendRequest(String keycloakId, Long targetUserId, String message) {
        User requester = userService.findByKeycloakId(keycloakId);
        User target = userService.findById(targetUserId);

        // Check if already blocked
        if (friendRepository.isBlocked(requester.getId(), targetUserId)) {
            throw new RuntimeException("Cannot send friend request to blocked user");
        }

        // Validate message length
        String requestMessage = message;
        if (requestMessage != null && requestMessage.length() > 250) {
            requestMessage = requestMessage.substring(0, 250);
        }

        // Check if relationship already exists (in either direction)
        var existingList = friendRepository.findAnyFriendshipBetweenUsers(requester.getId(), targetUserId);
        Friend friendship;

        if (!existingList.isEmpty()) {
            Friend existingFriend = existingList.get(0);
            if (existingFriend.getStatus() == Friend.FriendStatus.PENDING) {
                throw new RuntimeException("Friend request already sent");
            } else if (existingFriend.getStatus() == Friend.FriendStatus.ACCEPTED) {
                throw new RuntimeException("Already friends");
            }
            // If REJECTED, update the existing record to re-send
            existingFriend.setStatus(Friend.FriendStatus.PENDING);
            existingFriend.setUser(requester);
            existingFriend.setFriend(target);
            existingFriend.setRequestedBy(requester.getId());
            existingFriend.setRequestMessage(requestMessage);
            friendship = existingFriend;
        } else {
            // Create new friendship record
            friendship = Friend.builder()
                    .user(requester)
                    .friend(target)
                    .status(Friend.FriendStatus.PENDING)
                    .requestedBy(requester.getId())
                    .requestMessage(requestMessage)
                    .build();
        }

        Friend saved = friendRepository.save(friendship);
        log.info("Friend request sent from {} to {}", requester.getUsername(), target.getUsername());

        // Broadcast to both users
        FriendDTO dto = FriendDTO.fromEntity(saved);
        broadcastFriendEvent(WebSocketMessage.MessageType.FRIEND_REQUEST_SENT, dto, requester, target);

        return dto;
    }

    @Transactional
    public FriendDTO acceptFriendRequest(String keycloakId, Long friendshipId) {
        User user = userService.findByKeycloakId(keycloakId);
        Friend friendship = friendRepository.findById(friendshipId)
                .orElseThrow(() -> new RuntimeException("Friend request not found"));

        // Verify user is the recipient
        if (!friendship.getFriend().getId().equals(user.getId())) {
            throw new RuntimeException("Not authorized to accept this request");
        }

        if (friendship.getStatus() != Friend.FriendStatus.PENDING) {
            throw new RuntimeException("Friend request is not pending");
        }

        friendship.setStatus(Friend.FriendStatus.ACCEPTED);
        Friend saved = friendRepository.save(friendship);

        // Invalidate contact cache for both users since they're now friends
        contactCacheService.invalidateUserContacts(friendship.getUser().getId());
        contactCacheService.invalidateUserContacts(friendship.getFriend().getId());

        log.info("Friend request accepted: {} and {}", friendship.getUser().getUsername(), friendship.getFriend().getUsername());

        // Broadcast to both users
        FriendDTO dto = FriendDTO.fromEntity(saved);
        broadcastFriendEvent(WebSocketMessage.MessageType.FRIEND_REQUEST_ACCEPTED, dto, friendship.getUser(), friendship.getFriend());

        return dto;
    }

    @Transactional
    public void rejectFriendRequest(String keycloakId, Long friendshipId) {
        User user = userService.findByKeycloakId(keycloakId);
        Friend friendship = friendRepository.findById(friendshipId)
                .orElseThrow(() -> new RuntimeException("Friend request not found"));

        // Verify user is the recipient
        if (!friendship.getFriend().getId().equals(user.getId())) {
            throw new RuntimeException("Not authorized to reject this request");
        }

        friendship.setStatus(Friend.FriendStatus.REJECTED);
        Friend saved = friendRepository.save(friendship);

        log.info("Friend request rejected by {}", user.getUsername());

        // Broadcast to both users
        FriendDTO dto = FriendDTO.fromEntity(saved);
        broadcastFriendEvent(WebSocketMessage.MessageType.FRIEND_REQUEST_REJECTED, dto, friendship.getUser(), friendship.getFriend());
    }

    @Transactional
    public void blockUser(String keycloakId, Long targetUserId) {
        User blocker = userService.findByKeycloakId(keycloakId);
        User target = userService.findById(targetUserId);

        // Check if relationship exists (in either direction)
        var existingList = friendRepository.findAnyFriendshipBetweenUsers(blocker.getId(), targetUserId);

        Friend friendship;
        if (!existingList.isEmpty()) {
            // Update all existing friendships to blocked
            for (Friend f : existingList) {
                f.setStatus(Friend.FriendStatus.BLOCKED);
                f.setRequestedBy(blocker.getId()); // Track who blocked
                friendRepository.save(f);
            }
            log.info("User {} blocked by {}", target.getUsername(), blocker.getUsername());
            return;
        }

        // Create new blocked relationship if none exists
        friendship = Friend.builder()
                .user(blocker)
                .friend(target)
                .status(Friend.FriendStatus.BLOCKED)
                .requestedBy(blocker.getId())
                .build();

        friendRepository.save(friendship);
        log.info("User {} blocked by {}", target.getUsername(), blocker.getUsername());
    }

    @Transactional
    public void unblockUser(String keycloakId, Long targetUserId) {
        User blocker = userService.findByKeycloakId(keycloakId);

        List<Friend> blockedRelationships = friendRepository.findBlockedRelationship(blocker.getId(), targetUserId);
        if (blockedRelationships.isEmpty()) {
            throw new RuntimeException("No blocked relationship found");
        }

        // Find the blocked relationship where the current user is the blocker
        Friend friendship = blockedRelationships.stream()
                .filter(f -> blocker.getId().equals(f.getRequestedBy()))
                .findFirst()
                .orElseThrow(() -> new RuntimeException("Cannot unblock - you did not block this user"));

        // Delete the blocked relationship
        friendRepository.delete(friendship);
        log.info("User unblocked by {}", blocker.getUsername());
    }

    @Transactional(readOnly = true)
    public List<FriendDTO> getFriends(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        Long userId = user.getId();

        List<Friend> allFriendships = friendRepository.findByUserIdAndStatus(userId, Friend.FriendStatus.ACCEPTED);

        // Deduplicate: for each unique friend, prefer the record where current user is the owner
        // (so their nickname is preserved)
        Map<Long, Friend> uniqueFriends = new HashMap<>();
        for (Friend f : allFriendships) {
            // Determine the "other user" ID
            Long otherUserId = f.getUser().getId().equals(userId) ? f.getFriend().getId() : f.getUser().getId();

            Friend existing = uniqueFriends.get(otherUserId);
            if (existing == null) {
                // No record yet for this friend
                uniqueFriends.put(otherUserId, f);
            } else {
                // Prefer the record where current user is the owner (f.user.id == userId)
                // because that's where their nickname would be stored
                boolean currentIsOwner = f.getUser().getId().equals(userId);
                boolean existingIsOwner = existing.getUser().getId().equals(userId);

                if (currentIsOwner && !existingIsOwner) {
                    uniqueFriends.put(otherUserId, f);
                }
            }
        }

        return uniqueFriends.values().stream()
                .map(FriendDTO::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<FriendDTO> getPendingRequests(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);

        // Get requests where user is the recipient
        return friendRepository.findPendingRequestsForUser(user.getId()).stream()
                .map(FriendDTO::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<FriendDTO> getBlockedUsers(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);

        return friendRepository.findByUserIdAndStatus(user.getId(), Friend.FriendStatus.BLOCKED).stream()
                .map(FriendDTO::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public boolean isBlocked(Long userId, Long otherUserId) {
        return friendRepository.isBlocked(userId, otherUserId);
    }

    @Transactional(readOnly = true)
    public List<FriendDTO> getSentRequests(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);

        return friendRepository.findSentRequestsByUser(user.getId()).stream()
                .map(FriendDTO::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional
    public void withdrawFriendRequest(String keycloakId, Long friendshipId) {
        User user = userService.findByKeycloakId(keycloakId);
        Friend friendship = friendRepository.findById(friendshipId)
                .orElseThrow(() -> new RuntimeException("Friend request not found"));

        // Verify user is the requester
        if (!friendship.getRequestedBy().equals(user.getId())) {
            throw new RuntimeException("Not authorized to withdraw this request");
        }

        if (friendship.getStatus() != Friend.FriendStatus.PENDING) {
            throw new RuntimeException("Friend request is not pending");
        }

        // Store data before deletion for broadcast
        FriendDTO dto = FriendDTO.fromEntity(friendship);
        User requester = friendship.getUser();
        User target = friendship.getFriend();

        friendRepository.delete(friendship);
        log.info("Friend request withdrawn by {}", user.getUsername());

        // Broadcast to both users
        broadcastFriendEvent(WebSocketMessage.MessageType.FRIEND_REQUEST_WITHDRAWN, dto, requester, target);
    }

    @Transactional
    public void removeFriend(String keycloakId, Long friendshipId) {
        User user = userService.findByKeycloakId(keycloakId);
        Friend friendship = friendRepository.findById(friendshipId)
                .orElseThrow(() -> new RuntimeException("Friendship not found"));

        // Verify user is part of the friendship
        if (!friendship.getUser().getId().equals(user.getId()) &&
            !friendship.getFriend().getId().equals(user.getId())) {
            throw new RuntimeException("Not authorized to remove this friendship");
        }

        if (friendship.getStatus() != Friend.FriendStatus.ACCEPTED) {
            throw new RuntimeException("Not currently friends");
        }

        // Store data before deletion for broadcast
        FriendDTO dto = FriendDTO.fromEntity(friendship);
        User user1 = friendship.getUser();
        User user2 = friendship.getFriend();

        // Delete ALL friendship records between the two users (both directions).
        // A second Friend row can exist when a user has set a nickname for the
        // other — each user owns their own nickname record. Deleting only one
        // row leaves the other party still seeing the friendship.
        List<Friend> allRecords = friendRepository.findAnyFriendshipBetweenUsers(
                user1.getId(), user2.getId());
        friendRepository.deleteAll(allRecords);
        log.info("Removed {} friendship record(s) between {} and {}",
                allRecords.size(), user1.getUsername(), user2.getUsername());

        // Invalidate contact cache for both users since they're no longer friends
        contactCacheService.invalidateUserContacts(user1.getId());
        contactCacheService.invalidateUserContacts(user2.getId());

        log.info("Friendship removed by {}", user.getUsername());

        // Broadcast to both users
        broadcastFriendEvent(WebSocketMessage.MessageType.FRIEND_REMOVED, dto, user1, user2);
    }

    /**
     * Update the nickname for a friend (visible only to the current user)
     */
    @Transactional
    public FriendDTO updateNickname(String keycloakId, Long friendId, String nickname) {
        User user = userService.findByKeycloakId(keycloakId);

        // Find friendship record where user is the owner
        Friend friendship = friendRepository.findByOwnerAndFriend(user.getId(), friendId)
                .orElse(null);

        // If user doesn't own a friendship record, check if ANY accepted friendship exists between them
        if (friendship == null) {
            List<Friend> friendships = friendRepository.findAcceptedFriendship(user.getId(), friendId);
            if (friendships.isEmpty()) {
                throw new RuntimeException("Not friends with this user");
            }
            // Get the existing friendship (could be in either direction)
            Friend existingFriendship = friendships.get(0);

            // Create a new friendship record for the user to store their nickname
            User friendUser = userService.findById(friendId);
            friendship = Friend.builder()
                    .user(user)
                    .friend(friendUser)
                    .status(Friend.FriendStatus.ACCEPTED)
                    .requestedBy(existingFriendship.getRequestedBy())
                    .build();
        }

        if (friendship.getStatus() != Friend.FriendStatus.ACCEPTED) {
            throw new RuntimeException("Can only set nickname for accepted friends");
        }

        // Trim and validate nickname
        String trimmedNickname = nickname != null ? nickname.trim() : null;
        if (trimmedNickname != null && trimmedNickname.isEmpty()) {
            trimmedNickname = null; // Clear nickname if empty string
        }

        friendship.setNickname(trimmedNickname);
        Friend saved = friendRepository.save(friendship);

        log.info("Nickname updated for friend {} by user {}: {}", friendId, user.getUsername(), trimmedNickname);

        // Broadcast nickname update to all user's connected sessions
        broadcastNicknameUpdate(keycloakId, user.getId(), friendId, trimmedNickname);

        return FriendDTO.fromEntity(saved);
    }

    /**
     * Get friendship details between current user and another user
     */
    @Transactional(readOnly = true)
    public FriendDTO getFriendship(String keycloakId, Long otherUserId) {
        User user = userService.findByKeycloakId(keycloakId);

        // Check if user is the owner of the friendship
        var friendship = friendRepository.findByUserIdAndFriendId(user.getId(), otherUserId);
        if (friendship.isPresent()) {
            return FriendDTO.fromEntity(friendship.get());
        }

        // Check if user is the friend in the relationship
        var reverseFriendship = friendRepository.findByUserIdAndFriendId(otherUserId, user.getId());
        if (reverseFriendship.isPresent()) {
            return FriendDTO.fromEntity(reverseFriendship.get());
        }

        return null; // No relationship exists
    }

    /**
     * Check if two users are friends (accepted status)
     */
    @Transactional(readOnly = true)
    public boolean areFriends(Long userId1, Long userId2) {
        return friendRepository.areFriends(userId1, userId2);
    }

    /**
     * Get the nickname that user has set for a friend
     */
    @Transactional(readOnly = true)
    public String getNickname(String keycloakId, Long friendId) {
        User user = userService.findByKeycloakId(keycloakId);

        var friendship = friendRepository.findByOwnerAndFriend(user.getId(), friendId);
        if (friendship.isPresent() && friendship.get().getStatus() == Friend.FriendStatus.ACCEPTED) {
            return friendship.get().getNickname();
        }

        return null;
    }

    /**
     * Broadcast nickname update to all user's connected sessions via WebSocket
     */
    private void broadcastNicknameUpdate(String keycloakId, Long userId, Long friendId, String nickname) {
        Map<String, Object> data = new HashMap<>();
        data.put("friendId", friendId);
        data.put("nickname", nickname);

        WebSocketMessage message = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.NICKNAME_UPDATED)
                .timestamp(Instant.now())
                .data(data)
                .build();

        // Send to user's personal queue so all their devices receive it (STOMP for web)
        messagingTemplate.convertAndSendToUser(
                keycloakId,
                "/queue/notifications",
                message
        );


        log.debug("Broadcast nickname update to user {}: friendId={}, nickname={}", keycloakId, friendId, nickname);
    }

    /**
     * Broadcast friend event to both users via WebSocket
     */
    private void broadcastFriendEvent(WebSocketMessage.MessageType type, FriendDTO friendship, User user1, User user2) {
        WebSocketMessage message = WebSocketMessage.builder()
                .type(type)
                .timestamp(Instant.now())
                .data(friendship)
                .build();

        // Log all connected users for debugging
        var connectedUsers = simpUserRegistry.getUsers();
        log.info("Broadcasting {} - Currently connected users: {}", type,
                connectedUsers.stream()
                        .map(u -> u.getName() + " (" + u.getSessions().size() + " sessions)")
                        .collect(Collectors.joining(", ")));

        log.info("Broadcasting {} - user1: {} (keycloakId: {}), user2: {} (keycloakId: {})",
                type, user1.getUsername(), user1.getKeycloakId(), user2.getUsername(), user2.getKeycloakId());

        // Send to both users' personal queues (STOMP — web clients)
        sendToUser(type, message, user1);
        sendToUser(type, message, user2);

    }

    private void sendToUser(WebSocketMessage.MessageType type, WebSocketMessage message, User user) {
        if (user.getKeycloakId() == null) {
            log.warn("Cannot send {} to user {} - keycloakId is null", type, user.getUsername());
            return;
        }

        // Check if user is connected
        var simpUser = simpUserRegistry.getUser(user.getKeycloakId());
        if (simpUser == null) {
            log.warn("User {} (keycloakId: {}) is NOT connected to WebSocket - message will be dropped",
                    user.getUsername(), user.getKeycloakId());
        } else {
            log.info("User {} (keycloakId: {}) is connected with {} session(s)",
                    user.getUsername(), user.getKeycloakId(), simpUser.getSessions().size());
        }

        messagingTemplate.convertAndSendToUser(
                user.getKeycloakId(),
                "/queue/notifications",
                message
        );
        log.info("Sent {} to user: {} (keycloakId: {})", type, user.getUsername(), user.getKeycloakId());
    }

    /**
     * Search friends with pagination for group creation.
     * Returns paginated list of accepted friends with search support.
     * The 'friend' field in returned DTOs always contains the OTHER user (not the current user).
     */
    @Transactional(readOnly = true)
    public FriendSearchResponse searchFriends(String keycloakId, String query, int offset, int limit) {
        User currentUser = userService.findByKeycloakId(keycloakId);
        Long userId = currentUser.getId();

        // Get all distinct accepted friend IDs (handles bidirectional friendships)
        Set<Long> allFriendIds = friendRepository.findAcceptedFriendIds(userId);

        if (allFriendIds.isEmpty()) {
            return new FriendSearchResponse(List.of(), false, 0);
        }

        // Fetch all friend users
        List<User> allFriends = userRepository.findByIds(allFriendIds);

        // Batch-load nicknames the current user has set for all friends
        Map<Long, String> nicknameMap = new HashMap<>();
        friendRepository.findNicknamesForFriends(userId, allFriendIds)
                .forEach(f -> nicknameMap.put(f.getFriend().getId(), f.getNickname()));

        // Apply search filter if query provided (matches nickname, displayName, username, phone)
        List<User> filteredFriends;
        if (query != null && !query.isBlank()) {
            String lowerQuery = query.trim().toLowerCase();
            filteredFriends = allFriends.stream()
                    .filter(u -> {
                        String nick = nicknameMap.get(u.getId());
                        return (nick != null && nick.toLowerCase().contains(lowerQuery)) ||
                               u.getDisplayName().toLowerCase().contains(lowerQuery) ||
                               u.getUsername().toLowerCase().contains(lowerQuery) ||
                               (u.getPhone() != null && u.getPhone().contains(lowerQuery));
                    })
                    .collect(Collectors.toList());
        } else {
            filteredFriends = allFriends;
        }

        // Sort by nickname (if set), then display name
        filteredFriends.sort((a, b) -> {
            String nameA = nicknameMap.getOrDefault(a.getId(), a.getDisplayName());
            String nameB = nicknameMap.getOrDefault(b.getId(), b.getDisplayName());
            return nameA.compareToIgnoreCase(nameB);
        });

        long total = filteredFriends.size();

        // Apply pagination and convert to DTOs with nicknames
        List<FriendDTO> items = filteredFriends.stream()
                .skip(offset)
                .limit(limit)
                .map(friendUser -> FriendDTO.builder()
                        .id(friendUser.getId()) // Use friend's user ID as the DTO ID
                        .user(UserDTO.fromEntity(currentUser))
                        .friend(UserDTO.fromEntity(friendUser))
                        .status(Friend.FriendStatus.ACCEPTED)
                        .nickname(nicknameMap.get(friendUser.getId()))
                        .build())
                .collect(Collectors.toList());

        boolean hasMore = (offset + items.size()) < total;

        return new FriendSearchResponse(items, hasMore, total);
    }

    /**
     * Response record for paginated friend search
     */
    public record FriendSearchResponse(List<FriendDTO> items, boolean hasMore, long total) {}
}
