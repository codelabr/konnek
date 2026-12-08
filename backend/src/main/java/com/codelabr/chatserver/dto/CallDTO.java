package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Call;
import lombok.*;

import java.time.Instant;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CallDTO {
    private Long id;
    private Long roomId;
    private UserDTO caller;
    private UserDTO callee;
    private Call.CallType type;
    private Call.CallStatus status;
    private String livekitRoomName;
    private Instant createdAt;
    private Instant startedAt;
    private Instant endedAt;
    private Long durationSeconds;
    private Call.CallEndReason endReason;
    private Boolean videoEnabled;
    private Boolean screenShareUsed;
    private List<CallParticipantDTO> participants;

    // LiveKit connection info (only included when joining a call)
    private String livekitToken;
    private String livekitWsUrl;

    public static CallDTO fromEntity(Call call) {
        return fromEntity(call, null, null);
    }

    public static CallDTO fromEntity(Call call, String livekitToken, String livekitWsUrl) {
        return CallDTO.builder()
                .id(call.getId())
                .roomId(call.getRoom().getId())
                .caller(UserDTO.fromEntity(call.getCaller()))
                .callee(UserDTO.fromEntity(call.getCallee()))
                .type(call.getType())
                .status(call.getStatus())
                .livekitRoomName(call.getLivekitRoomName())
                .createdAt(call.getCreatedAt())
                .startedAt(call.getStartedAt())
                .endedAt(call.getEndedAt())
                .durationSeconds(call.getDurationSeconds())
                .endReason(call.getEndReason())
                .videoEnabled(call.getVideoEnabled())
                .screenShareUsed(call.getScreenShareUsed())
                .livekitToken(livekitToken)
                .livekitWsUrl(livekitWsUrl)
                .build();
    }

    /**
     * Create a minimal DTO for call history (without LiveKit connection info)
     */
    public static CallDTO forHistory(Call call) {
        return CallDTO.builder()
                .id(call.getId())
                .roomId(call.getRoom().getId())
                .caller(UserDTO.fromEntity(call.getCaller()))
                .callee(UserDTO.fromEntity(call.getCallee()))
                .type(call.getType())
                .status(call.getStatus())
                .createdAt(call.getCreatedAt())
                .startedAt(call.getStartedAt())
                .endedAt(call.getEndedAt())
                .durationSeconds(call.getDurationSeconds())
                .endReason(call.getEndReason())
                .videoEnabled(call.getVideoEnabled())
                .screenShareUsed(call.getScreenShareUsed())
                .build();
    }
}
