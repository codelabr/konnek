package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.LiveKitWebhookService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * Receives webhook events from the LiveKit server.
 *
 * LiveKit sends events like participant_joined, participant_left, room_started,
 * room_finished, etc. We use participant_left to detect ungraceful disconnects
 * (app killed, network drop) and mark group call participants as LEFT — solving
 * the "ghost participant" problem where the backend thinks a user is still in
 * the call after their app has been closed.
 *
 * The webhook is authenticated via the Authorization header (HMAC-SHA256 of the
 * body signed with the LiveKit API secret). The WebhookReceiver from the
 * LiveKit SDK handles verification.
 *
 * Security: This endpoint is NOT protected by Keycloak OAuth2 because LiveKit
 * sends its own authentication. It must be excluded from the security filter chain.
 */
@Slf4j
@RestController
@RequestMapping("/api/livekit")
@RequiredArgsConstructor
public class LiveKitWebhookController {

    private final LiveKitWebhookService webhookService;

    @PostMapping("/webhook")
    public ResponseEntity<Void> handleWebhook(
            @RequestBody String body,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try {
            webhookService.processWebhook(body, authHeader);
            return ResponseEntity.ok().build();
        } catch (Exception e) {
            log.warn("[LiveKit Webhook] Failed to process webhook: {}", e.getMessage());
            // Return 200 anyway so LiveKit doesn't retry (retries would fail too)
            return ResponseEntity.ok().build();
        }
    }
}
