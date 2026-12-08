package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Represents a SIP call log entry.
 * Tracks calls made to/from external phone numbers via SIP.
 */
@Entity
@Table(name = "sip_call_logs", indexes = {
    @Index(name = "idx_sip_call_user", columnList = "user_id"),
    @Index(name = "idx_sip_call_phone", columnList = "phoneNumber"),
    @Index(name = "idx_sip_call_direction", columnList = "direction"),
    @Index(name = "idx_sip_call_status", columnList = "status"),
    @Index(name = "idx_sip_call_started_at", columnList = "startedAt")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SipCallLog extends BaseEntity {

    /**
     * The user who made or received the call
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    /**
     * The phone number called or calling from
     */
    @Column(nullable = false)
    private String phoneNumber;

    /**
     * Reference to external contact if the phone number is saved
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "contact_id")
    private ExternalContact contact;

    /**
     * Snapshot of the contact name at the time of the call
     * (in case contact is later deleted or renamed)
     */
    private String contactName;

    /**
     * Call direction: INBOUND or OUTBOUND
     */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CallDirection direction;

    /**
     * Call status
     */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private CallStatus status = CallStatus.INITIATING;

    /**
     * When the call started (connected)
     */
    private Instant startedAt;

    /**
     * When the call ended
     */
    private Instant endedAt;

    /**
     * Duration of the call in seconds
     */
    private Long durationSeconds;

    /**
     * Soft delete - when user deleted this log entry from their view
     */
    private Instant deletedAt;

    /**
     * Reference to the system message created for this call (for deletion coordination)
     */
    @Column(name = "system_message_id")
    private Long systemMessageId;

    /**
     * The user matched by phone number (if the phone belongs to a user in the system).
     * This enables two-way visibility in DIRECT chat rooms.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "matched_user_id")
    private User matchedUser;

    /**
     * The DIRECT room where the system message was created (if matched)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id")
    private Room room;

    /**
     * Call direction enum
     */
    public enum CallDirection {
        INBOUND,    // Incoming call from external number
        OUTBOUND    // Outgoing call to external number
    }

    /**
     * Call status enum
     */
    public enum CallStatus {
        INITIATING,     // Call is being set up
        RINGING,        // Ringing on the other end
        CONNECTING,     // Call is being connected
        ACTIVE,         // Call is in progress
        ENDED,          // Call ended normally
        MISSED,         // Incoming call was not answered
        DECLINED,       // Call was declined
        FAILED,         // Technical failure
        BUSY,           // Line was busy
        NO_ANSWER       // No answer (timeout)
    }
}
