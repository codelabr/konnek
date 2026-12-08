package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.serializer.StringRedisSerializer;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.testcontainers.containers.GenericContainer;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Presence against a real Redis: a tab refresh / quick reconnect must not broadcast OFFLINE, a connected
 * user's session set must not expire while heartbeats continue, and the sweep must catch users whose
 * presence key already expired (a Redis key scan cannot see them).
 */
class PresenceServiceTest {

    private static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);
    private static LettuceConnectionFactory connectionFactory;
    private static RedisTemplate<String, String> redis;

    private static final long ADMIN_ID = 4L;
    private static final String ADMIN_KC = "kc-admin";
    private static final String BOB_KC = "kc-bob";

    private UserService userService;
    private UserRepository userRepository;
    private SimpMessagingTemplate messagingTemplate;
    private PresenceService presence;
    private User admin;

    @BeforeAll
    static void startRedis() {
        REDIS.start();
        connectionFactory = new LettuceConnectionFactory(
                new RedisStandaloneConfiguration(REDIS.getHost(), REDIS.getMappedPort(6379)));
        connectionFactory.afterPropertiesSet();
        redis = new RedisTemplate<>();
        redis.setConnectionFactory(connectionFactory);
        redis.setKeySerializer(new StringRedisSerializer());
        redis.setValueSerializer(new StringRedisSerializer());
        redis.setHashKeySerializer(new StringRedisSerializer());
        redis.setHashValueSerializer(new StringRedisSerializer());
        redis.afterPropertiesSet();
    }

    @AfterAll
    static void stopRedis() {
        connectionFactory.destroy();
        REDIS.stop();
    }

    @BeforeEach
    void setUp() {
        redis.getConnectionFactory().getConnection().serverCommands().flushAll();

        userService = mock(UserService.class);
        userRepository = mock(UserRepository.class);
        UserSettingsRepository settings = mock(UserSettingsRepository.class);
        messagingTemplate = mock(SimpMessagingTemplate.class);
        ContactCacheService contacts = mock(ContactCacheService.class);

        admin = new User();
        admin.setId(ADMIN_ID);
        admin.setKeycloakId(ADMIN_KC);
        admin.setUsername("admin");
        admin.setStatus(User.UserStatus.OFFLINE);
        when(userService.findByKeycloakId(ADMIN_KC)).thenReturn(admin);
        when(userService.findById(ADMIN_ID)).thenReturn(admin);
        // updateStatusDirect writes the DB row; mirror it on the entity the mocks hand out
        doAnswer(inv -> {
            admin.setStatus(inv.getArgument(1));
            return null;
        }).when(userService).updateStatusDirect(eq(ADMIN_KC), any());

        when(settings.findShowOnlineStatusByUserId(anyLong())).thenReturn(Optional.of(true));
        when(contacts.getUserContacts(ADMIN_ID)).thenReturn(Set.of(3L));
        when(userRepository.findKeycloakIdsByUserIds(Set.of(3L))).thenReturn(List.of(BOB_KC));

        presence = new PresenceService(redis, userService, userRepository, settings, messagingTemplate, contacts);
        ReflectionTestUtils.setField(presence, "timeout", 2L);
        ReflectionTestUtils.setField(presence, "awayThreshold", 300L);
        ReflectionTestUtils.setField(presence, "offlineGraceSeconds", 1L);
        presence.start();
    }

    @AfterEach
    void tearDown() {
        presence.onShutdown();
    }

    @Test
    void reconnectWithinTheGracePeriodNeverBroadcastsOffline() throws Exception {
        presence.updatePresence(ADMIN_KC, "tab-1", true);
        presence.removeSession(ADMIN_KC, "tab-1");    // page refresh: old socket closes...
        presence.updatePresence(ADMIN_KC, "tab-2", true); // ...and the new one connects

        Thread.sleep(1_800);

        verify(userService, never()).updateStatusDirect(ADMIN_KC, User.UserStatus.OFFLINE);
        verify(messagingTemplate, never()).convertAndSendToUser(eq(BOB_KC), eq("/queue/presence"),
                argThat(message -> hasStatus(message, User.UserStatus.OFFLINE)));
        assertThat(admin.getStatus()).isEqualTo(User.UserStatus.ONLINE);
    }

    @Test
    void lastSessionGoneGoesOfflineAfterTheGracePeriod() throws Exception {
        presence.updatePresence(ADMIN_KC, "tab-1", true);
        presence.removeSession(ADMIN_KC, "tab-1");

        assertThat(admin.getStatus()).as("still online during the grace period").isEqualTo(User.UserStatus.ONLINE);
        Thread.sleep(1_800);

        assertThat(admin.getStatus()).isEqualTo(User.UserStatus.OFFLINE);
        verify(messagingTemplate).convertAndSendToUser(eq(BOB_KC), eq("/queue/presence"),
                argThat(message -> hasStatus(message, User.UserStatus.OFFLINE)));
    }

    @Test
    void closingOneOfTwoTabsKeepsTheUserOnline() throws Exception {
        presence.updatePresence(ADMIN_KC, "tab-1", true);
        presence.updatePresence(ADMIN_KC, "tab-2", true);
        presence.removeSession(ADMIN_KC, "tab-1");

        Thread.sleep(1_800);

        assertThat(admin.getStatus()).isEqualTo(User.UserStatus.ONLINE);
    }

    @Test
    void heartbeatsKeepTheSessionSetAliveBeyondItsTtl() throws Exception {
        presence.updatePresence(ADMIN_KC, "tab-1", true);
        for (int i = 0; i < 3; i++) {
            Thread.sleep(1_000);
            presence.updatePresence(ADMIN_KC, null, true); // HTTP heartbeat, no session id
        }

        // 3 s > the 2 s timeout: without the refresh the set was gone and any socket close meant OFFLINE
        assertThat(redis.opsForSet().members("session:" + ADMIN_ID))
                .singleElement().satisfies(member -> assertThat(member).endsWith(":tab-1"));
    }

    @Test
    void sessionsOfAStoppedNodeDoNotKeepTheUserOnline() throws Exception {
        // Left behind by a backend instance that was restarted: its sockets never sent DISCONNECT
        redis.opsForSet().add("session:" + ADMIN_ID, "dead-node:old-tab");
        presence.updatePresence(ADMIN_KC, "tab-1", true);
        presence.removeSession(ADMIN_KC, "tab-1");

        Thread.sleep(1_800);

        assertThat(admin.getStatus()).isEqualTo(User.UserStatus.OFFLINE);
    }

    @Test
    void sweepMarksUsersWhosePresenceKeyExpiredOffline() {
        admin.setStatus(User.UserStatus.ONLINE); // DB says online, but Redis has no presence key any more
        when(userRepository.findIdsWithStatusNotAfter(eq(User.UserStatus.OFFLINE), eq(0L), any(Pageable.class)))
                .thenReturn(List.of(ADMIN_ID));

        presence.checkStalePresences();

        assertThat(admin.getStatus()).isEqualTo(User.UserStatus.OFFLINE);
        verify(messagingTemplate).convertAndSendToUser(eq(BOB_KC), eq("/queue/presence"),
                argThat(message -> hasStatus(message, User.UserStatus.OFFLINE)));
    }

    @Test
    void sweepLeavesAConnectedActiveUserOnline() {
        presence.updatePresence(ADMIN_KC, "tab-1", true);
        when(userRepository.findIdsWithStatusNotAfter(eq(User.UserStatus.OFFLINE), eq(0L), any(Pageable.class)))
                .thenReturn(List.of(ADMIN_ID));

        presence.checkStalePresences();

        assertThat(admin.getStatus()).isEqualTo(User.UserStatus.ONLINE);
    }

    private static boolean hasStatus(Object message, User.UserStatus status) {
        return message instanceof WebSocketMessage ws
                && ws.getData() instanceof PresenceService.PresenceChanged changed
                && changed.status() == status;
    }
}
