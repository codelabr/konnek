package com.codelabr.chatserver.service;

import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import jakarta.annotation.PreDestroy;

import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

@Slf4j
@Service
@RequiredArgsConstructor
public class TypingService {

    private final RedisTemplate<String, String> redisTemplate;
    private final UserService userService;
    private final RoomMembershipService roomMembershipService;
    private final SimpMessagingTemplate messagingTemplate;

    @Value("${app.typing.timeout-seconds}")
    private long timeout;

    private static final String TYPING_PREFIX = "typing:";

    private final AtomicBoolean shuttingDown = new AtomicBoolean(false);

    @PreDestroy
    public void onShutdown() {
        log.info("[Typing] Shutting down, disabling Redis operations");
        shuttingDown.set(true);
    }

    @Transactional
    public void startTyping(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);
        // Typing indicators are only broadcast into rooms the user belongs to
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            return;
        }
        String key = TYPING_PREFIX + roomId + ":" + user.getId();

        // The key outlives the typing timeout so the sweep can still see a stale entry and broadcast "stopped"
        // for a client that vanished without sending typing.stop (clients re-send typing.start every 4 s).
        redisTemplate.opsForValue().set(key, Instant.now().toString(), Duration.ofSeconds(timeout * 2));

        broadcastTyping(roomId, user.getId(), user.getUsername(), true);
    }

    @Transactional
    public void stopTyping(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);
        String key = TYPING_PREFIX + roomId + ":" + user.getId();

        redisTemplate.delete(key);

        broadcastTyping(roomId, user.getId(), user.getUsername(), false);
    }

    /**
     * Clean up all typing indicators for a user (called on disconnect)
     */
    @Transactional
    public void cleanupUserTyping(String keycloakId) {
        if (shuttingDown.get()) {
            log.debug("[Typing] Skipping cleanup during shutdown for user {}", keycloakId);
            return;
        }

        try {
            User user = userService.findByKeycloakId(keycloakId);
            Long userId = user.getId();

            // Find all typing keys for this user
            Set<String> keys = com.codelabr.chatserver.util.RedisKeyScanner.scan(redisTemplate, TYPING_PREFIX + "*:" + userId);
            if (keys == null || keys.isEmpty()) return;

            for (String key : keys) {
                String[] parts = key.substring(TYPING_PREFIX.length()).split(":");
                Long roomId = Long.parseLong(parts[0]);

                redisTemplate.delete(key);
                broadcastTyping(roomId, userId, user.getUsername(), false);
            }
            log.debug("Cleaned up typing indicators for user {}", user.getUsername());
        } catch (Exception e) {
            log.error("Error cleaning up typing for user {}: {}", keycloakId, e.getMessage());
        }
    }

    @Scheduled(fixedRateString = "${app.typing.timeout-seconds}000")
    @SchedulerLock(name = "typing-sweep", lockAtMostFor = "PT4S")
    @Transactional
    public void checkStaleTypingIndicators() {
        Set<String> keys = com.codelabr.chatserver.util.RedisKeyScanner.scan(redisTemplate, TYPING_PREFIX + "*");
        if (keys == null) return;

        for (String key : keys) {
            String timestampStr = redisTemplate.opsForValue().get(key);
            if (timestampStr != null) {
                Instant lastTyping = Instant.parse(timestampStr);
                if (Duration.between(lastTyping, Instant.now()).getSeconds() > timeout) {
                    String[] parts = key.substring(TYPING_PREFIX.length()).split(":");
                    Long roomId = Long.parseLong(parts[0]);
                    Long userId = Long.parseLong(parts[1]);
                    User user = userService.findById(userId);

                    redisTemplate.delete(key);
                    broadcastTyping(roomId, userId, user.getUsername(), false);
                }
            }
        }
    }

    private void broadcastTyping(Long roomId, Long userId, String username, boolean isTyping) {
        TypingIndicator data = new TypingIndicator(userId, username, isTyping);
        WebSocketMessage message = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.TYPING_INDICATOR)
                .timestamp(Instant.now())
                .data(data)
                .build();

        // Broadcast to web clients via STOMP
        messagingTemplate.convertAndSend("/topic/room." + roomId + ".typing", message);
    }

    record TypingIndicator(Long userId, String username, boolean isTyping) {}
}
