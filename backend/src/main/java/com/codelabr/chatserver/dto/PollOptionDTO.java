package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.PollOption;
import lombok.*;

import java.util.List;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PollOptionDTO {
    private Long id;
    private String text;
    private Integer displayOrder;
    private Integer voteCount;
    private List<UserDTO> voters; // Only populated if poll is not anonymous

    public static PollOptionDTO fromEntity(PollOption option, boolean isAnonymous) {
        return PollOptionDTO.builder()
                .id(option.getId())
                .text(option.getText())
                .displayOrder(option.getDisplayOrder())
                .voteCount(option.getVoteCount())
                .voters(isAnonymous ? null : option.getVotes().stream()
                        .map(vote -> UserDTO.fromEntity(vote.getUser()))
                        .collect(Collectors.toList()))
                .build();
    }
}
