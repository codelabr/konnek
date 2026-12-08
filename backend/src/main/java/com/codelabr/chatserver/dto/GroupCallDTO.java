package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.GroupCall;
import com.codelabr.chatserver.domain.GroupCallParticipant;
import lombok.*;

import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GroupCallDTO {
    private Long id;
    private Long roomId;
    private UserDTO startedBy;
    private GroupCall.CallType type;
    private GroupCall.GroupCallStatus status;
    private String livekitRoomName;
    private Instant createdAt;
    private Instant activeAt;
    private Instant endedAt;
    private List<GroupCallParticipantDTO> participants;

    // LiveKit connection info (only included when joining a call)
    private String livekitToken;
    private String livekitWsUrl;

    public static GroupCallDTO fromEntity(GroupCall call) {
        return fromEntity(call, null, null);
    }

    public static GroupCallDTO fromEntity(GroupCall call, String livekitToken, String livekitWsUrl) {
        List<GroupCallParticipantDTO> participantDTOs = null;
        if (call.getParticipants() != null) {
            participantDTOs = call.getParticipants().stream()
                    .map(GroupCallParticipantDTO::fromEntity)
                    .collect(Collectors.toList());
        }

        return GroupCallDTO.builder()
                .id(call.getId())
                .roomId(call.getRoom().getId())
                .startedBy(UserDTO.fromEntity(call.getStartedBy()))
                .type(call.getType())
                .status(call.getStatus())
                .livekitRoomName(call.getLivekitRoomName())
                .createdAt(call.getCreatedAt())
                .activeAt(call.getActiveAt())
                .endedAt(call.getEndedAt())
                .participants(participantDTOs)
                .livekitToken(livekitToken)
                .livekitWsUrl(livekitWsUrl)
                .build();
    }

    /**
     * Create a DTO with only active participants (JOINED status)
     */
    public static GroupCallDTO withActiveParticipants(GroupCall call) {
        List<GroupCallParticipantDTO> activeParticipants = null;
        if (call.getParticipants() != null) {
            activeParticipants = call.getParticipants().stream()
                    .filter(p -> p.getStatus() == GroupCallParticipant.ParticipantStatus.JOINED)
                    .map(GroupCallParticipantDTO::fromEntity)
                    .collect(Collectors.toList());
        }

        return GroupCallDTO.builder()
                .id(call.getId())
                .roomId(call.getRoom().getId())
                .startedBy(UserDTO.fromEntity(call.getStartedBy()))
                .type(call.getType())
                .status(call.getStatus())
                .livekitRoomName(call.getLivekitRoomName())
                .createdAt(call.getCreatedAt())
                .activeAt(call.getActiveAt())
                .endedAt(call.getEndedAt())
                .participants(activeParticipants)
                .build();
    }
}
