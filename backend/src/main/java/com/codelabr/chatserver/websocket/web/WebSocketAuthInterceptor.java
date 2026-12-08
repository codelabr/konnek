package com.codelabr.chatserver.websocket.web;

import java.security.Principal;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.stereotype.Component;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.service.RoomMembershipService;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.security.RateLimiter;
import com.codelabr.chatserver.service.UserService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * STOMP channel interceptor that authenticates and authorizes every inbound frame from web clients.
 *
 * <ul>
 *   <li>CONNECT requires a valid JWT (Authorization header or the session cookie captured at handshake),
 *       otherwise the connection is refused.</li>
 *   <li>SUBSCRIBE is allowed only to the caller's own queues ({@code /user/queue/...}) and to
 *       {@code /topic/room.{id}[.suffix]} of rooms the caller is a member of, plus the public
 *       {@code /topic/settings} broadcast (SETTINGS_UPDATED with the client settings).</li>
 *   <li>SEND is allowed only to application destinations ({@code /app/...}); clients must never
 *       publish straight to the broker ({@code /topic}, {@code /queue}) or another user's queue.</li>
 * </ul>
 * Unauthorized SUBSCRIBE/SEND frames are dropped (not forwarded) instead of closing the socket, so a
 * client with a stale room list does not get disconnected and fall into a reconnect loop.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketAuthInterceptor implements ChannelInterceptor {

    private static final String APP_PREFIX = "/app/";
    private static final int MAX_SENDS_PER_MINUTE = 300;
    private static final String OWN_QUEUE_PREFIX = "/user/queue/";
    private static final long USER_QUEUE_EXPIRES_MS = 60_000;
    /** Broadcast of client-visible server settings after an admin change; carries nothing user-specific. */
    public static final String SETTINGS_TOPIC = "/topic/settings";
    private static final Pattern ROOM_TOPIC = Pattern.compile("^/topic/room\\.(\\d+)(\\.[A-Za-z0-9_-]+)?$");

    private final JwtDecoder jwtDecoder;
    private final UserService userService;
    private final UserRepository userRepository;
    private final RoomMembershipService roomMembershipService;
    private final WebSocketSessionRegistry sessionRegistry;
    private final RateLimiter rateLimiter;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        return switch (accessor.getCommand()) {
            case CONNECT -> authenticate(accessor, message);
            case SUBSCRIBE -> authorizeSubscribe(accessor, message);
            case SEND -> authorizeSend(accessor, message);
            default -> message;
        };
    }

    private Message<?> authenticate(StompHeaderAccessor accessor, Message<?> message) {
        String token = resolveToken(accessor);
        if (token == null) {
            throw new MessageDeliveryException("Unauthorized: no access token");
        }

        Jwt jwt;
        try {
            jwt = jwtDecoder.decode(token);
        } catch (Exception e) {
            log.warn("[WS-Web] Rejected CONNECT with invalid token: {}", e.getMessage());
            throw new MessageDeliveryException("Unauthorized: invalid access token");
        }

        List<SimpleGrantedAuthority> authorities = List.of();
        Map<String, Object> realmAccess = jwt.getClaim("realm_access");
        if (realmAccess != null && realmAccess.get("roles") instanceof List<?> roles) {
            authorities = roles.stream()
                    .map(role -> new SimpleGrantedAuthority("ROLE_" + String.valueOf(role).toUpperCase()))
                    .collect(Collectors.toList());
        }

        String keycloakId = jwt.getSubject();
        accessor.setUser(new UsernamePasswordAuthenticationToken(keycloakId, jwt, authorities));

        // On a first login the socket can connect before any REST call created the user;
        // provision it here so the CONNECT event's presence update (and SUBSCRIBE checks) find it.
        User user = userService.getOrCreateUser(jwt);
        if (Boolean.FALSE.equals(user.getEnabled())) {
            throw new MessageDeliveryException("Account disabled");
        }
        sessionRegistry.bindUser(accessor.getSessionId(), keycloakId);

        log.debug("[WS-Web] WebSocket authenticated for user: {} (keycloakId: {})",
                jwt.getClaimAsString("preferred_username"), keycloakId);
        return message;
    }

    private Message<?> authorizeSubscribe(StompHeaderAccessor accessor, Message<?> message) {
        String keycloakId = currentKeycloakId(accessor);
        String destination = accessor.getDestination();
        if (keycloakId == null || destination == null) {
            return deny("SUBSCRIBE", destination, keycloakId);
        }

        // Spring resolves /user/queue/** to the caller's own session queues
        if (destination.startsWith(OWN_QUEUE_PREFIX)) {
            // With the RabbitMQ relay each session gets its own queue (notifications-user{session}). It is
            // non-durable and expires once unused for USER_QUEUE_EXPIRES_MS, so queues don't pile up after
            // disconnects. Not auto-delete: an UNSUBSCRIBE would delete the queue at once, and RabbitMQ's STOMP
            // plugin does not re-declare a queue it already declared on that connection, so a re-SUBSCRIBE
            // (client reconnect / re-render) failed with NOT_FOUND and RabbitMQ closed the whole session.
            // The in-memory broker ignores these headers.
            accessor.setNativeHeader("durable", "false");
            accessor.setNativeHeader("auto-delete", "false");
            accessor.setNativeHeader("x-expires", String.valueOf(USER_QUEUE_EXPIRES_MS));
            return message;
        }

        if (SETTINGS_TOPIC.equals(destination)) {
            return message;
        }

        Matcher roomTopic = ROOM_TOPIC.matcher(destination);
        if (roomTopic.matches()) {
            Long roomId = Long.valueOf(roomTopic.group(1));
            boolean member = userRepository.findByKeycloakId(keycloakId)
                    .map(user -> roomMembershipService.isMember(roomId, user.getId()))
                    .orElse(false);
            return member ? message : deny("SUBSCRIBE", destination, keycloakId);
        }

        return deny("SUBSCRIBE", destination, keycloakId);
    }

    private Message<?> authorizeSend(StompHeaderAccessor accessor, Message<?> message) {
        String keycloakId = currentKeycloakId(accessor);
        String destination = accessor.getDestination();
        if (keycloakId == null || destination == null || !destination.startsWith(APP_PREFIX)) {
            return deny("SEND", destination, keycloakId);
        }
        // Flood protection for messages, typing, receipts and call signalling sent over the socket
        if (!rateLimiter.isAllowed("ws:send:" + keycloakId, MAX_SENDS_PER_MINUTE, Duration.ofMinutes(1))) {
            return deny("SEND (rate limited)", destination, keycloakId);
        }
        return message;
    }

    private Message<?> deny(String command, String destination, String keycloakId) {
        log.warn("[WS-Web] Dropped unauthorized {} to {} (keycloakId: {})", command, destination, keycloakId);
        return null;
    }

    private String currentKeycloakId(StompHeaderAccessor accessor) {
        Principal user = accessor.getUser();
        return user != null ? user.getName() : null;
    }

    private String resolveToken(StompHeaderAccessor accessor) {
        String authHeader = accessor.getFirstNativeHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            return authHeader.substring(7);
        }

        Map<String, Object> sessionAttributes = accessor.getSessionAttributes();
        if (sessionAttributes != null
                && sessionAttributes.get(WebSocketCookieHandshakeInterceptor.ACCESS_TOKEN_ATTR) instanceof String token) {
            log.debug("[WS-Web] Using token from WebSocket session (cookie-based auth)");
            return token;
        }
        return null;
    }
}
