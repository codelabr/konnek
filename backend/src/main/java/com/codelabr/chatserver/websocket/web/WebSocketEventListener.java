package com.codelabr.chatserver.websocket.web;

import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import com.codelabr.chatserver.service.PresenceService;
import com.codelabr.chatserver.service.TypingService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Handles WebSocket session lifecycle events for presence management.
 * This handler is specific to the STOMP/SockJS implementation for web clients.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketEventListener {

    private final PresenceService presenceService;
    private final TypingService typingService;

    @EventListener
    public void handleWebSocketConnectListener(SessionConnectedEvent event) {
        StompHeaderAccessor headerAccessor = StompHeaderAccessor.wrap(event.getMessage());
        String sessionId = headerAccessor.getSessionId();

        java.security.Principal user = event.getUser();
        log.info("[WS-Web] CONNECT event received: sessionId={}, eventUser={}, headerUser={}",
                sessionId, user, headerAccessor.getUser());

        try {
            String keycloakId = null;

            if (user instanceof UsernamePasswordAuthenticationToken auth) {
                if (auth.getPrincipal() instanceof String principalStr) {
                    keycloakId = principalStr;
                } else if (auth.getCredentials() instanceof Jwt jwt) {
                    keycloakId = jwt.getSubject();
                }
            }

            if (keycloakId == null) {
                keycloakId = extractKeycloakId(headerAccessor);
            }

            log.info("[WS-Web] Extracted keycloakId={} from CONNECT event", keycloakId);

            if (keycloakId != null) {
                presenceService.updatePresence(keycloakId, sessionId, true);
                log.info("[WS-Web] WebSocket connected and presence updated: sessionId={}, keycloakId={}", sessionId, keycloakId);
            } else {
                log.warn("[WS-Web] Could not extract keycloakId from session, eventUser={}, headerUser={}",
                        user, headerAccessor.getUser());
            }
        } catch (Exception e) {
            log.error("[WS-Web] Error handling WebSocket connect: {}", e.getMessage(), e);
        }
    }

    @EventListener
    public void handleWebSocketDisconnectListener(SessionDisconnectEvent event) {
        StompHeaderAccessor headerAccessor = StompHeaderAccessor.wrap(event.getMessage());
        String sessionId = headerAccessor.getSessionId();

        java.security.Principal user = event.getUser();
        log.info("[WS-Web] DISCONNECT event received: sessionId={}, eventUser={}, headerUser={}",
                sessionId, user, headerAccessor.getUser());

        try {
            String keycloakId = null;

            if (user instanceof UsernamePasswordAuthenticationToken auth) {
                if (auth.getPrincipal() instanceof String principalStr) {
                    keycloakId = principalStr;
                } else if (auth.getCredentials() instanceof Jwt jwt) {
                    keycloakId = jwt.getSubject();
                }
            }

            if (keycloakId == null) {
                keycloakId = extractKeycloakId(headerAccessor);
            }

            log.info("[WS-Web] Extracted keycloakId={} from DISCONNECT event", keycloakId);

            if (keycloakId != null) {
                presenceService.removeSession(keycloakId, sessionId);
                typingService.cleanupUserTyping(keycloakId);
                log.info("[WS-Web] WebSocket disconnected and session removed: sessionId={}, keycloakId={}", sessionId, keycloakId);
            } else {
                log.warn("[WS-Web] Could not extract keycloakId on disconnect, eventUser={}, headerUser={}",
                        user, headerAccessor.getUser());
            }
        } catch (Exception e) {
            log.error("[WS-Web] Error handling WebSocket disconnect: {}", e.getMessage(), e);
        }
    }

    private String extractKeycloakId(StompHeaderAccessor headerAccessor) {
        if (headerAccessor.getUser() instanceof UsernamePasswordAuthenticationToken auth) {
            if (auth.getPrincipal() instanceof String keycloakId) {
                return keycloakId;
            }
            if (auth.getCredentials() instanceof Jwt jwt) {
                return jwt.getSubject();
            }
        }
        return null;
    }
}
