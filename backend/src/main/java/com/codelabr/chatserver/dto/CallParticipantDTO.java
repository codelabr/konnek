package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.CallParticipant;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CallParticipantDTO {
    private Long id;
    private Long callId;
    private UserDTO user;
    private CallParticipant.ParticipantRole role;
    private CallParticipant.ParticipantStatus status;
    private Instant joinedAt;
    private Instant leftAt;
    private Boolean audioEnabled;
    private Boolean videoEnabled;
    private Boolean screenSharing;

    public static CallParticipantDTO fromEntity(CallParticipant participant) {
        return CallParticipantDTO.builder()
                .id(participant.getId())
                .callId(participant.getCall().getId())
                .user(UserDTO.fromEntity(participant.getUser()))
                .role(participant.getRole())
                .status(participant.getStatus())
                .joinedAt(participant.getJoinedAt())
                .leftAt(participant.getLeftAt())
                .audioEnabled(participant.getAudioEnabled())
                .videoEnabled(participant.getVideoEnabled())
                .screenSharing(participant.getScreenSharing())
                .build();
    }
}
