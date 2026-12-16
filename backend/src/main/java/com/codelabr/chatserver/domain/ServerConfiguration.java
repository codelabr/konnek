package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;

/** Singleton row (lowest id) holding the server settings an admin can change at runtime. */
@Entity
@Table(name = "server_configuration")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ServerConfiguration {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Product name shown by both web apps (document title, admin sidebar, notification titles). */
    @Column(nullable = false)
    private String serverName;

    // Chat limits
    @Column(nullable = false)
    private Long maxFileUploadSizeMB;

    @Column(nullable = false)
    private Integer maxMessageLength;

    @Column(nullable = false)
    private Integer maxRoomMembers;

    @Column(nullable = false)
    private Integer maxRoomsPerUser;

    /** Messages older than this are deleted by the retention job; 0 keeps messages forever. */
    @Column(nullable = false)
    private Integer messageRetentionDays;

    @Column(nullable = false)
    @Builder.Default
    private Integer messageEditTimeLimitMinutes = 60;

    @Column(nullable = false)
    @Builder.Default
    private Integer messageWithdrawTimeLimitMinutes = 60;

    /** When true, the daily maintenance job archives group rooms and channels idle for inactiveThresholdDays. */
    @Column(nullable = false)
    private Boolean autoArchiveInactiveRooms;

    @Column(nullable = false)
    private Integer inactiveThresholdDays;

    // Room summaries (local LLM); also needs LLM_BASE_URL
    @Column(nullable = false)
    @Builder.Default
    private Boolean summaryEnabled = false;

    /** Minimum time between two summaries of the same room. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryIntervalMinutes = 30;

    /** New messages a room needs before a scheduled summary. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryMinNewMessages = 10;

    /** New messages needed before "Summarize now" does any work. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryManualMinNewMessages = 3;

    /** Larger backlogs are split into several segments. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryMaxMessagesPerSegment = 300;

    /** Rooms queued per planner run. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryMaxRoomsPerRun = 50;

    /** "Summarize now" requests per user and hour; 0 hides the button. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryManualPerHour = 5;

    /** "Summarize now" requests per user and day. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryManualPerDay = 20;

    /** Minimum time between two manual summaries of the same room. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryRoomCooldownMinutes = 5;

    /** Manual jobs waiting at once before new requests get "busy". */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryMaxQueuedManual = 20;

    /** Segments older than this are deleted by the daily job. */
    @Column(nullable = false)
    @Builder.Default
    private Integer summaryRetentionDays = 30;

    /** Language of every summary (SupportedLanguages code). */
    @Column(nullable = false, length = 5)
    @Builder.Default
    private String summaryLanguage = "en";

    @CreationTimestamp
    @Column(updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    private Instant updatedAt;

    @Column(length = 100)
    private String updatedBy;
}
