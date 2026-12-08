package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Poll;
import com.codelabr.chatserver.domain.PollOption;
import com.codelabr.chatserver.domain.PollVote;
import lombok.*;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PollDTO {
    private Long id;
    private Long roomId;
    private Long messageId;
    private UserDTO creator;
    private String question;
    private List<PollOptionDTO> options;
    private Boolean isAnonymous;
    private Instant expiresAt;
    private Instant closedAt;
    private Instant createdAt;
    private Integer totalVotes;
    private Long myVote; // Current user's selected option ID
    private Boolean isActive;

    public static PollDTO fromEntity(Poll poll, Long currentUserId) {
        Long myVoteOptionId = null;

        // Find current user's vote
        for (PollOption option : poll.getOptions()) {
            for (PollVote vote : option.getVotes()) {
                if (vote.getUser().getId().equals(currentUserId)) {
                    myVoteOptionId = option.getId();
                    break;
                }
            }
            if (myVoteOptionId != null) break;
        }

        final Long finalMyVote = myVoteOptionId;

        return PollDTO.builder()
                .id(poll.getId())
                .roomId(poll.getRoom().getId())
                .messageId(poll.getMessage() != null ? poll.getMessage().getId() : null)
                .creator(UserDTO.fromEntity(poll.getCreator()))
                .question(poll.getQuestion())
                .options(poll.getOptions().stream()
                        .sorted(Comparator.comparing(PollOption::getDisplayOrder))
                        .map(opt -> PollOptionDTO.fromEntity(opt, poll.getIsAnonymous()))
                        .collect(Collectors.toList()))
                .isAnonymous(poll.getIsAnonymous())
                .expiresAt(poll.getExpiresAt())
                .closedAt(poll.getClosedAt())
                .createdAt(poll.getCreatedAt())
                .totalVotes(poll.getTotalVotes())
                .myVote(finalMyVote)
                .isActive(poll.isActive())
                .build();
    }
}
