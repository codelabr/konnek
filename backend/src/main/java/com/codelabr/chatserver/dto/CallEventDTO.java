package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Call;
import lombok.*;

import java.time.Instant;

/**
 * DTO for real-time call events sent via WebSocket
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CallEventDTO {

    private CallEventType eventType;
    private Long callId;
    private Long roomId;
    private Call.CallType callType;
    private Call.CallStatus callStatus;
    private UserDTO caller;
    private UserDTO callee;
    private String livekitRoomName;
    private Instant timestamp;

    // For media events
    private Long userId;
    private Boolean audioEnabled;
    private Boolean videoEnabled;
    private Boolean screenSharing;

    // For connection info (when joining)
    private String livekitToken;
    private String livekitWsUrl;

    // For error/busy events
    private String message;

    // For call end events
    private Call.CallEndReason endReason;
    private Long durationSeconds;

    // For stranger call indicator
    private Boolean isStrangerCall;

    public enum CallEventType {
        // Call lifecycle events
        INCOMING_CALL,          // Sent to callee when someone is calling
        CALL_CANCELLED,         // Caller cancelled before answer
        CALL_ACCEPTED,          // Callee accepted the call
        CALL_DECLINED,          // Callee declined the call
        CALL_CONNECTED,         // Both parties connected to LiveKit
        CALL_ENDED,             // Call ended normally
        CALL_MISSED,            // Call timed out (no answer)
        CALL_FAILED,            // Technical failure
        CALL_BUSY,              // Callee is busy

        // Media events
        AUDIO_TOGGLED,          // Participant muted/unmuted audio
        VIDEO_TOGGLED,          // Participant enabled/disabled video
        SCREEN_SHARE_STARTED,   // Participant started screen sharing
        SCREEN_SHARE_STOPPED,   // Participant stopped screen sharing

        // Video upgrade events
        VIDEO_UPGRADE_REQUEST,  // Request to enable video during audio call
        VIDEO_UPGRADE_ACCEPTED, // Video upgrade request accepted
        VIDEO_UPGRADE_DECLINED, // Video upgrade request declined

        // Connection events
        PARTICIPANT_RECONNECTING,   // Participant is reconnecting
        PARTICIPANT_RECONNECTED,    // Participant reconnected successfully
        RECONNECT_FAILED            // Participant failed to reconnect
    }

    /**
     * Create an incoming call event
     */
    public static CallEventDTO incomingCall(Call call, boolean isStrangerCall) {
        return CallEventDTO.builder()
                .eventType(CallEventType.INCOMING_CALL)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .caller(UserDTO.fromEntity(call.getCaller()))
                .callee(UserDTO.fromEntity(call.getCallee()))
                .livekitRoomName(call.getLivekitRoomName())
                .isStrangerCall(isStrangerCall)
                .timestamp(Instant.now())
                .build();
    }

    /**
     * Create a call status update event
     */
    public static CallEventDTO statusUpdate(Call call, CallEventType eventType) {
        return CallEventDTO.builder()
                .eventType(eventType)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .caller(UserDTO.fromEntity(call.getCaller()))
                .callee(UserDTO.fromEntity(call.getCallee()))
                .timestamp(Instant.now())
                .build();
    }

    /**
     * Create a call end event
     */
    public static CallEventDTO callEnded(Call call) {
        return CallEventDTO.builder()
                .eventType(CallEventType.CALL_ENDED)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .endReason(call.getEndReason())
                .durationSeconds(call.getDurationSeconds())
                .timestamp(Instant.now())
                .build();
    }

    /**
     * Create a busy event
     */
    public static CallEventDTO busy(Long callId, Long roomId, String message) {
        return CallEventDTO.builder()
                .eventType(CallEventType.CALL_BUSY)
                .callId(callId)
                .roomId(roomId)
                .message(message)
                .timestamp(Instant.now())
                .build();
    }

    /**
     * Create a media toggle event
     */
    public static CallEventDTO mediaToggle(Long callId, Long userId, CallEventType eventType,
                                            Boolean audioEnabled, Boolean videoEnabled, Boolean screenSharing) {
        return CallEventDTO.builder()
                .eventType(eventType)
                .callId(callId)
                .userId(userId)
                .audioEnabled(audioEnabled)
                .videoEnabled(videoEnabled)
                .screenSharing(screenSharing)
                .timestamp(Instant.now())
                .build();
    }
}
