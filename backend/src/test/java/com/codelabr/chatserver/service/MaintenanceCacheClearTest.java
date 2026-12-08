package com.codelabr.chatserver.service;

import com.codelabr.chatserver.dto.CacheClearResultDTO;
import com.codelabr.chatserver.repository.InactiveRoomRepository;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.serializer.StringRedisSerializer;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.GenericContainer;
import software.amazon.awssdk.services.s3.S3Client;

import java.time.Clock;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

/** Cache clearing against a real Redis: only the rebuildable cache prefixes go, in SCAN batches. */
class MaintenanceCacheClearTest {

    private static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);
    private static LettuceConnectionFactory connectionFactory;
    private static RedisTemplate<String, String> redis;
    private static MaintenanceService service;

    @BeforeAll
    static void start() {
        REDIS.start();
        connectionFactory = new LettuceConnectionFactory(
                new RedisStandaloneConfiguration(REDIS.getHost(), REDIS.getMappedPort(6379)));
        connectionFactory.afterPropertiesSet();
        redis = new RedisTemplate<>();
        redis.setConnectionFactory(connectionFactory);
        redis.setKeySerializer(new StringRedisSerializer());
        redis.setValueSerializer(new StringRedisSerializer());
        redis.afterPropertiesSet();
        service = new MaintenanceService(mock(MessageRepository.class), mock(MediaRepository.class),
                mock(InactiveRoomRepository.class), mock(RoomRepository.class), mock(RoomMembershipCache.class),
                mock(RoomArchiveNotifier.class), mock(SettingsService.class), mock(SimpMessagingTemplate.class), redis, mock(S3Client.class), "bucket",
                new TransactionTemplate(mock(PlatformTransactionManager.class)), Clock.systemUTC());
    }

    @AfterAll
    static void stop() {
        connectionFactory.destroy();
        REDIS.stop();
    }

    @BeforeEach
    void flush() {
        redis.execute((RedisCallback<Object>) connection -> {
            connection.serverCommands().flushAll();
            return null;
        });
    }

    @Test
    void removesContactAndMembershipCachesAcrossSeveralScanBatchesAndKeepsEverythingElse() {
        int contacts = MaintenanceService.SCAN_BATCH_SIZE + 7;
        for (int i = 0; i < contacts; i++) {
            redis.opsForSet().add("user:contacts:" + i, "1", "2");
        }
        redis.opsForSet().add("room:members:1", "1");
        redis.opsForSet().add("room:members:2", "2");
        redis.opsForValue().set("presence:1", "123");
        redis.opsForValue().set("ratelimit:x:1", "5");
        redis.opsForSet().add("session:1", "node:abc");

        CacheClearResultDTO result = service.clearCaches();

        assertThat(result.keysRemoved()).isEqualTo(contacts + 2L);
        assertThat(result.keysRemovedByPattern())
                .containsEntry("user:contacts:*", (long) contacts)
                .containsEntry("room:members:*", 2L);
        assertThat(redis.hasKey("user:contacts:0")).isFalse();
        assertThat(redis.hasKey("room:members:1")).isFalse();
        assertThat(redis.hasKey("presence:1")).isTrue();
        assertThat(redis.hasKey("ratelimit:x:1")).isTrue();
        assertThat(redis.hasKey("session:1")).isTrue();
    }

    @Test
    void reportsZeroWhenNothingIsCached() {
        assertThat(service.clearCaches().keysRemoved()).isZero();
    }
}
