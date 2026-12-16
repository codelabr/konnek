package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/** Summary bookkeeping for one room: the watermark (highest message id covered) and scheduling state. */
@Entity
@Table(name = "room_summary_state",
        uniqueConstraints = @UniqueConstraint(name = "uk_summary_state_room", columnNames = "room_id"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RoomSummaryState extends BaseEntity {

    @Column(name = "room_id", nullable = false)
    private Long roomId;

    @Column(nullable = false)
    @Builder.Default
    private Long lastSummarizedMessageId = 0L;

    /** When the last segment was written, by any trigger; drives the interval and the manual cooldown. */
    private Instant lastRunAt;

    @Column(nullable = false)
    @Builder.Default
    private Integer consecutiveFailures = 0;

    /** The planner skips the room until then after failed attempts. */
    private Instant backoffUntil;
}
