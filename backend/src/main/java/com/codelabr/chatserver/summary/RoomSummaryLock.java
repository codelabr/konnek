package com.codelabr.chatserver.summary;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

/**
 * One summary job per room at a time, across the cluster ({@code summary:lock:{roomId}}). A second job for the
 * same room finds the lock taken and is dropped: the running job covers the same messages.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RoomSummaryLock {

    static final String KEY_PREFIX = "summary:lock:";

    // Deletes the lock only if it still holds our token (it may have expired and been taken by another job)
    private static final DefaultRedisScript<Long> RELEASE = new DefaultRedisScript<>("""
            if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end
            """, Long.class);

    private final RedisTemplate<String, String> redisTemplate;

    /** A token when the lock was taken, null when another job holds it. */
    public String tryAcquire(long roomId, Duration ttl) {
        String token = UUID.randomUUID().toString();
        Boolean acquired = redisTemplate.opsForValue().setIfAbsent(KEY_PREFIX + roomId, token, ttl);
        return Boolean.TRUE.equals(acquired) ? token : null;
    }

    public void release(long roomId, String token) {
        try {
            redisTemplate.execute(RELEASE, List.of(KEY_PREFIX + roomId), token);
        } catch (RuntimeException e) {
            log.warn("[Summary] Could not release the lock of room {} (it expires on its own): {}", roomId,
                    e.getMessage());
        }
    }
}
