package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Friend;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.StrangerSearchResponse;
import com.codelabr.chatserver.dto.StrangerSearchResponse.StrangerUserDTO;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Service for searching strangers (non-friends) to send friend requests.
 * Returns users who are not already friends, along with their pending request status.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class StrangerSearchService {

    private final UserRepository userRepository;
    private final FriendRepository friendRepository;
    private final UserService userService;

    /**
     * Search for strangers (non-friends) to potentially send friend requests.
     * Excludes current user and accepted friends.
     * Includes pending sent request status for each stranger.
     *
     * @param keycloakId Current user's keycloak ID
     * @param query      Optional search query (null or empty returns all strangers)
     * @param offset     Pagination offset
     * @param limit      Page size
     * @return StrangerSearchResponse with users and their request status
     */
    @Transactional(readOnly = true)
    public StrangerSearchResponse searchStrangers(
            String keycloakId,
            String query,
            int offset,
            int limit) {

        User currentUser = userService.findByKeycloakId(keycloakId);
        Long userId = currentUser.getId();

        // Get all accepted friend IDs to exclude
        Set<Long> friendIds = friendRepository.findAcceptedFriendIds(userId);

        // Build exclusion set: friends + current user
        Set<Long> excludeIds = new HashSet<>(friendIds);
        excludeIds.add(userId);

        // Ensure excludeIds is not empty (JPA doesn't handle empty IN clauses well)
        if (excludeIds.isEmpty()) {
            excludeIds.add(-1L);
        }

        // Fetch strangers with pagination
        Pageable pageable = PageRequest.of(offset / Math.max(limit, 1), Math.max(limit, 1));
        List<User> strangers;
        long total;

        if (query == null || query.isBlank()) {
            strangers = userRepository.findAllExcluding(excludeIds, pageable);
            total = userRepository.countAllExcluding(excludeIds);
        } else {
            String escapedQuery = com.codelabr.chatserver.util.QueryUtils.escapeLike(query.trim());
            strangers = userRepository.searchUsersExcluding(escapedQuery, excludeIds, pageable);
            total = userRepository.countSearchUsersExcluding(escapedQuery, excludeIds);
        }

        if (strangers.isEmpty()) {
            return StrangerSearchResponse.builder()
                    .items(List.of())
                    .hasMore(false)
                    .total(total)
                    .build();
        }

        // Get IDs of strangers in current page
        Set<Long> strangerIds = strangers.stream()
                .map(User::getId)
                .collect(Collectors.toSet());

        // Find pending sent requests to these specific users
        List<Friend> pendingSentRequests = friendRepository.findPendingSentRequestsToUsers(userId, strangerIds);

        // Find pending received requests from these specific users
        List<Friend> pendingReceivedRequests = friendRepository.findPendingReceivedRequestsFromUsers(userId, strangerIds);

        // Build map of target user ID -> Friend record for sent requests
        Map<Long, Friend> pendingSentMap = pendingSentRequests.stream()
                .collect(Collectors.toMap(
                        f -> f.getFriend().getId(),
                        f -> f,
                        (f1, f2) -> f1 // In case of duplicates, keep first
                ));

        // Build map of sender user ID -> Friend record for received requests
        Map<Long, Friend> pendingReceivedMap = pendingReceivedRequests.stream()
                .collect(Collectors.toMap(
                        f -> f.getUser().getId(),
                        f -> f,
                        (f1, f2) -> f1 // In case of duplicates, keep first
                ));

        // Convert to DTOs with request status
        List<StrangerUserDTO> items = strangers.stream()
                .map(user -> {
                    Friend sentRequest = pendingSentMap.get(user.getId());
                    Friend receivedRequest = pendingReceivedMap.get(user.getId());

                    StrangerUserDTO.RequestStatus status;
                    Long requestId = null;

                    if (sentRequest != null) {
                        status = StrangerUserDTO.RequestStatus.PENDING_SENT;
                        requestId = sentRequest.getId();
                    } else if (receivedRequest != null) {
                        status = StrangerUserDTO.RequestStatus.PENDING_RECEIVED;
                        requestId = receivedRequest.getId();
                    } else {
                        status = StrangerUserDTO.RequestStatus.NONE;
                    }

                    return StrangerUserDTO.builder()
                            .id(user.getId())
                            .username(user.getUsername())
                            .displayName(user.getDisplayName())
                            .avatarUrl(user.getAvatarUrl())
                            .avatarPositionX(user.getAvatarPositionX())
                            .avatarPositionY(user.getAvatarPositionY())
                            .avatarZoom(user.getAvatarZoom())
                            .requestStatus(status)
                            .pendingRequestId(requestId)
                            .build();
                })
                .collect(Collectors.toList());

        boolean hasMore = (offset + items.size()) < total;

        return StrangerSearchResponse.builder()
                .items(items)
                .hasMore(hasMore)
                .total(total)
                .build();
    }
}
