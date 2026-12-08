package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.UserRoomSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public interface UserRoomSettingsRepository extends JpaRepository<UserRoomSettings, Long> {

    /**
     * Find settings for a specific user and room
     */
    @Query("SELECT urs FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.room.id = :roomId")
    Optional<UserRoomSettings> findByUserIdAndRoomId(@Param("userId") Long userId, @Param("roomId") Long roomId);

    /** The user's settings for many rooms at once (room list), with the classification loaded. */
    @Query("""
            SELECT urs FROM UserRoomSettings urs LEFT JOIN FETCH urs.classification
            WHERE urs.user.id = :userId AND urs.room.id IN :roomIds
            """)
    List<UserRoomSettings> findByUserIdAndRoomIdIn(@Param("userId") Long userId,
                                                   @Param("roomIds") Collection<Long> roomIds);

    /**
     * Find all settings for a user
     */
    @Query("SELECT urs FROM UserRoomSettings urs WHERE urs.user.id = :userId")
    List<UserRoomSettings> findByUserId(@Param("userId") Long userId);

    /**
     * Find all pinned rooms for a user, ordered by pinnedAt
     */
    @Query("SELECT urs FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.isPinned = true ORDER BY urs.pinnedAt ASC")
    List<UserRoomSettings> findPinnedByUserId(@Param("userId") Long userId);

    /**
     * Find all rooms with a specific classification for a user
     */
    @Query("SELECT urs FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.classification.id = :classificationId")
    List<UserRoomSettings> findByUserIdAndClassificationId(@Param("userId") Long userId, @Param("classificationId") Long classificationId);

    /**
     * Find all manually unread rooms for a user
     */
    @Query("SELECT urs FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.isManuallyUnread = true")
    List<UserRoomSettings> findManuallyUnreadByUserId(@Param("userId") Long userId);

    /**
     * Find all deleted (hidden) rooms for a user
     */
    @Query("SELECT urs FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.isDeleted = true")
    List<UserRoomSettings> findDeletedByUserId(@Param("userId") Long userId);

    /**
     * Get room IDs that are deleted for a user
     */
    @Query("SELECT urs.room.id FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.isDeleted = true")
    Set<Long> findDeletedRoomIdsByUserId(@Param("userId") Long userId);

    /**
     * Get room IDs that are pinned for a user
     */
    @Query("SELECT urs.room.id FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.isPinned = true")
    Set<Long> findPinnedRoomIdsByUserId(@Param("userId") Long userId);

    /**
     * Count pinned rooms for a user
     */
    @Query("SELECT COUNT(urs) FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.isPinned = true")
    long countPinnedByUserId(@Param("userId") Long userId);

    /**
     * Check if a room is pinned for a user
     */
    @Query("SELECT CASE WHEN COUNT(urs) > 0 THEN true ELSE false END FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.room.id = :roomId AND urs.isPinned = true")
    boolean isRoomPinnedForUser(@Param("userId") Long userId, @Param("roomId") Long roomId);

    /**
     * Check if a room is deleted for a user
     */
    @Query("SELECT CASE WHEN COUNT(urs) > 0 THEN true ELSE false END FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.room.id = :roomId AND urs.isDeleted = true")
    boolean isRoomDeletedForUser(@Param("userId") Long userId, @Param("roomId") Long roomId);

    /**
     * Find deleted rooms that should be restored (new messages since deletion)
     */
    @Query("SELECT urs FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.isDeleted = true AND urs.deletedAtMessageId IS NOT NULL")
    List<UserRoomSettings> findDeletedRoomsToCheck(@Param("userId") Long userId);

    /**
     * Delete all settings for a room (for room deletion)
     */
    @Modifying
    @Query("DELETE FROM UserRoomSettings urs WHERE urs.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);

    /**
     * Get the historyDeletedAtMessageId for a user and room
     * Returns null if not set or no settings exist
     */
    @Query("SELECT urs.historyDeletedAtMessageId FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.room.id = :roomId")
    Long getHistoryDeletedAtMessageId(@Param("userId") Long userId, @Param("roomId") Long roomId);

    // ====== Read watermarks ======

    @Query("SELECT urs.lastReadMessageId FROM UserRoomSettings urs WHERE urs.user.id = :userId AND urs.room.id = :roomId")
    Long getLastReadMessageId(@Param("userId") Long userId, @Param("roomId") Long roomId);

    /**
     * Atomically moves the user's read watermark forward (never backwards), creating the settings row if needed.
     * GREATEST makes concurrent calls (several tabs, batched receipts) safe without optimistic locking.
     */
    @Modifying
    @Query(value = """
            INSERT INTO user_room_settings
                (user_id, room_id, last_read_message_id, is_pinned, is_manually_unread, is_muted, is_deleted,
                 created_at, updated_at, version)
            VALUES (:userId, :roomId, :messageId, b'0', b'0', b'0', b'0', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 0)
            ON DUPLICATE KEY UPDATE
                last_read_message_id = GREATEST(COALESCE(last_read_message_id, 0), VALUES(last_read_message_id))
            """, nativeQuery = true)
    void advanceLastRead(@Param("userId") Long userId, @Param("roomId") Long roomId, @Param("messageId") Long messageId);

    /** [userId, lastReadMessageId] of the room's current members that have read anything. */
    @Query(value = """
            SELECT urs.user_id, urs.last_read_message_id
            FROM user_room_settings urs
            JOIN room_participants rp ON rp.room_id = urs.room_id AND rp.user_id = urs.user_id
            WHERE urs.room_id = :roomId AND urs.last_read_message_id IS NOT NULL
            """, nativeQuery = true)
    List<Object[]> findReadWatermarks(@Param("roomId") Long roomId);
}
