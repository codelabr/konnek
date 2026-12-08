package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "poll_votes", indexes = {
    @Index(name = "idx_poll_vote_option", columnList = "option_id"),
    @Index(name = "idx_poll_vote_user", columnList = "user_id"),
    @Index(name = "idx_poll_vote_poll", columnList = "poll_id")
}, uniqueConstraints = {
    @UniqueConstraint(name = "uk_poll_vote_user_poll", columnNames = {"poll_id", "user_id"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PollVote extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "poll_id", nullable = false)
    private Poll poll;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "option_id", nullable = false)
    private PollOption option;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false)
    @Builder.Default
    private Instant votedAt = Instant.now();
}
