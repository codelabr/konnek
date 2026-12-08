package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.ChatUserSearchResponse;
import com.codelabr.chatserver.dto.UserDTO;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.codelabr.chatserver.domain.Friend;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Service for unified user search for starting new chats.
 * Returns friends and non-friends (others) in separate groups.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ChatUserSearchService {

    private final UserRepository userRepository;
    private final FriendRepository friendRepository;
    private final UserService userService;
    private final UserSettingsRepository userSettingsRepository;
    private final UserVisibilityService userVisibilityService;

    /**
     * Search users for chat, returning friends and others separately.
     *
     * @param keycloakId     Current user's keycloak ID
     * @param query          Optional search query (null or empty for default load)
     * @param friendsOffset  Pagination offset for friends
     * @param friendsLimit   Page size for friends
     * @param othersOffset   Pagination offset for others
     * @param othersLimit    Page size for others
     * @return ChatUserSearchResponse with friends and others groups
     */
    @Transactional(readOnly = true)
    public ChatUserSearchResponse searchForChat(
            String keycloakId,
            String query,
            int friendsOffset,
            int friendsLimit,
            int othersOffset,
            int othersLimit) {

        User currentUser = userService.findByKeycloakId(keycloakId);
        Long userId = currentUser.getId();

        // Get friends
        ChatUserSearchResponse.UserGroup friendsGroup = searchFriends(userId, query, friendsOffset, friendsLimit);

        // Get friend IDs to exclude from "others" search
        Set<Long> friendIds = friendRepository.findAcceptedFriendIds(userId);

        // Also exclude current user
        Set<Long> excludeIds = new HashSet<>(friendIds);
        excludeIds.add(userId);

        // Get others (non-friends)
        ChatUserSearchResponse.UserGroup othersGroup = searchOthers(userId, query, excludeIds, othersOffset, othersLimit);

        return ChatUserSearchResponse.builder()
                .friends(friendsGroup)
                .others(othersGroup)
                .build();
    }

    /**
     * Search friends with pagination.
     * Note: We fetch all accepted friend IDs first, then apply pagination in memory.
     * This is more reliable than SQL pagination when friendships may be bidirectional.
     * Respects users' privacy settings for online status.
     */
    private ChatUserSearchResponse.UserGroup searchFriends(Long userId, String query, int offset, int limit) {
        // If limit is 0, return empty result (used when only loading others)
        if (limit <= 0) {
            return ChatUserSearchResponse.UserGroup.builder()
                    .items(List.of())
                    .hasMore(false)
                    .total(0)
                    .build();
        }

        // Get all accepted friend IDs (already distinct)
        Set<Long> allFriendIds = friendRepository.findAcceptedFriendIds(userId);

        if (allFriendIds.isEmpty()) {
            return ChatUserSearchResponse.UserGroup.builder()
                    .items(List.of())
                    .hasMore(false)
                    .total(0)
                    .build();
        }

        // Get users who have hidden their online status
        Set<Long> hiddenStatusUserIds = userSettingsRepository.findUserIdsWithHiddenOnlineStatus(allFriendIds);

        // Fetch all friend users
        List<User> allFriends = userRepository.findByIds(allFriendIds);

        // Batch-load nicknames
        List<Friend> friendsWithNicknames = friendRepository.findNicknamesForFriends(userId, allFriendIds);
        Map<Long, String> nicknameMap = friendsWithNicknames.stream()
                .collect(Collectors.toMap(f -> f.getFriend().getId(), Friend::getNickname));

        // Apply search filter if query provided (also match nicknames)
        List<User> filteredFriends;
        if (query != null && !query.isBlank()) {
            String lowerQuery = query.trim().toLowerCase();
            filteredFriends = allFriends.stream()
                    .filter(u -> {
                        String nickname = nicknameMap.get(u.getId());
                        return u.getDisplayName().toLowerCase().contains(lowerQuery) ||
                                u.getUsername().toLowerCase().contains(lowerQuery) ||
                                (u.getPhone() != null && u.getPhone().contains(lowerQuery)) ||
                                (nickname != null && nickname.toLowerCase().contains(lowerQuery));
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

        // Apply pagination, set nicknames, and respect privacy settings
        List<UserDTO> items = filteredFriends.stream()
                .skip(offset)
                .limit(limit)
                .map(u -> {
                    UserDTO dto = UserDTO.fromEntity(u, !hiddenStatusUserIds.contains(u.getId()));
                    String nickname = nicknameMap.get(u.getId());
                    if (nickname != null) {
                        dto.setNickname(nickname);
                    }
                    return dto;
                })
                .collect(Collectors.toList());

        boolean hasMore = (offset + items.size()) < total;

        return ChatUserSearchResponse.UserGroup.builder()
                .items(items)
                .hasMore(hasMore)
                .total(total)
                .build();
    }

    /**
     * Search non-friends (others) with pagination.
     * Respects users' privacy settings for online status.
     */
    private ChatUserSearchResponse.UserGroup searchOthers(Long userId, String query, Set<Long> excludeIds, int offset, int limit) {
        // If limit is 0, return empty result (used when only loading friends)
        if (limit <= 0) {
            return ChatUserSearchResponse.UserGroup.builder()
                    .items(List.of())
                    .hasMore(false)
                    .total(0)
                    .build();
        }

        // Ensure excludeIds is not empty (JPA doesn't handle empty IN clauses well)
        if (excludeIds.isEmpty()) {
            excludeIds.add(-1L); // Add dummy ID that won't match anything
        }

        Pageable pageable = PageRequest.of(offset / limit, limit);

        List<User> others;
        long total;

        if (query == null || query.isBlank()) {
            // Default load - no search
            others = userRepository.findAllExcluding(excludeIds, pageable);
            total = userRepository.countAllExcluding(excludeIds);
        } else {
            // Search others
            String escapedQuery = com.codelabr.chatserver.util.QueryUtils.escapeLike(query.trim());
            others = userRepository.searchUsersExcluding(escapedQuery, excludeIds, pageable);
            total = userRepository.countSearchUsersExcluding(escapedQuery, excludeIds);
        }

        // Get users who have hidden their online status
        Set<Long> otherIds = others.stream().map(User::getId).collect(Collectors.toSet());
        Set<Long> hiddenStatusUserIds = otherIds.isEmpty()
                ? Set.of()
                : userSettingsRepository.findUserIdsWithHiddenOnlineStatus(otherIds);

        // Respect privacy settings when mapping to DTOs
        // Non-friends only see contact details if they share a room with the viewer
        List<UserDTO> items = userVisibilityService.forViewer(others.stream()
                .map(u -> UserDTO.fromEntity(u, !hiddenStatusUserIds.contains(u.getId())))
                .collect(Collectors.toList()), userId);

        boolean hasMore = (offset + items.size()) < total;

        return ChatUserSearchResponse.UserGroup.builder()
                .items(items)
                .hasMore(hasMore)
                .total(total)
                .build();
    }
}
