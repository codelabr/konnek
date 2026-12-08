package com.codelabr.chatserver.service;

import java.time.Duration;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.RoomRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Service for caching user contacts (friends + room members) in Redis.
 * Used for scoped presence broadcasting - only notify users who can see each other.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ContactCacheService {

    private final RedisTemplate<String, String> redisTemplate;
    private final FriendRepository friendRepository;
    private final RoomRepository roomRepository;

    private static final String CONTACTS_PREFIX = "user:contacts:";
    private static final Duration CACHE_TTL = Duration.ofHours(24);

    /**
     * Get all contacts (friends + room members) for a user.
     * Returns from cache if available, otherwise rebuilds the cache.
     */
    public Set<Long> getUserContacts(Long userId) {
        String key = CONTACTS_PREFIX + userId;

        Set<String> cached = redisTemplate.opsForSet().members(key);
        if (cached != null && !cached.isEmpty()) {
            log.info("[ContactCache] Cache hit for user {}: {} contacts", userId, cached.size());
            return cached.stream()
                    .map(Long::parseLong)
                    .collect(Collectors.toSet());
        }

        log.info("[ContactCache] Cache miss for user {}, rebuilding...", userId);
        // Cache miss - rebuild
        return rebuildUserContacts(userId);
    }

    /**
     * Rebuild the contact cache for a user from the database.
     * Combines friends and room members, deduplicated.
     */
    public Set<Long> rebuildUserContacts(Long userId) {
        String key = CONTACTS_PREFIX + userId;

        try {
            // Get friends
            Set<Long> friendIds = friendRepository.findAcceptedFriendIds(userId);
            log.info("[ContactCache] User {} has {} friends", userId, friendIds != null ? friendIds.size() : 0);

            // Get room members
            Set<Long> roomMemberIds = roomRepository.findRoomMemberIds(userId);
            log.info("[ContactCache] User {} has {} room members", userId, roomMemberIds != null ? roomMemberIds.size() : 0);

            // Combine and deduplicate
            Set<Long> allContacts = new HashSet<>();
            if (friendIds != null) {
                allContacts.addAll(friendIds);
            }
            if (roomMemberIds != null) {
                allContacts.addAll(roomMemberIds);
            }

            // Clear existing cache and store new contacts
            redisTemplate.delete(key);

            if (!allContacts.isEmpty()) {
                String[] contactStrings = allContacts.stream()
                        .map(String::valueOf)
                        .toArray(String[]::new);
                redisTemplate.opsForSet().add(key, contactStrings);
                redisTemplate.expire(key, CACHE_TTL);
            }

            log.info("[ContactCache] Rebuilt contact cache for user {}: {} total contacts", userId, allContacts.size());

            return allContacts;
        } catch (Exception e) {
            log.error("[ContactCache] Error rebuilding contact cache for user {}: {}", userId, e.getMessage(), e);
            return Collections.emptySet();
        }
    }

    /**
     * Invalidate the contact cache for a user.
     * Should be called when friendships or room memberships change.
     */
    public void invalidateUserContacts(Long userId) {
        String key = CONTACTS_PREFIX + userId;
        redisTemplate.delete(key);
        log.debug("Invalidated contact cache for user {}", userId);
    }

    /**
     * Invalidate contact caches for multiple users.
     * Useful when a room membership changes (all participants need invalidation).
     */
    public void invalidateUsersContacts(Set<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return;
        }

        Set<String> keys = userIds.stream()
                .map(id -> CONTACTS_PREFIX + id)
                .collect(Collectors.toSet());

        redisTemplate.delete(keys);
        log.debug("Invalidated contact cache for {} users", userIds.size());
    }

}
