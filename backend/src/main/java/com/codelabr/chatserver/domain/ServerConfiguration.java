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

    @CreationTimestamp
    @Column(updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    private Instant updatedAt;

    @Column(length = 100)
    private String updatedBy;
}
