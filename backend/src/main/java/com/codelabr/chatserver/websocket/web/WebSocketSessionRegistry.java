package com.codelabr.chatserver.websocket.web;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.WebSocketHandlerDecorator;
import org.springframework.web.socket.handler.WebSocketHandlerDecoratorFactory;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Keeps track of open STOMP WebSocket sessions per user so they can be terminated server-side.
 *
 * A socket is authenticated once, at CONNECT; without this, logging out or being disabled by an admin
 * would not stop an already-open socket from receiving and sending messages.
 *
 * Sessions live in the node that holds the socket, so a close request is also published on the Redis channel
 * {@value #CLOSE_CHANNEL}; every node (WebSocketClusterConfig) closes its own sockets for that user.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketSessionRegistry implements WebSocketHandlerDecoratorFactory {

    public static final String CLOSE_CHANNEL = "konnek:ws:close-user";

    private final RedisTemplate<String, String> redisTemplate;

    private final Map<String, WebSocketSession> sessionsById = new ConcurrentHashMap<>();
    private final Map<String, Set<String>> sessionIdsByUser = new ConcurrentHashMap<>();

    @Override
    public WebSocketHandler decorate(WebSocketHandler handler) {
        return new WebSocketHandlerDecorator(handler) {
            @Override
            public void afterConnectionEstablished(WebSocketSession session) throws Exception {
                sessionsById.put(session.getId(), session);
                super.afterConnectionEstablished(session);
            }

            @Override
            public void afterConnectionClosed(WebSocketSession session, CloseStatus closeStatus) throws Exception {
                sessionsById.remove(session.getId());
                sessionIdsByUser.values().forEach(ids -> ids.remove(session.getId()));
                super.afterConnectionClosed(session, closeStatus);
            }
        };
    }

    /** Called by the STOMP interceptor once a session has authenticated as {@code keycloakId}. */
    public void bindUser(String sessionId, String keycloakId) {
        if (sessionId != null && keycloakId != null) {
            sessionIdsByUser.computeIfAbsent(keycloakId, k -> ConcurrentHashMap.newKeySet()).add(sessionId);
        }
    }

    /** Closes every open socket of the user on every node (logout, account disabled). */
    public void closeUserSessions(String keycloakId, String reason) {
        if (keycloakId == null) {
            return;
        }
        closeLocalUserSessions(keycloakId, reason);
        try {
            redisTemplate.convertAndSend(CLOSE_CHANNEL, keycloakId + "\n" + (reason != null ? reason : ""));
        } catch (RuntimeException e) {
            log.warn("[WS-Web] Could not ask other nodes to close sessions of {}: {}", keycloakId, e.getMessage());
        }
    }

    /**
     * Closes the user's sockets once the current transaction commits (immediately without one). Used when the user
     * loses access to a room: SUBSCRIBE is authorized only once, so an open subscription to the room's topic would
     * keep receiving its events. The client reconnects and re-subscribes, and the removed room is then refused.
     */
    public void closeUserSessionsAfterCommit(String keycloakId, String reason) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    closeUserSessions(keycloakId, reason);
                }
            });
        } else {
            closeUserSessions(keycloakId, reason);
        }
    }

    /** Closes the user's sockets held by this node (called locally and from the Redis channel). */
    public void closeLocalUserSessions(String keycloakId, String reason) {
        if (keycloakId == null) {
            return;
        }
        Set<String> sessionIds = sessionIdsByUser.remove(keycloakId);
        if (sessionIds == null || sessionIds.isEmpty()) {
            return;
        }
        for (String sessionId : sessionIds) {
            WebSocketSession session = sessionsById.get(sessionId);
            if (session != null && session.isOpen()) {
                try {
                    session.close(CloseStatus.POLICY_VIOLATION.withReason(reason));
                } catch (IOException e) {
                    log.warn("[WS-Web] Failed to close session {} for {}: {}", sessionId, keycloakId, e.getMessage());
                }
            }
        }
        log.info("[WS-Web] Closed {} WebSocket session(s) for {} ({})", sessionIds.size(), keycloakId, reason);
    }
}
