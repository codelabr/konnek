package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Call;
import com.codelabr.chatserver.domain.User;
import io.livekit.server.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;

@Slf4j
@Service
public class LiveKitService {

    @Value("${livekit.api-key}")
    private String apiKey;

    @Value("${livekit.api-secret}")
    private String apiSecret;

    @Value("${livekit.ws-url}")
    private String wsUrl;

    // Token validity duration
    private static final Duration TOKEN_VALIDITY = Duration.ofHours(24);

    /**
     * Get the LiveKit WebSocket URL
     */
    public String getWsUrl() {
        return wsUrl;
    }

    /**
     * Generate a unique LiveKit room name for a call
     */
    public String generateCallRoomName(Long callId) {
        return "call-" + callId + "-" + System.currentTimeMillis();
    }

    /**
     * Generate a LiveKit access token for a user joining a call
     *
     * @param livekitRoomName The LiveKit room name
     * @param user The user joining the call
     * @param callType The type of call (AUDIO or VIDEO)
     * @param canPublishVideo Whether the user can publish video
     * @param canPublishAudio Whether the user can publish audio
     * @return The JWT token for connecting to LiveKit
     */
    public String generateCallToken(String livekitRoomName, User user, Call.CallType callType,
                                    boolean canPublishVideo, boolean canPublishAudio) {
        AccessToken token = new AccessToken(apiKey, apiSecret);

        // Set participant identity (unique identifier)
        token.setIdentity(String.valueOf(user.getId()));

        // Set participant name (display name)
        token.setName(user.getDisplayName());

        // Set metadata with avatar URL for client-side display
        String avatarUrl = user.getAvatarUrl() != null ? user.getAvatarUrl() : "";
        token.setMetadata("{\"avatarUrl\":\"" + avatarUrl.replace("\"", "\\\"") + "\"}");

        // Set token validity. The LiveKit Java SDK's AccessToken.setTtl() expects
        // MILLISECONDS, NOT seconds. Passing seconds here causes tokens to expire
        // in ~86 seconds instead of 24 hours, which makes the LiveKit signaling
        // WebSocket close mid-call with code 1006.
        token.setTtl(TOKEN_VALIDITY.toMillis());

        // Add room grants with appropriate permissions
        token.addGrants(
            new RoomJoin(true),
            new RoomName(livekitRoomName),
            new CanPublish(canPublishAudio || canPublishVideo),
            new CanSubscribe(true),
            new CanPublishData(true)  // For data messages like screen share requests
        );

        String jwt = token.toJwt();
        log.info("Generated LiveKit token for user {} (id={}) in room {}, callType={}, canVideo={}, canAudio={}",
                user.getDisplayName(), user.getId(), livekitRoomName, callType, canPublishVideo, canPublishAudio);

        return jwt;
    }

    /**
     * Generate a token for rejoining a call (e.g., after page refresh)
     */
    public String generateRejoinToken(String livekitRoomName, User user) {
        return generateCallToken(livekitRoomName, user, Call.CallType.VIDEO, true, true);
    }
}
