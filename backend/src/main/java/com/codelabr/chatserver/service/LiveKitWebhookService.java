package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.GroupCall;
import com.codelabr.chatserver.domain.GroupCallParticipant;
import com.codelabr.chatserver.repository.GroupCallParticipantRepository;
import com.codelabr.chatserver.repository.GroupCallRepository;
import com.codelabr.chatserver.repository.UserRepository;
import io.livekit.server.WebhookReceiver;
import livekit.LivekitWebhook;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

/**
 * Processes LiveKit webhook events.
 *
 * The primary use case: when a participant's WebRTC connection drops (app killed,
 * network lost, phone died), LiveKit detects this via its internal timeout
 * (departure_timeout, configured at 20s in livekit.yaml) and sends a
 * "participant_left" webhook. We use this to:
 *
 *   1. Mark the GroupCallParticipant as LEFT in the database
 *   2. Broadcast PARTICIPANT_LEFT via STOMP so all clients update
 *   3. Check if the call is now empty → end it automatically
 *
 * This closes the "ghost participant" gap where the backend thinks a user is
 * still JOINED after their app has been closed ungracefully.
 */
@Slf4j
@Service
public class LiveKitWebhookService {

    private final WebhookReceiver webhookReceiver;
    private final GroupCallRepository groupCallRepository;
    private final GroupCallParticipantRepository participantRepository;
    private final UserRepository userRepository;
    private final GroupCallService groupCallService;

    public LiveKitWebhookService(
            @Value("${livekit.api-key}") String apiKey,
            @Value("${livekit.api-secret}") String apiSecret,
            GroupCallRepository groupCallRepository,
            GroupCallParticipantRepository participantRepository,
            UserRepository userRepository,
            GroupCallService groupCallService) {
        this.webhookReceiver = new WebhookReceiver(apiKey, apiSecret);
        this.groupCallRepository = groupCallRepository;
        this.participantRepository = participantRepository;
        this.userRepository = userRepository;
        this.groupCallService = groupCallService;
    }

