package com.codelabr.chatserver.util;

import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ScanOptions;

import java.util.HashSet;
import java.util.Set;

/**
 * Finds keys by pattern with SCAN. Never use {@code KEYS}: it walks the whole keyspace in one blocking command and
 * stalls every other Redis client (presence, rate limits, ShedLock) while it runs.
 */
public final class RedisKeyScanner {

    private static final long BATCH = 500;

    private RedisKeyScanner() {
    }

    public static Set<String> scan(RedisTemplate<String, ?> redisTemplate, String pattern) {
        Set<String> keys = new HashSet<>();
        ScanOptions options = ScanOptions.scanOptions().match(pattern).count(BATCH).build();
        try (Cursor<String> cursor = redisTemplate.scan(options)) {
            cursor.forEachRemaining(keys::add);
        }
        return keys;
    }
}
