package com.codelabr.chatserver.service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class PresenceService {

    private final RedisTemplate<String, String> redisTemplate;
    private final UserService userService;
    private final UserRepository userRepository;
    private final UserSettingsRepository userSettingsRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final ContactCacheService contactCacheService;

    @Value("${app.presence.timeout-seconds:90}")
    private long timeout;

    @Value("${app.presence.away-threshold-seconds:300}")
    private long awayThreshold; // 5 minutes

    // When a user's last socket closes, wait this long before going OFFLINE: a page refresh or a reconnect
    // after a network blip opens a new session within it, and contacts then never see OFFLINE -> ONLINE.
    @Value("${app.presence.offline-grace-seconds:15}")
    private long offlineGraceSeconds;

    private static final int SWEEP_CHUNK_SIZE = 500;
    private static final int MAX_SWEEP_CHUNKS = 100;

    // Delayed "still no session?" checks after a last socket closed (state lives in Redis, so any node may run them)
    private final ScheduledExecutorService offlineChecks =
            Executors.newSingleThreadScheduledExecutor(Thread.ofVirtual().name("presence-offline-check").factory());

    private static final String PRESENCE_PREFIX = "presence:";
    private static final String SESSION_PREFIX = "session:";
    private static final String ACTIVITY_PREFIX = "activity:";
    private static final String NODE_PREFIX = "presence:node:";

    // Session set members are "{nodeId}:{sessionId}" and count only while that node's alive key exists. A node
    // that stops (restart, crash) never sends its sockets' DISCONNECTs, so its session ids must stop counting
    // on their own, or the user would stay online after closing their last tab.
    private static final long NODE_ALIVE_REFRESH_SECONDS = 10;
    private static final long NODE_ALIVE_TTL_SECONDS = 30;
    private final String nodeId = UUID.randomUUID().toString();

    private final AtomicBoolean shuttingDown = new AtomicBoolean(false);

    @PostConstruct
    public void start() {
        offlineChecks.scheduleAtFixedRate(this::refreshNodeAlive, 0, NODE_ALIVE_REFRESH_SECONDS, TimeUnit.SECONDS);
    }

    private void refreshNodeAlive() {
        try {
            redisTemplate.opsForValue().set(NODE_PREFIX + nodeId, Instant.now().toString(),
                    Duration.ofSeconds(NODE_ALIVE_TTL_SECONDS));
        } catch (Exception e) {
            log.warn("[Presence] Could not refresh node alive key: {}", e.getMessage());
        }
    }

    @PreDestroy
    public void onShutdown() {
        log.info("[Presence] Shutting down, disabling Redis operations");
        shuttingDown.set(true);
        offlineChecks.shutdownNow();
        try {
            // This node's sessions stop counting right away instead of after NODE_ALIVE_TTL_SECONDS
            redisTemplate.delete(NODE_PREFIX + nodeId);
        } catch (Exception e) {
            log.debug("[Presence] Could not delete node alive key on shutdown: {}", e.getMessage());
        }
    }

    private String sessionMember(String sessionId) {
        return nodeId + ":" + sessionId;
    }

    /**
     * Sessions of this user on nodes that are still alive; members of dead nodes are removed on the way.
     */
    private long liveSessionCount(Long userId) {
        String sessionKey = SESSION_PREFIX + userId;
        Set<String> members = redisTemplate.opsForSet().members(sessionKey);
        if (members == null || members.isEmpty()) {
            return 0;
        }
        long live = 0;
        for (String member : members) {
            int separator = member.indexOf(':');
            String memberNode = separator > 0 ? member.substring(0, separator) : null;
            boolean alive = memberNode != null
                    && (memberNode.equals(nodeId) || Boolean.TRUE.equals(redisTemplate.hasKey(NODE_PREFIX + memberNode)));
            if (alive) {
                live++;
            } else {
                redisTemplate.opsForSet().remove(sessionKey, member);
            }
        }
        return live;
    }

    /**
     * Update presence with activity tracking.
     * @param keycloakId User's Keycloak ID
     * @param sessionId WebSocket session ID (nullable for HTTP heartbeat)
     * @param isActive Whether user has recent activity (mouse, keyboard, etc.)
     */
    @Transactional
    public void updatePresence(String keycloakId, String sessionId, boolean isActive) {
        log.info("[Presence] updatePresence called: keycloakId={}, sessionId={}, isActive={}",
                keycloakId, sessionId, isActive);

        User user = userService.findByKeycloakId(keycloakId);
        Long userId = user.getId();
        log.info("[Presence] Found user: id={}, username={}, currentStatus={}",
                userId, user.getUsername(), user.getStatus());

        // Update presence timestamp
        String presenceKey = PRESENCE_PREFIX + userId;
        redisTemplate.opsForValue().set(presenceKey, Instant.now().toString(), Duration.ofSeconds(timeout));

        // Track session if provided - and check if this is the first session (user just came online)
        String sessionKey = SESSION_PREFIX + userId;
        boolean isFirstSession = false;
        if (sessionId != null) {
            long sessionCountBefore = liveSessionCount(userId);
            isFirstSession = sessionCountBefore == 0;
            redisTemplate.opsForSet().add(sessionKey, sessionMember(sessionId));
            log.info("[Presence] Session tracking for {}: isFirstSession={}, sessionCountBefore={}",
                    user.getUsername(), isFirstSession, sessionCountBefore);
        }
        // Sessions live as long as the user keeps sending heartbeats; a set that expired while sockets are
        // still open would make the next socket close of any tab look like the last one.
        redisTemplate.expire(sessionKey, Duration.ofSeconds(timeout));

        // Proactively build contact cache when user first connects
        // This ensures the cache exists for presence broadcasts
        if (isFirstSession) {
            log.info("[Presence] First session for user {}, proactively building contact cache", user.getUsername());
            contactCacheService.rebuildUserContacts(userId);
        }

        // Update activity timestamp if user is active
        if (isActive) {
            String activityKey = ACTIVITY_PREFIX + userId;
            redisTemplate.opsForValue().set(activityKey, Instant.now().toString(), Duration.ofSeconds(awayThreshold + 60));
        }

        // Determine correct status
        User.UserStatus newStatus = determineStatus(userId, isActive);
        User.UserStatus currentStatus = user.getStatus();
        log.info("[Presence] Status check for {}: currentStatus={}, newStatus={}, willBroadcast={}",
                user.getUsername(), currentStatus, newStatus, currentStatus != newStatus);

        if (currentStatus != newStatus) {
            userService.updateStatusDirect(keycloakId, newStatus);
            broadcastPresenceChange(userId, newStatus);
            log.info("[Presence] User {} status changed and broadcasted: {} -> {}",
                    user.getUsername(), currentStatus, newStatus);
        }
    }

    /**
     * Remove a specific session and check if user should go offline
     */
    @Transactional
    public void removeSession(String keycloakId, String sessionId) {
        if (shuttingDown.get()) {
            log.debug("[Presence] Skipping removeSession during shutdown for user {}", keycloakId);
            return;
        }

        try {
            log.info("[Presence] removeSession called: keycloakId={}, sessionId={}", keycloakId, sessionId);
            User user = userService.findByKeycloakId(keycloakId);
            Long userId = user.getId();

            redisTemplate.opsForSet().remove(SESSION_PREFIX + userId, sessionMember(sessionId));

            // Check if user has any remaining sessions (on live nodes)
            long sessionCount = liveSessionCount(userId);
            log.info("[Presence] Session {} removed for user {} (id={}). Remaining sessions: {}",
                    sessionId, user.getUsername(), userId, sessionCount);

            if (sessionCount == 0) {
                log.info("[Presence] No remaining sessions for user {}, offline in {}s unless a session reconnects",
                        user.getUsername(), offlineGraceSeconds);
                offlineChecks.schedule(() -> markOfflineIfNoSessions(keycloakId, userId),
                        offlineGraceSeconds, TimeUnit.SECONDS);
            }
        } catch (Exception e) {
            log.error("[Presence] Error removing session for user {}: {}", keycloakId, e.getMessage(), e);
        }
    }

    private void markOfflineIfNoSessions(String keycloakId, Long userId) {
        if (shuttingDown.get()) {
            return;
        }
        try {
            if (liveSessionCount(userId) == 0) {
                markOffline(keycloakId);
            } else {
                log.info("[Presence] User {} reconnected within the grace period, staying online", userId);
            }
        } catch (Exception e) {
            log.error("[Presence] Offline check failed for user {}: {}", userId, e.getMessage(), e);
        }
    }

    /**
     * Mark user as offline (explicit logout or all sessions closed)
     */
    @Transactional
    public void markOffline(String keycloakId) {
        try {
            log.info("[Presence] markOffline called for keycloakId={}", keycloakId);
            User user = userService.findByKeycloakId(keycloakId);
            Long userId = user.getId();

            // Clean up all Redis keys for this user
            redisTemplate.delete(PRESENCE_PREFIX + userId);
            redisTemplate.delete(SESSION_PREFIX + userId);
            redisTemplate.delete(ACTIVITY_PREFIX + userId);
            log.info("[Presence] Cleaned up Redis keys for user {} (id={})", user.getUsername(), userId);

            if (user.getStatus() != User.UserStatus.OFFLINE) {
                log.info("[Presence] User {} status changing from {} to OFFLINE, broadcasting...",
                        user.getUsername(), user.getStatus());
                userService.updateStatusDirect(keycloakId, User.UserStatus.OFFLINE);
                broadcastPresenceChange(userId, User.UserStatus.OFFLINE);
                log.info("[Presence] User {} marked as OFFLINE and broadcast completed", user.getUsername());
            } else {
                log.info("[Presence] User {} was already OFFLINE, skipping broadcast", user.getUsername());
            }
        } catch (Exception e) {
            log.error("[Presence] Error marking user offline: {}", e.getMessage(), e);
        }
    }

    /**
     * Determine user status based on activity
     */
    private User.UserStatus determineStatus(Long userId, boolean currentlyActive) {
        if (currentlyActive) {
            return User.UserStatus.ONLINE;
        }

        // Check last activity time
        String activityKey = ACTIVITY_PREFIX + userId;
        String lastActivityStr = redisTemplate.opsForValue().get(activityKey);

        if (lastActivityStr == null) {
            // No activity record, assume away
            return User.UserStatus.AWAY;
        }

        Instant lastActivity = Instant.parse(lastActivityStr);
        long secondsSinceActivity = Duration.between(lastActivity, Instant.now()).getSeconds();

        if (secondsSinceActivity > awayThreshold) {
            return User.UserStatus.AWAY;
        }
        return User.UserStatus.ONLINE;
    }

    @Transactional
    public boolean isOnline(Long userId) {
        String key = PRESENCE_PREFIX + userId;
        return Boolean.TRUE.equals(redisTemplate.hasKey(key));
    }

    public User.UserStatus getStatus(Long userId) {
        if (!isOnline(userId)) {
            return User.UserStatus.OFFLINE;
        }
        return determineStatus(userId, false);
    }

    /**
     * Reconciles every user the database lists as not OFFLINE with Redis: no presence key (no heartbeat for
     * {@code timeout} seconds) means OFFLINE, otherwise ONLINE/AWAY from the last activity. Driven by the
     * database rather than KEYS presence:*, because an expired key is simply gone from Redis and a key scan
     * would never see those users.
     */
    @Scheduled(fixedRateString = "${app.presence.heartbeat-interval-seconds:30}000")
    @SchedulerLock(name = "presence-sweep", lockAtMostFor = "PT25S")
    public void checkStalePresences() {
        long afterId = 0L;
        for (int chunk = 0; chunk < MAX_SWEEP_CHUNKS; chunk++) {
            List<Long> userIds = userRepository.findIdsWithStatusNotAfter(
                    User.UserStatus.OFFLINE, afterId, PageRequest.of(0, SWEEP_CHUNK_SIZE));
            if (userIds.isEmpty()) {
                break;
            }
            for (Long userId : userIds) {
                try {
                    reconcilePresence(userId);
                } catch (Exception e) {
                    log.warn("[Presence] Sweep failed for user {}: {}", userId, e.getMessage(), e);
                }
            }
            if (userIds.size() < SWEEP_CHUNK_SIZE) {
                break;
            }
            afterId = userIds.get(userIds.size() - 1);
        }
    }

    private void reconcilePresence(Long userId) {
        User user = userService.findById(userId);
        User.UserStatus stored = user.getStatus();

        if (!Boolean.TRUE.equals(redisTemplate.hasKey(PRESENCE_PREFIX + userId))) {
            log.info("[Presence] User {} has no heartbeat for {}s, marking offline", user.getUsername(), timeout);
            redisTemplate.delete(SESSION_PREFIX + userId);
            redisTemplate.delete(ACTIVITY_PREFIX + userId);
            userService.updateStatusDirect(user.getKeycloakId(), User.UserStatus.OFFLINE);
            broadcastPresenceChange(userId, User.UserStatus.OFFLINE);
            return;
        }

        User.UserStatus calculated = determineStatus(userId, false);
        if (stored != calculated) {
            log.info("[Presence] User {} auto-transitioning: {} -> {}", user.getUsername(), stored, calculated);
            userService.updateStatusDirect(user.getKeycloakId(), calculated);
            broadcastPresenceChange(userId, calculated);
        }
    }

    /**
     * Broadcast presence change to all contacts of the user (scoped broadcasting).
     * Instead of sending to all connected users, only sends to users who can see this user
     * (friends and room members).
     *
     * Respects user's privacy setting: if showOnlineStatus is false, always broadcasts as OFFLINE.
     */
    private void broadcastPresenceChange(Long userId, User.UserStatus status) {
        log.info("[Presence] Broadcasting status change for userId={}, status={}", userId, status);

        // Check user's privacy setting - if showOnlineStatus is false, always appear as OFFLINE
        Boolean showOnlineStatus = userSettingsRepository.findShowOnlineStatusByUserId(userId)
                .orElse(true); // Default to true if no settings exist

        User.UserStatus effectiveStatus = status;
        if (!showOnlineStatus && status != User.UserStatus.OFFLINE) {
            log.info("[Presence] User {} has hidden online status, masking {} as OFFLINE", userId, status);
            effectiveStatus = User.UserStatus.OFFLINE;
        }

        PresenceChanged data = new PresenceChanged(userId, effectiveStatus, Instant.now());
        WebSocketMessage message = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.PRESENCE_CHANGED)
                .timestamp(Instant.now())
                .data(data)
                .build();

        // Get all contacts who should receive this presence update
        Set<Long> contacts = contactCacheService.getUserContacts(userId);
        log.info("[Presence] Found {} contacts for user {}", contacts.size(), userId);

        if (contacts.isEmpty()) {
            log.info("[Presence] No contacts to notify for user {} presence change", userId);
            return;
        }

        // Get keycloakIds for all contacts (used as principal name in WebSocket)
        List<String> keycloakIds = userRepository.findKeycloakIdsByUserIds(contacts);
        log.info("[Presence] Found {} keycloakIds for contacts: {}", keycloakIds.size(), keycloakIds);

        if (keycloakIds.isEmpty()) {
            log.warn("[Presence] No keycloakIds found for contacts of user {}", userId);
            return;
        }

        // Send to each contact's user-specific queue using their keycloakId as the principal
        for (String keycloakId : keycloakIds) {
            log.info("[Presence] Sending to user destination: /user/{}/queue/presence", keycloakId);
            messagingTemplate.convertAndSendToUser(
                    keycloakId,
                    "/queue/presence",
                    message
            );
        }

        log.info("[Presence] Broadcasted presence change to {} contacts: userId={}, effectiveStatus={} (actual={})",
                keycloakIds.size(), userId, effectiveStatus, status);
    }

    public record PresenceChanged(Long userId, User.UserStatus status, Instant timestamp) {}

    /**
     * Called when user's showOnlineStatus privacy setting changes.
     * Broadcasts the appropriate presence status to all contacts.
     *
     * @param keycloakId User's Keycloak ID
     * @param showOnlineStatus The new value of the privacy setting
     */
    @Transactional
    public void onShowOnlineStatusChanged(String keycloakId, boolean showOnlineStatus) {
        User user = userService.findByKeycloakId(keycloakId);
        Long userId = user.getId();

        // Determine what status to broadcast
        User.UserStatus statusToBroadcast;
        if (showOnlineStatus) {
            // User wants to show their real status now
            statusToBroadcast = user.getStatus();
            log.info("[Presence] User {} enabled online status visibility, broadcasting real status: {}",
                    user.getUsername(), statusToBroadcast);
        } else {
            // User wants to hide their status - broadcast as OFFLINE
            statusToBroadcast = User.UserStatus.OFFLINE;
            log.info("[Presence] User {} disabled online status visibility, broadcasting as OFFLINE",
                    user.getUsername());
        }

        // Broadcast the change to all contacts
        broadcastPresenceChangeDirectly(userId, statusToBroadcast);
    }

    /**
     * Broadcast presence change directly without checking privacy settings.
     * Used when privacy setting itself changes and we already know what to broadcast.
     */
    private void broadcastPresenceChangeDirectly(Long userId, User.UserStatus status) {
        log.info("[Presence] Broadcasting direct status change for userId={}, status={}", userId, status);

        PresenceChanged data = new PresenceChanged(userId, status, Instant.now());
        WebSocketMessage message = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.PRESENCE_CHANGED)
                .timestamp(Instant.now())
                .data(data)
                .build();

        // Get all contacts who should receive this presence update
        Set<Long> contacts = contactCacheService.getUserContacts(userId);
        log.info("[Presence] Found {} contacts for user {}", contacts.size(), userId);

        if (contacts.isEmpty()) {
            log.info("[Presence] No contacts to notify for user {} presence change", userId);
            return;
        }

        // Get keycloakIds for all contacts
        List<String> keycloakIds = userRepository.findKeycloakIdsByUserIds(contacts);

        if (keycloakIds.isEmpty()) {
            log.warn("[Presence] No keycloakIds found for contacts of user {}", userId);
            return;
        }

        // Send to each contact's user-specific queue
        for (String keycloakId : keycloakIds) {
            messagingTemplate.convertAndSendToUser(
                    keycloakId,
                    "/queue/presence",
                    message
            );
        }

        log.info("[Presence] Broadcasted presence change to {} contacts: userId={}, status={}",
                keycloakIds.size(), userId, status);
    }
}
