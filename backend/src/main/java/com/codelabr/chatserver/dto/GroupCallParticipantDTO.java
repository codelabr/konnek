package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.GroupCallParticipant;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GroupCallParticipantDTO {
    private Long id;
    private Long groupCallId;
    private UserDTO user;
    private GroupCallParticipant.ParticipantStatus status;
    private Instant joinedAt;
    private Instant leftAt;
    private Instant createdAt;

    public static GroupCallParticipantDTO fromEntity(GroupCallParticipant participant) {
        return GroupCallParticipantDTO.builder()
                .id(participant.getId())
                .groupCallId(participant.getGroupCall().getId())
                .user(UserDTO.fromEntity(participant.getUser()))
                .status(participant.getStatus())
                .joinedAt(participant.getJoinedAt())
                .leftAt(participant.getLeftAt())
                .createdAt(participant.getCreatedAt())
                .build();
    }
}
