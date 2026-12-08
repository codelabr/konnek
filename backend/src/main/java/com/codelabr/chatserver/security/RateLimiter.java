package com.codelabr.chatserver.security;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;

/**
 * Redis token-bucket rate limiter shared by all backend nodes.
 *
 * A bucket holds up to {@code maxRequests} tokens and refills continuously at {@code maxRequests / window}, so
 * bursts are capped and there is no "double burst" at window edges like with a fixed-window counter. The whole
 * check runs atomically in one Lua script, using Redis' clock so nodes with skewed clocks agree.
 *
 * When Redis is unavailable, {@code failClosed} decides: reject (auth, uploads: abuse is costly) or allow
 * (ordinary reads: availability matters more).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RateLimiter {

    private static final String RATE_LIMIT_KEY_PREFIX = "ratelimit:";

    // KEYS[1] bucket; ARGV: capacity, refill per ms, ttl ms. Returns {allowed, remaining tokens, retry-after ms}
    @SuppressWarnings("rawtypes")
    private static final DefaultRedisScript<List> TOKEN_BUCKET = new DefaultRedisScript<>("""
            local capacity = tonumber(ARGV[1])
            local refill_per_ms = tonumber(ARGV[2])
            local ttl = tonumber(ARGV[3])
            local t = redis.call('TIME')
            local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
            local data = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
            local tokens = tonumber(data[1])
            local ts = tonumber(data[2])
            if tokens == nil then
              tokens = capacity
              ts = now
            end
            tokens = math.min(capacity, tokens + math.max(0, now - ts) * refill_per_ms)
            local allowed = 0
            local retry = 0
            if tokens >= 1 then
              tokens = tokens - 1
              allowed = 1
            else
              retry = math.ceil((1 - tokens) / refill_per_ms)
            end
            redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'ts', tostring(now))
            redis.call('PEXPIRE', KEYS[1], ttl)
            return {allowed, math.floor(tokens), retry}
            """, List.class);

    private final RedisTemplate<String, String> redisTemplate;

    /** Outcome of one check. {@code unavailable} = Redis failed and the caller's fail mode decided. */
    public record Decision(boolean allowed, long remaining, Duration retryAfter, boolean unavailable) {
    }

    /** Fail-open check (kept for callers that only need yes/no). */
    public boolean isAllowed(String key, int maxRequests, Duration window) {
        return check(key, maxRequests, window, false).allowed();
    }

    public Decision check(String key, int maxRequests, Duration window, boolean failClosed) {
        double refillPerMs = (double) maxRequests / Math.max(1, window.toMillis());
        // Keep the bucket until it would be full again, plus a margin
        long ttlMs = window.toMillis() * 2;
        try {
            List<?> result = redisTemplate.execute(TOKEN_BUCKET, List.of(RATE_LIMIT_KEY_PREFIX + key),
                    String.valueOf(maxRequests), String.valueOf(refillPerMs), String.valueOf(ttlMs));
            if (result == null || result.size() < 3) {
                return unavailable(key, failClosed, null);
            }
            boolean allowed = ((Number) result.get(0)).longValue() == 1L;
            long remaining = ((Number) result.get(1)).longValue();
            Duration retryAfter = Duration.ofMillis(((Number) result.get(2)).longValue());
            if (!allowed) {
                log.warn("Rate limit exceeded for key: {} (limit: {} per {}s)", key, maxRequests, window.toSeconds());
            }
            return new Decision(allowed, remaining, retryAfter, false);
        } catch (RuntimeException e) {
            return unavailable(key, failClosed, e);
        }
    }

    private Decision unavailable(String key, boolean failClosed, RuntimeException e) {
        log.error("Rate limiter unavailable for key {} ({}): {}", key, failClosed ? "rejecting" : "allowing",
                e != null ? e.getMessage() : "no result");
        return new Decision(!failClosed, 0, Duration.ofSeconds(5), true);
    }
}
