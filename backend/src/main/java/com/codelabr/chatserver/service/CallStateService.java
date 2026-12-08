package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Call;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;

/**
 * Service for managing call state in Redis.
 * Handles active call tracking, busy status, and call timeouts.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CallStateService {

    private final RedisTemplate<String, String> redisTemplate;

    // Redis key prefixes
    private static final String ACTIVE_CALL_PREFIX = "call:active:";        // call:active:{callId} -> call data
    private static final String USER_CALL_PREFIX = "call:user:";            // call:user:{userId} -> callId
    private static final String ROOM_CALL_PREFIX = "call:room:";            // call:room:{roomId} -> callId
    private static final String CALL_TIMEOUT_PREFIX = "call:timeout:";      // call:timeout:{callId} -> timestamp
    private static final String RECONNECT_PREFIX = "call:reconnect:";       // call:reconnect:{userId}:{callId} -> timestamp

    // Default timeouts
    private static final long CALL_ACTIVE_TTL_HOURS = 24;  // Active call records expire after 24 hours
    private static final long RECONNECT_GRACE_PERIOD_SECONDS = 30;

    /**
     * Register an active call in Redis
     */
    public void registerActiveCall(Call call) {
        String callId = String.valueOf(call.getId());
        String callerId = String.valueOf(call.getCaller().getId());
        String calleeId = String.valueOf(call.getCallee().getId());
        String roomId = String.valueOf(call.getRoom().getId());

        // Store call info
        String activeKey = ACTIVE_CALL_PREFIX + callId;
        redisTemplate.opsForHash().put(activeKey, "callerId", callerId);
        redisTemplate.opsForHash().put(activeKey, "calleeId", calleeId);
        redisTemplate.opsForHash().put(activeKey, "roomId", roomId);
        redisTemplate.opsForHash().put(activeKey, "type", call.getType().name());
        redisTemplate.opsForHash().put(activeKey, "status", call.getStatus().name());
        redisTemplate.opsForHash().put(activeKey, "createdAt", Instant.now().toString());
        redisTemplate.expire(activeKey, Duration.ofHours(CALL_ACTIVE_TTL_HOURS));

        // Mark both users as being in a call
        setUserInCall(call.getCaller().getId(), call.getId());
        setUserInCall(call.getCallee().getId(), call.getId());

        // Mark room as having an active call
        String roomKey = ROOM_CALL_PREFIX + roomId;
        redisTemplate.opsForValue().set(roomKey, callId, Duration.ofHours(CALL_ACTIVE_TTL_HOURS));

        log.info("Registered active call {} in Redis: caller={}, callee={}, room={}",
                callId, callerId, calleeId, roomId);
    }

    /**
     * Update call status in Redis
     */
    public void updateCallStatus(Long callId, Call.CallStatus status) {
        String key = ACTIVE_CALL_PREFIX + callId;
        if (Boolean.TRUE.equals(redisTemplate.hasKey(key))) {
            redisTemplate.opsForHash().put(key, "status", status.name());
            log.debug("Updated call {} status to {}", callId, status);
        }
    }

    /**
     * Remove an active call from Redis
     */
    public void removeActiveCall(Call call) {
        String callId = String.valueOf(call.getId());

        // Remove call info
        redisTemplate.delete(ACTIVE_CALL_PREFIX + callId);

        // Remove user call associations
        clearUserInCall(call.getCaller().getId());
        clearUserInCall(call.getCallee().getId());

        // Remove room call association
        redisTemplate.delete(ROOM_CALL_PREFIX + call.getRoom().getId());

        // Remove timeout
        redisTemplate.delete(CALL_TIMEOUT_PREFIX + callId);

        log.info("Removed active call {} from Redis", callId);
    }

    /**
     * Set a user as being in a call
     */
    public void setUserInCall(Long userId, Long callId) {
        String key = USER_CALL_PREFIX + userId;
        redisTemplate.opsForValue().set(key, String.valueOf(callId), Duration.ofHours(CALL_ACTIVE_TTL_HOURS));
        log.debug("Set user {} in call {}", userId, callId);
    }

    /**
     * Clear a user's call state
     */
    public void clearUserInCall(Long userId) {
        redisTemplate.delete(USER_CALL_PREFIX + userId);
        log.debug("Cleared call state for user {}", userId);
    }

    /**
     * Check if a user is currently in a call
     */
    public boolean isUserInCall(Long userId) {
        return Boolean.TRUE.equals(redisTemplate.hasKey(USER_CALL_PREFIX + userId));
    }

    /**
     * Get the call ID for a user if they're in a call
     */
    public Optional<Long> getUserActiveCallId(Long userId) {
        String callIdStr = redisTemplate.opsForValue().get(USER_CALL_PREFIX + userId);
        if (callIdStr != null) {
            return Optional.of(Long.parseLong(callIdStr));
        }
        return Optional.empty();
    }

    /**
     * Check if a room has an active call
     */
    public boolean roomHasActiveCall(Long roomId) {
        return Boolean.TRUE.equals(redisTemplate.hasKey(ROOM_CALL_PREFIX + roomId));
    }

    /**
     * Set call timeout (for ringing state)
     */
    public void setCallTimeout(Long callId, int timeoutSeconds) {
        String key = CALL_TIMEOUT_PREFIX + callId;
        Instant timeoutAt = Instant.now().plusSeconds(timeoutSeconds);
        redisTemplate.opsForValue().set(key, timeoutAt.toString(), Duration.ofSeconds(timeoutSeconds + 10));
        log.debug("Set call {} timeout to {} ({}s)", callId, timeoutAt, timeoutSeconds);
    }

    /**
     * Check if a call has timed out
     */
    public boolean hasCallTimedOut(Long callId) {
        String key = CALL_TIMEOUT_PREFIX + callId;
        String timeoutStr = redisTemplate.opsForValue().get(key);
        if (timeoutStr == null) {
            return false;
        }
        Instant timeout = Instant.parse(timeoutStr);
        return Instant.now().isAfter(timeout);
    }

    /**
     * Get all call IDs that have timed out
     */
    public Set<String> getTimedOutCalls() {
        Set<String> timeoutKeys = com.codelabr.chatserver.util.RedisKeyScanner.scan(redisTemplate, CALL_TIMEOUT_PREFIX + "*");
        if (timeoutKeys == null || timeoutKeys.isEmpty()) {
            return Set.of();
        }

        Set<String> timedOutCallIds = new java.util.HashSet<>();
        for (String key : timeoutKeys) {
            String timeoutStr = redisTemplate.opsForValue().get(key);
            if (timeoutStr != null) {
                Instant timeout = Instant.parse(timeoutStr);
                if (Instant.now().isAfter(timeout)) {
                    String callId = key.substring(CALL_TIMEOUT_PREFIX.length());
                    timedOutCallIds.add(callId);
                }
            }
        }
        return timedOutCallIds;
    }

    /**
     * Clear call timeout
     */
    public void clearCallTimeout(Long callId) {
        redisTemplate.delete(CALL_TIMEOUT_PREFIX + callId);
        log.debug("Cleared timeout for call {}", callId);
    }

    /**
     * Set reconnection state for a user in a call
     */
    public void setReconnecting(Long userId, Long callId) {
        String key = RECONNECT_PREFIX + userId + ":" + callId;
        Instant expiresAt = Instant.now().plusSeconds(RECONNECT_GRACE_PERIOD_SECONDS);
        redisTemplate.opsForValue().set(key, expiresAt.toString(),
                Duration.ofSeconds(RECONNECT_GRACE_PERIOD_SECONDS + 10));
        log.info("User {} set to reconnecting state for call {} (grace period: {}s)",
                userId, callId, RECONNECT_GRACE_PERIOD_SECONDS);
    }

    /**
     * Clear reconnecting state
     */
    public void clearReconnecting(Long userId, Long callId) {
        redisTemplate.delete(RECONNECT_PREFIX + userId + ":" + callId);
        log.debug("Cleared reconnecting state for user {} in call {}", userId, callId);
    }

}
