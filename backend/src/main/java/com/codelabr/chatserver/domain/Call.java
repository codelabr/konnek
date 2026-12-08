package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "calls", indexes = {
    @Index(name = "idx_call_room", columnList = "room_id"),
    @Index(name = "idx_call_caller", columnList = "caller_id"),
    @Index(name = "idx_call_callee", columnList = "callee_id"),
    @Index(name = "idx_call_status", columnList = "status"),
    @Index(name = "idx_call_started_at", columnList = "startedAt")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Call extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = false)
    private Room room;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "caller_id", nullable = false)
    private User caller;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "callee_id", nullable = false)
    private User callee;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CallType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private CallStatus status = CallStatus.INITIATING;

    @Column(nullable = false, unique = true)
    private String livekitRoomName;

    private Instant startedAt;      // When call was connected (both joined)

    private Instant endedAt;        // When call ended

    private Long durationSeconds;   // Calculated duration of the call

    @Enumerated(EnumType.STRING)
    private CallEndReason endReason;

    // Track if video was enabled during the call (for call history display)
    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean videoEnabled = false;

    // Track if screen sharing was used during the call
    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean screenShareUsed = false;

    // Soft delete tracking - each participant can delete the call from their view
    private Instant deletedByCallerAt;
    private Instant deletedByCalleeAt;

    // Reference to the system message created for this call (for deletion)
    @Column(name = "system_message_id")
    private Long systemMessageId;

    public enum CallType {
        AUDIO,
        VIDEO
    }

    public enum CallStatus {
        INITIATING,     // Call is being set up
        RINGING,        // Callee has been notified
        CONNECTING,     // Callee accepted, connecting to LiveKit
        ACTIVE,         // Call is in progress
        ENDED,          // Call ended normally
        MISSED,         // Callee didn't answer (timeout)
        DECLINED,       // Callee declined the call
        CANCELLED,      // Caller cancelled before callee answered
        FAILED,         // Technical failure
        BUSY            // Callee was busy with another call
    }

    public enum CallEndReason {
        CALLER_ENDED,       // Caller hung up
        CALLEE_ENDED,       // Callee hung up
        CALLER_CANCELLED,   // Caller cancelled before answer
        CALLEE_DECLINED,    // Callee declined
        TIMEOUT,            // No answer within timeout period
        CONNECTION_FAILED,  // Technical issue
        CALLEE_BUSY,        // Callee was in another call
        CALLER_BUSY,        // Caller initiated another call
        RECONNECT_FAILED    // Failed to reconnect after disconnection
    }
}
