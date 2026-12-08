package com.codelabr.chatserver.security;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.serializer.StringRedisSerializer;
import org.testcontainers.containers.GenericContainer;

import java.time.Duration;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Token bucket against a real Redis: the Lua script is the part worth testing. */
class RateLimiterTest {

    private static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);
    private static LettuceConnectionFactory connectionFactory;
    private static RateLimiter limiter;

    @BeforeAll
    static void start() {
        REDIS.start();
        connectionFactory = new LettuceConnectionFactory(
                new RedisStandaloneConfiguration(REDIS.getHost(), REDIS.getMappedPort(6379)));
        connectionFactory.afterPropertiesSet();
        RedisTemplate<String, String> template = new RedisTemplate<>();
        template.setConnectionFactory(connectionFactory);
        template.setKeySerializer(new StringRedisSerializer());
        template.setValueSerializer(new StringRedisSerializer());
        template.afterPropertiesSet();
        limiter = new RateLimiter(template);
    }

    @AfterAll
    static void stop() {
        connectionFactory.destroy();
        REDIS.stop();
    }

    private static String key() {
        return "test:" + UUID.randomUUID();
    }

    @Test
    void allowsABurstUpToCapacityThenRejectsWithARetryHint() {
        String key = key();
        for (int i = 0; i < 5; i++) {
            assertThat(limiter.check(key, 5, Duration.ofMinutes(1), false).allowed()).isTrue();
        }
        RateLimiter.Decision rejected = limiter.check(key, 5, Duration.ofMinutes(1), false);

        assertThat(rejected.allowed()).isFalse();
        assertThat(rejected.unavailable()).isFalse();
        // 5 per minute = one token every 12 s
        assertThat(rejected.retryAfter()).isBetween(Duration.ofSeconds(1), Duration.ofSeconds(12));
    }

    @Test
    void refillsContinuously() throws InterruptedException {
        String key = key();
        // 10 per second: empty the bucket, then one token is back after ~100 ms
        for (int i = 0; i < 10; i++) {
            limiter.check(key, 10, Duration.ofSeconds(1), false);
        }
        assertThat(limiter.check(key, 10, Duration.ofSeconds(1), false).allowed()).isFalse();
        Thread.sleep(250);
        assertThat(limiter.check(key, 10, Duration.ofSeconds(1), false).allowed()).isTrue();
    }

    @Test
    void keysAreIndependent() {
        String a = key();
        String b = key();
        limiter.check(a, 1, Duration.ofMinutes(1), false);

        assertThat(limiter.check(a, 1, Duration.ofMinutes(1), false).allowed()).isFalse();
        assertThat(limiter.check(b, 1, Duration.ofMinutes(1), false).allowed()).isTrue();
    }

    @Test
    void failModeDecidesWhenRedisIsDown() {
        LettuceConnectionFactory dead = new LettuceConnectionFactory(new RedisStandaloneConfiguration("127.0.0.1", 1));
        dead.afterPropertiesSet();
        RedisTemplate<String, String> template = new RedisTemplate<>();
        template.setConnectionFactory(dead);
        template.setKeySerializer(new StringRedisSerializer());
        template.setValueSerializer(new StringRedisSerializer());
        template.afterPropertiesSet();
        RateLimiter offline = new RateLimiter(template);

        RateLimiter.Decision open = offline.check("k", 5, Duration.ofMinutes(1), false);
        RateLimiter.Decision closed = offline.check("k", 5, Duration.ofMinutes(1), true);

        assertThat(open.allowed()).isTrue();
        assertThat(open.unavailable()).isTrue();
        assertThat(closed.allowed()).isFalse();
        assertThat(closed.unavailable()).isTrue();
        dead.destroy();
    }
}
