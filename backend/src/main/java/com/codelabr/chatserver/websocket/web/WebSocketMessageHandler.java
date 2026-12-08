package com.codelabr.chatserver.websocket.web;

import java.security.Principal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.stereotype.Controller;

import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.exception.ChatException;
import com.codelabr.chatserver.service.MessageService;
import com.codelabr.chatserver.service.TypingService;
import com.codelabr.chatserver.websocket.model.SendMessageRequest;
import com.codelabr.chatserver.websocket.model.TypingIndicatorRequest;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Handles STOMP WebSocket messages for web clients.
 * This handler is specific to the STOMP/SockJS implementation for web clients.
 */
@Slf4j
@Controller
@RequiredArgsConstructor
public class WebSocketMessageHandler {

    private final MessageService messageService;
    private final TypingService typingService;
    private final SimpMessagingTemplate messagingTemplate;

    /** Per-user queue for failures of STOMP actions; see {@link #sendError}. */
    static final String ERRORS_QUEUE = "/queue/errors";

    /**
     * Extract keycloakId from principal. WebSocketAuthInterceptor sets the keycloak id as the principal.
     */
    private String extractKeycloakId(Principal principal) {
        if (principal == null) {
            return null;
        }
        if (principal instanceof UsernamePasswordAuthenticationToken auth) {
            Object p = auth.getPrincipal();
            if (p instanceof String keycloakId) {
                return keycloakId;
            }
        }
        return principal.getName();
    }

    @MessageMapping("/message.send")
    public void sendMessage(@Payload SendMessageRequest request, Principal principal) {
        String keycloakId = extractKeycloakId(principal);
        if (keycloakId == null) {
            log.error("[WS-Web] Principal is null - WebSocket not authenticated");
            return;
        }
        try {
            MessageDTO message = messageService.sendMessage(keycloakId, request);
            log.debug("[WS-Web] Message sent: {} in room: {}", message.getId(), request.getRoomId());
        } catch (ChatException e) {
            log.debug("[WS-Web] Message rejected in room {}: {} {}", request.getRoomId(), e.getErrorCode(), e.getMessage());
            sendError(keycloakId, request, e.getStatus(), e.getErrorCode(), e.getMessage());
        } catch (Exception e) {
            log.error("[WS-Web] Error sending message", e);
            sendError(keycloakId, request, HttpStatus.INTERNAL_SERVER_ERROR, "MESSAGE_SEND_FAILED",
                    "The message could not be sent");
        }
    }

    /**
     * Tells every session of the sender that a message was not sent: {@code ERROR} with {clientMessageId, roomId,
     * status, code, message}. A 4xx status means the message will never be accepted as is (no retry).
     */
    private void sendError(String keycloakId, SendMessageRequest request, HttpStatus status, String code,
                           String message) {
        Map<String, Object> data = new HashMap<>();
        data.put("clientMessageId", request != null ? request.getClientMessageId() : null);
        data.put("roomId", request != null ? request.getRoomId() : null);
        data.put("status", status.value());
        data.put("code", code);
        data.put("message", message);
        try {
            messagingTemplate.convertAndSendToUser(keycloakId, ERRORS_QUEUE, WebSocketMessage.builder()
                    .type(WebSocketMessage.MessageType.ERROR)
                    .timestamp(Instant.now())
                    .data(data)
                    .build());
        } catch (RuntimeException e) {
            log.warn("[WS-Web] Could not deliver the send error to the sender: {}", e.getMessage());
        }
    }

    @MessageMapping("/typing.start")
    public void typingStart(@Payload TypingIndicatorRequest request, Principal principal) {
        try {
            String keycloakId = extractKeycloakId(principal);
            if (keycloakId == null) {
                log.error("[WS-Web] Principal is null - WebSocket not authenticated");
                return;
            }

            typingService.startTyping(keycloakId, request.getRoomId());
        } catch (Exception e) {
            log.error("[WS-Web] Error handling typing start", e);
        }
    }

    @MessageMapping("/typing.stop")
    public void typingStop(@Payload TypingIndicatorRequest request, Principal principal) {
        try {
            String keycloakId = extractKeycloakId(principal);
            if (keycloakId == null) {
                log.error("[WS-Web] Principal is null - WebSocket not authenticated");
                return;
            }

            typingService.stopTyping(keycloakId, request.getRoomId());
        } catch (Exception e) {
            log.error("[WS-Web] Error handling typing stop", e);
        }
    }
}
