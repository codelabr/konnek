package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.GroupCall;
import com.codelabr.chatserver.domain.User;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GroupCallEventDTO {
    private GroupCallEventType eventType;
    private Long callId;
    private Long roomId;
    private GroupCall.CallType callType;
    private GroupCall.GroupCallStatus callStatus;
    private UserDTO startedBy;
    private UserDTO participant; // For join/leave events
    private Instant timestamp;

    public enum GroupCallEventType {
        INCOMING_CALL,       // Someone started a call, you're being notified
        CALL_ACTIVE,         // Ringing phase ended, call is now active
        CALL_ENDED,          // Call has ended
        PARTICIPANT_JOINED,  // Someone joined the call
        PARTICIPANT_LEFT,    // Someone left the call
        ALONE_IN_CALL,       // You're the only one left in the call
        ALONE_AFTER_TIMEOUT, // Ring timeout passed and you're alone
        MUTE_REQUEST         // Admin/moderator/creator requested you to mute
    }

    public static GroupCallEventDTO incomingCall(GroupCall call, User startedBy) {
        return GroupCallEventDTO.builder()
                .eventType(GroupCallEventType.INCOMING_CALL)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .startedBy(UserDTO.fromEntity(startedBy))
                .timestamp(Instant.now())
                .build();
    }

    public static GroupCallEventDTO callActive(GroupCall call) {
        return GroupCallEventDTO.builder()
                .eventType(GroupCallEventType.CALL_ACTIVE)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .startedBy(UserDTO.fromEntity(call.getStartedBy()))
                .timestamp(Instant.now())
                .build();
    }

    public static GroupCallEventDTO callEnded(GroupCall call) {
        return GroupCallEventDTO.builder()
                .eventType(GroupCallEventType.CALL_ENDED)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .timestamp(Instant.now())
                .build();
    }

    public static GroupCallEventDTO participantJoined(GroupCall call, User user) {
        return GroupCallEventDTO.builder()
                .eventType(GroupCallEventType.PARTICIPANT_JOINED)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .participant(UserDTO.fromEntity(user))
                .timestamp(Instant.now())
                .build();
    }

    public static GroupCallEventDTO participantLeft(GroupCall call, User user) {
        return GroupCallEventDTO.builder()
                .eventType(GroupCallEventType.PARTICIPANT_LEFT)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .participant(UserDTO.fromEntity(user))
                .timestamp(Instant.now())
                .build();
    }

    public static GroupCallEventDTO aloneInCall(GroupCall call) {
        return GroupCallEventDTO.builder()
                .eventType(GroupCallEventType.ALONE_IN_CALL)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .timestamp(Instant.now())
                .build();
    }

    public static GroupCallEventDTO aloneAfterTimeout(GroupCall call) {
        return GroupCallEventDTO.builder()
                .eventType(GroupCallEventType.ALONE_AFTER_TIMEOUT)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .timestamp(Instant.now())
                .build();
    }

    public static GroupCallEventDTO muteRequest(GroupCall call, User requestedBy) {
        return GroupCallEventDTO.builder()
                .eventType(GroupCallEventType.MUTE_REQUEST)
                .callId(call.getId())
                .roomId(call.getRoom().getId())
                .callType(call.getType())
                .callStatus(call.getStatus())
                .startedBy(UserDTO.fromEntity(requestedBy))
                .timestamp(Instant.now())
                .build();
    }
}
