package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;

/**
 * Summary of one contiguous range of a room's messages, {@code (fromMessageId, toMessageId]}, written by the local
 * LLM and shared by every member who turned summaries on. Segments of a room never overlap.
 */
@Entity
@Table(name = "room_summary_segments",
        uniqueConstraints = @UniqueConstraint(name = "uk_summary_room_to", columnNames = {"room_id", "to_message_id"}),
        indexes = @Index(name = "idx_summary_status", columnList = "status, updated_at"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RoomSummarySegment extends BaseEntity {

    @Column(name = "room_id", nullable = false)
    private Long roomId;

    /** Exclusive lower bound. */
    @Column(nullable = false)
    private Long fromMessageId;

    /** Inclusive upper bound. */
    @Column(nullable = false)
    private Long toMessageId;

    private Instant firstMessageAt;

    private Instant lastMessageAt;

    @Column(nullable = false)
    private Integer messageCount;

    /** The validated model output (overview, topics, decisions, action items, open questions); null while PENDING. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "json")
    private Map<String, Object> content;

    @Column(nullable = false, length = 5)
    private String language;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status;

    @Enumerated(EnumType.STRING)
    @Column(name = "trigger_type", nullable = false)
    private Trigger triggerType;

    @Column(length = 100)
    private String model;

    @Column(length = 20)
    private String promptVersion;

    private Integer inputTokens;

    private Integer outputTokens;

    private Integer durationMs;

    @Column(nullable = false)
    @Builder.Default
    private Integer attempts = 0;

    public enum Status {
        PENDING, READY,
        /** A message in the range was withdrawn or edited: hidden until regenerated. */
        STALE,
        FAILED
    }

    public enum Trigger {
        SCHEDULED, MANUAL, REGENERATE
    }
}
