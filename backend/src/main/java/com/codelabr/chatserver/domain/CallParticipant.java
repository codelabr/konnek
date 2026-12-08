package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Tracks individual participants in a call.
 * Designed to support future group calls where more than 2 participants can join.
 */
@Entity
@Table(name = "call_participants", indexes = {
    @Index(name = "idx_call_participant_call", columnList = "call_id"),
    @Index(name = "idx_call_participant_user", columnList = "user_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CallParticipant extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "call_id", nullable = false)
    private Call call;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private ParticipantRole role = ParticipantRole.PARTICIPANT;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private ParticipantStatus status = ParticipantStatus.INVITED;

    private Instant joinedAt;       // When participant actually joined the call

    private Instant leftAt;         // When participant left the call

    // Media state tracking
    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean audioEnabled = false;

    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean videoEnabled = false;

    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean screenSharing = false;

    public enum ParticipantRole {
        INITIATOR,      // The person who started the call
        PARTICIPANT     // Regular participant
    }

    public enum ParticipantStatus {
        INVITED,        // Invited but not yet responded
        RINGING,        // Being notified of incoming call
        JOINING,        // Accepted, in process of joining
        CONNECTED,      // Active in the call
        RECONNECTING,   // Temporarily disconnected, trying to reconnect
        LEFT,           // Left the call
        DECLINED,       // Declined the invitation
        MISSED,         // Didn't respond to invitation
        KICKED          // Removed from call (for future group calls)
    }
}
