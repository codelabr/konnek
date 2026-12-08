package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * UserRoomSettings - Stores per-user settings for each room/conversation.
 * This includes pinning, classification, manual unread status, and soft deletion.
 */
@Entity
@Table(name = "user_room_settings", indexes = {
    @Index(name = "idx_room_settings_user_id", columnList = "user_id"),
    @Index(name = "idx_room_settings_room_id", columnList = "room_id"),
    @Index(name = "idx_room_settings_user_room", columnList = "user_id, room_id", unique = true),
    @Index(name = "idx_room_settings_pinned", columnList = "user_id, isPinned, pinnedAt"),
    @Index(name = "idx_room_settings_deleted", columnList = "user_id, isDeleted")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserRoomSettings extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = false)
    private Room room;

    // --- Pinning ---
    @Column(nullable = false)
    @Builder.Default
    private Boolean isPinned = false;

    private Instant pinnedAt;

    // --- Classification ---
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "classification_id")
    private UserClassification classification;

    // --- Read/Unread ---
    /**
     * When true, the conversation is manually marked as unread by the user.
     * This is different from having actual unread messages.
     */
    @Column(nullable = false)
    @Builder.Default
    private Boolean isManuallyUnread = false;

    // --- Mute ---
    /**
     * When true, notifications are muted for this conversation.
     * The user still receives messages but no push/sound notifications.
     */
    @Column(nullable = false)
    @Builder.Default
    private Boolean isMuted = false;

    private Instant mutedAt;

    // --- Soft Delete ---
    /**
     * When true, the conversation is hidden from this user's view.
     * It will reappear when a new message arrives.
     */
    @Column(nullable = false)
    @Builder.Default
    private Boolean isDeleted = false;

    private Instant deletedAt;

    /**
     * The ID of the last message at the time of deletion.
     * Used to determine if new messages have arrived since deletion.
     */
    private Long deletedAtMessageId;

    // --- History Deletion ---
    /**
     * The ID of the last message at the time of history deletion.
     * Messages with ID <= this value are hidden from the user.
     * Unlike isDeleted, the room remains visible.
     */
    private Long historyDeletedAtMessageId;

    /**
     * Read watermark: the newest message this user has read in this room (everything up to and including
     * it counts as read). Replaces one read-receipt row per message per reader.
     * Written only by an atomic native upsert (UserRoomSettingsRepository.advanceLastRead) so a regular JPA
     * save of these settings can never move it backwards.
     */
    @Column(name = "last_read_message_id", insertable = false, updatable = false)
    private Long lastReadMessageId;

    private Instant historyDeletedAt;
}
