package com.codelabr.chatserver.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;

/**
 * Redis side of the room membership cache: key naming and invalidation. It depends only on Redis, so the Room
 * entity listener can use it without pulling JPA repositories into the EntityManagerFactory's construction.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RoomMembershipCache {

    static final String KEY_PREFIX = "room:members:";
    static final Duration TTL = Duration.ofMinutes(5);

    private final RedisTemplate<String, String> redisTemplate;

    static String key(Long roomId) {
        return KEY_PREFIX + roomId;
    }

    /** Drops the cached member set of a room. */
    public void invalidate(Long roomId) {
        if (roomId == null) {
            return;
        }
        try {
            redisTemplate.delete(key(roomId));
        } catch (RuntimeException e) {
            log.warn("[Membership] Could not invalidate room {} (expires within {}): {}", roomId, TTL, e.getMessage());
        }
    }

    /** Invalidates after the current transaction commits (immediately when there is none). */
    public void invalidateAfterCommit(Long roomId) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    invalidate(roomId);
                }
            });
        } else {
            invalidate(roomId);
        }
    }
}