    /**
     * Process an incoming LiveKit webhook.
     *
     * The handlers lock the call row in READ COMMITTED like GroupCallService does: a webhook usually arrives
     * while the same user's hang-up request is running.
     *
     * @param body       Raw request body (JSON)
     * @param authHeader Authorization header for signature verification
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void processWebhook(String body, String authHeader) {
        // 1. Verify signature and parse the event
        LivekitWebhook.WebhookEvent event;
        try {
            event = webhookReceiver.receive(body, authHeader != null ? authHeader : "");
        } catch (Exception e) {
            log.warn("[LiveKit Webhook] Signature verification failed: {}", e.getMessage());
            return;
        }

        String eventType = event.getEvent();
        String roomName = event.getRoom() != null ? event.getRoom().getName() : "";

        log.info("[LiveKit Webhook] Received event='{}' room='{}' participant='{}'",
                eventType,
                roomName,
                event.getParticipant() != null ? event.getParticipant().getIdentity() : "N/A");

        // 2. Only process group call rooms (prefixed with "groupcall-")
        if (!roomName.startsWith("groupcall-")) {
            // 1:1 call rooms ("call-") are not handled here: CallStateService times them out.
            return;
        }

        // 3. Dispatch based on event type
        switch (eventType) {
            case "participant_left":
                handleParticipantLeft(roomName, event);
                break;
            case "room_finished":
                handleRoomFinished(roomName);
                break;
            default:
                // participant_joined, room_started, track_published, etc. — no action needed
                log.debug("[LiveKit Webhook] Ignoring event '{}' for room '{}'", eventType, roomName);
        }
    }

    /**
     * A participant's WebRTC connection dropped or they left the LiveKit room.
     *
     * If they are still marked as JOINED in our database, this means they
     * disconnected ungracefully (app killed, network lost). We need to:
     *   - Mark them as LEFT
     *   - Notify other participants
     *   - End the call if no one remains
     */
    private void handleParticipantLeft(String roomName, LivekitWebhook.WebhookEvent event) {
        if (event.getParticipant() == null) return;

        String participantIdentity = event.getParticipant().getIdentity();

        // Identity is the user's numeric ID (stringified), set by LiveKitService.generateCallToken()
        Long userId;
        try {
            userId = Long.parseLong(participantIdentity);
        } catch (NumberFormatException e) {
            log.warn("[LiveKit Webhook] Could not parse participant identity '{}' as userId", participantIdentity);
            return;
        }

        // Find the group call by LiveKit room name
        Optional<GroupCall> callOpt = groupCallRepository.findByLivekitRoomNameForUpdate(roomName);
        if (callOpt.isEmpty()) {
            log.warn("[LiveKit Webhook] No group call found for room '{}'", roomName);
            return;
        }

        GroupCall groupCall = callOpt.get();

        // If the call is already ENDED, nothing to do
        if (groupCall.getStatus() == GroupCall.GroupCallStatus.ENDED) {
            log.debug("[LiveKit Webhook] Call {} already ended, ignoring participant_left", groupCall.getId());
            return;
        }

        // Find the participant record
        Optional<GroupCallParticipant> participantOpt =
                participantRepository.findByCallIdAndUserId(groupCall.getId(), userId);
        if (participantOpt.isEmpty()) {
            log.debug("[LiveKit Webhook] No participant record for user {} in call {}", userId, groupCall.getId());
            return;
        }

        GroupCallParticipant participant = participantOpt.get();

        // Only process if they're still JOINED — if already LEFT/DECLINED/etc, skip
        if (participant.getStatus() != GroupCallParticipant.ParticipantStatus.JOINED) {
            log.debug("[LiveKit Webhook] User {} already has status {} in call {}, skipping",
                    userId, participant.getStatus(), groupCall.getId());
            return;
        }

        log.info("[LiveKit Webhook] Marking user {} as LEFT in call {} (ungraceful disconnect)",
                userId, groupCall.getId());

        // Delegate to GroupCallService.leaveGroupCall to reuse the existing logic
        // (mark as LEFT, broadcast PARTICIPANT_LEFT, check if call should end, etc.)
        // We need the user's keycloakId for the service method.
        userRepository.findById(userId).ifPresent(user -> {
            try {
                groupCallService.leaveGroupCall(user.getKeycloakId(), groupCall.getId());
            } catch (Exception e) {
                log.warn("[LiveKit Webhook] leaveGroupCall for user {} failed: {}", userId, e.getMessage());
            }
        });
    }

    /**
     * The LiveKit room itself was destroyed (all participants gone, empty_timeout expired).
     * If our database still thinks the call is active, end it.
     */
    private void handleRoomFinished(String roomName) {
        groupCallRepository.findByLivekitRoomNameForUpdate(roomName).ifPresent(groupCall -> {
            if (groupCall.getStatus() != GroupCall.GroupCallStatus.ENDED) {
                log.info("[LiveKit Webhook] Room '{}' finished but call {} is still {}, ending it",
                        roomName, groupCall.getId(), groupCall.getStatus());

                // End the call internally — marks all remaining participants as LEFT
                // and broadcasts CALL_ENDED.
                // We can't use the public endGroupCall (requires a keycloakId),
                // so we set the status directly.
                groupCall.setStatus(GroupCall.GroupCallStatus.ENDED);
                groupCall.setEndedAt(Instant.now());
                groupCallRepository.save(groupCall);

                // Mark any remaining JOINED participants as LEFT
                var activeParticipants = participantRepository.findActiveParticipants(groupCall.getId());
                for (var p : activeParticipants) {
                    p.setStatus(GroupCallParticipant.ParticipantStatus.LEFT);
                    p.setLeftAt(Instant.now());
                    participantRepository.save(p);
                }

                log.info("[LiveKit Webhook] Call {} ended via room_finished webhook", groupCall.getId());
            }
        });
    }
}
