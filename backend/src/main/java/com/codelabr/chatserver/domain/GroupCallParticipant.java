package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "group_call_participants",
    indexes = {
        @Index(name = "idx_gcp_call", columnList = "group_call_id"),
        @Index(name = "idx_gcp_user", columnList = "user_id"),
        @Index(name = "idx_gcp_status", columnList = "status")
    },
    uniqueConstraints = {
        @UniqueConstraint(columnNames = {"group_call_id", "user_id"})
    }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupCallParticipant extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_call_id", nullable = false)
    private GroupCall groupCall;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private ParticipantStatus status = ParticipantStatus.RINGING;

    // When the user joined the call
    private Instant joinedAt;

    // When the user left the call
    private Instant leftAt;

    public enum ParticipantStatus {
        RINGING,    // Being notified of incoming call
        JOINED,     // Currently in the call
        LEFT,       // Left the call
        DECLINED,   // Declined the incoming call
        MISSED      // Didn't answer within ring timeout
    }
}
