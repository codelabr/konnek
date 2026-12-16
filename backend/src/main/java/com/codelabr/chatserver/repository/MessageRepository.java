package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Message;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

@Repository
public interface MessageRepository extends JpaRepository<Message, Long> {

    // Base filter for per-user deletions (used in JPQL queries). A correlated NOT EXISTS lets MySQL probe the
    // (message_id, user_id) unique index per row instead of materialising every deletion of the user (NOT IN):
    // NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)

    @Query("""
            SELECT m FROM Message m
            WHERE m.room.id = :roomId
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            ORDER BY m.timestamp ASC
            """)
    Page<Message> findByRoomId(@Param("roomId") Long roomId, @Param("userId") Long userId, Pageable pageable);

    @Query("SELECT DISTINCT m FROM Message m " +
           "LEFT JOIN FETCH m.sender " +
           "LEFT JOIN FETCH m.room " +
           "LEFT JOIN FETCH m.media " +
           "LEFT JOIN FETCH m.location " +
           "WHERE m.id IN :messageIds")
    List<Message> findByIdInWithFetch(@Param("messageIds") List<Long> messageIds);

    @Query("""
            SELECT m FROM Message m
            WHERE m.thread.id = :threadId
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            ORDER BY m.timestamp ASC
            """)
    List<Message> findThreadReplies(@Param("threadId") Long threadId, @Param("userId") Long userId);

    @Query("""
            SELECT COUNT(m) FROM Message m
            WHERE m.room.id = :roomId
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            """)
    long countByRoomId(@Param("roomId") Long roomId, @Param("userId") Long userId);

    @Query("""
            SELECT m FROM Message m
            WHERE m.room.id = :roomId
            AND m.isPinned = true
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            ORDER BY m.pinnedAt DESC
            """)
    List<Message> findPinnedByRoomId(@Param("roomId") Long roomId, @Param("userId") Long userId);

    @Query("""
            SELECT COUNT(m) FROM Message m
            WHERE m.room.id = :roomId
            AND m.isPinned = true
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            """)
    long countPinnedByRoomId(@Param("roomId") Long roomId, @Param("userId") Long userId);

    @Query("""
            SELECT m FROM Message m
            LEFT JOIN FETCH m.sender
            WHERE m.room.id = :roomId
            AND m.isDeleted = false
            AND m.type != com.codelabr.chatserver.domain.Message.MessageType.SYSTEM
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            AND (:historyDeletedAtMessageId IS NULL OR m.id > :historyDeletedAtMessageId)
            ORDER BY m.timestamp DESC
            """)
    List<Message> findLatestByRoomId(@Param("roomId") Long roomId, @Param("userId") Long userId,
                                     @Param("historyDeletedAtMessageId") Long historyDeletedAtMessageId, Pageable pageable);

    @Query("""
            SELECT COUNT(m) FROM Message m
            WHERE m.room.id = :roomId
            AND m.isDeleted = false
            AND m.type != com.codelabr.chatserver.domain.Message.MessageType.SYSTEM
            AND m.type != com.codelabr.chatserver.domain.Message.MessageType.CALL
            AND m.id > :afterMessageId
            AND m.sender.id != :userId
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            """)
    long countUnreadByRoomIdAndUserId(@Param("roomId") Long roomId, @Param("userId") Long userId,
                                      @Param("afterMessageId") Long afterMessageId);

    /**
     * Which of the given messages the user may see: member of the room, not deleted, not "deleted for me",
     * and not before the point where the user cleared the room history. Used to re-check search-index hits.
     */
    @Query(value = """
            SELECT m.id FROM messages m
            JOIN room_participants rp ON rp.room_id = m.room_id AND rp.user_id = :userId
            LEFT JOIN user_room_settings urs ON urs.room_id = m.room_id AND urs.user_id = :userId
            WHERE m.id IN (:ids)
            AND m.is_deleted = false
            AND (urs.history_deleted_at_message_id IS NULL OR m.id > urs.history_deleted_at_message_id)
            AND NOT EXISTS (SELECT 1 FROM message_user_deletions d WHERE d.message_id = m.id AND d.user_id = :userId)
            """, nativeQuery = true)
    List<Number> findVisibleIdsForUser(@Param("ids") List<Long> ids, @Param("userId") Long userId);

    /**
     * Room-list data for many rooms in one round trip: [room_id, last visible message id, unread count].
     * Same rules as findLatestByRoomId and countUnreadByRoomIdAndUserId, per room: delete-for-me, cleared history
     * and this user's read watermark. Each correlated subquery walks the (room_id, id) index backwards, so the cost
     * grows with the unread messages, not with the room history.
     */
    @Query(value = """
            SELECT r.id,
                   (SELECT m.id FROM messages m
                    WHERE m.room_id = r.id
                      AND m.is_deleted = false
                      AND m.type <> 'SYSTEM'
                      AND m.id > COALESCE(urs.history_deleted_at_message_id, 0)
                      AND NOT EXISTS (SELECT 1 FROM message_user_deletions d
                                      WHERE d.message_id = m.id AND d.user_id = :userId)
                    ORDER BY m.id DESC LIMIT 1) AS last_message_id,
                   (SELECT COUNT(*) FROM messages m
                    WHERE m.room_id = r.id
                      AND m.id > GREATEST(COALESCE(urs.last_read_message_id, 0),
                                          COALESCE(urs.history_deleted_at_message_id, 0))
                      AND m.is_deleted = false
                      AND m.type NOT IN ('SYSTEM', 'CALL')
                      AND m.sender_id <> :userId
                      AND NOT EXISTS (SELECT 1 FROM message_user_deletions d
                                      WHERE d.message_id = m.id AND d.user_id = :userId)) AS unread_count
            FROM rooms r
            LEFT JOIN user_room_settings urs ON urs.room_id = r.id AND urs.user_id = :userId
            WHERE r.id IN (:roomIds)
            """, nativeQuery = true)
    List<Object[]> findRoomListStats(@Param("roomIds") Collection<Long> roomIds, @Param("userId") Long userId);

    @Query("SELECT m FROM Message m LEFT JOIN FETCH m.sender WHERE m.id IN :ids")
    List<Message> findWithSenderByIdIn(@Param("ids") Collection<Long> ids);

    // Read watermark support: newest message id in a room (for "mark room as read")
    @Query("SELECT MAX(m.id) FROM Message m WHERE m.room.id = :roomId")
    Long findMaxIdByRoomId(@Param("roomId") Long roomId);

    // ====== Dashboard aggregates (never load the table into memory) ======

    @Query("SELECT COUNT(m) FROM Message m WHERE m.createdAt > :since")
    long countCreatedAfter(@Param("since") Instant since);

    @Query("SELECT COUNT(DISTINCT m.room.id) FROM Message m WHERE m.createdAt > :since")
    long countRoomsWithMessagesAfter(@Param("since") Instant since);

    @Query("SELECT m FROM Message m JOIN FETCH m.room LEFT JOIN FETCH m.sender WHERE m.createdAt > :since ORDER BY m.createdAt DESC")
    List<Message> findRecentWithRoomAndSender(@Param("since") Instant since, Pageable pageable);

    // Cursor-based pagination: get latest messages (initial load)
    @Query("""
            SELECT m FROM Message m
            WHERE m.room.id = :roomId
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            AND (:historyDeletedAtMessageId IS NULL OR m.id > :historyDeletedAtMessageId)
            ORDER BY m.id DESC
            """)
    List<Message> findLatestMessages(@Param("roomId") Long roomId, @Param("userId") Long userId,
                                     @Param("historyDeletedAtMessageId") Long historyDeletedAtMessageId, Pageable pageable);

    // Cursor-based pagination: get older messages before a cursor
    @Query("""
            SELECT m FROM Message m
            WHERE m.room.id = :roomId
            AND m.id < :cursor
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            AND (:historyDeletedAtMessageId IS NULL OR m.id > :historyDeletedAtMessageId)
            ORDER BY m.id DESC
            """)
    List<Message> findMessagesBefore(@Param("roomId") Long roomId, @Param("cursor") Long cursor, @Param("userId") Long userId,
                                     @Param("historyDeletedAtMessageId") Long historyDeletedAtMessageId, Pageable pageable);

    // Search messages by keyword in room with optional sender and date range filters (MySQL JSON syntax)
    @Query(value = """
            SELECT * FROM messages m
            WHERE m.room_id = :roomId
            AND m.is_deleted = false
            AND m.type IN ('TEXT', 'IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'FILE')
            AND (LOWER(JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.text'))) LIKE LOWER(CONCAT('%', :keyword, '%'))
                 OR LOWER(JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.filename'))) LIKE LOWER(CONCAT('%', :keyword, '%'))
                 OR LOWER(CAST(JSON_EXTRACT(m.content, '$.images[*].filename') AS CHAR)) LIKE LOWER(CONCAT('%', :keyword, '%')))
            AND (:senderId IS NULL OR m.sender_id = :senderId)
            AND (:fromDate IS NULL OR m.timestamp >= :fromDate)
            AND (:toDate IS NULL OR m.timestamp <= :toDate)
            AND NOT EXISTS (SELECT 1 FROM message_user_deletions d WHERE d.message_id = m.id AND d.user_id = :userId)
            ORDER BY m.timestamp DESC LIMIT :limit OFFSET :offset
            """, nativeQuery = true)
    List<Message> searchByKeyword(@Param("roomId") Long roomId, @Param("keyword") String keyword,
                                   @Param("senderId") Long senderId, @Param("fromDate") Instant fromDate,
                                   @Param("toDate") Instant toDate, @Param("userId") Long userId,
                                   @Param("limit") int limit, @Param("offset") int offset);

    // Count search results with optional sender and date range filters
    @Query(value = """
            SELECT COUNT(*) FROM messages m
            WHERE m.room_id = :roomId
            AND m.is_deleted = false
            AND m.type IN ('TEXT', 'IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'FILE')
            AND (LOWER(JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.text'))) LIKE LOWER(CONCAT('%', :keyword, '%'))
                 OR LOWER(JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.filename'))) LIKE LOWER(CONCAT('%', :keyword, '%'))
                 OR LOWER(CAST(JSON_EXTRACT(m.content, '$.images[*].filename') AS CHAR)) LIKE LOWER(CONCAT('%', :keyword, '%')))
            AND (:senderId IS NULL OR m.sender_id = :senderId)
            AND (:fromDate IS NULL OR m.timestamp >= :fromDate)
            AND (:toDate IS NULL OR m.timestamp <= :toDate)
            AND NOT EXISTS (SELECT 1 FROM message_user_deletions d WHERE d.message_id = m.id AND d.user_id = :userId)
            """, nativeQuery = true)
    long countByKeyword(@Param("roomId") Long roomId, @Param("keyword") String keyword,
                         @Param("senderId") Long senderId, @Param("fromDate") Instant fromDate,
                         @Param("toDate") Instant toDate, @Param("userId") Long userId);

    // Get messages around a specific message ID
    @Query("""
            SELECT m FROM Message m
            WHERE m.room.id = :roomId
            AND m.id >= :messageId
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            ORDER BY m.id ASC
            """)
    List<Message> findMessagesFromId(@Param("roomId") Long roomId, @Param("messageId") Long messageId,
                                      @Param("userId") Long userId, Pageable pageable);

    @Query("""
            SELECT m FROM Message m
            WHERE m.room.id = :roomId
            AND m.id < :messageId
            AND m.isDeleted = false
            AND NOT EXISTS (SELECT 1 FROM MessageUserDeletion d WHERE d.message = m AND d.user.id = :userId)
            ORDER BY m.id DESC
            """)
    List<Message> findMessagesBeforeId(@Param("roomId") Long roomId, @Param("messageId") Long messageId,
                                        @Param("userId") Long userId, Pageable pageable);

    // Find room_id for a media by searching message content (for gallery images)
    @Query(value = """
            SELECT DISTINCT m.room_id FROM messages m
            WHERE m.is_deleted = false
            AND (
                JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.mediaId')) = :mediaId
                OR JSON_SEARCH(m.content, 'one', :mediaId, NULL, '$.images[*].mediaId') IS NOT NULL
            )
            LIMIT 1
            """, nativeQuery = true)
    Long findRoomIdByMediaIdInContent(@Param("mediaId") String mediaId);

    // Get the latest non-deleted, non-system message for a room (for broadcast purposes, no user-specific filtering)
    @Query("""
            SELECT m FROM Message m
            LEFT JOIN FETCH m.sender
            WHERE m.room.id = :roomId
            AND m.isDeleted = false
            AND m.type != com.codelabr.chatserver.domain.Message.MessageType.SYSTEM
            ORDER BY m.timestamp DESC
            LIMIT 1
            """)
    Message findLatestMessageByRoomId(@Param("roomId") Long roomId);

    // Get the latest message ID for a room (used for soft delete tracking)
    @Query("""
            SELECT MAX(m.id) FROM Message m
            WHERE m.room.id = :roomId
            AND m.isDeleted = false
            """)
    Long findLastMessageIdInRoom(@Param("roomId") Long roomId);

    // Find messages containing URLs in a room (for shared links feature)
    @Query(value = """
            SELECT * FROM messages m
            WHERE m.room_id = :roomId
            AND m.is_deleted = false
            AND m.type = 'TEXT'
            AND (
                JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.text')) LIKE '%http://%'
                OR JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.text')) LIKE '%https://%'
            )
            AND NOT EXISTS (SELECT 1 FROM message_user_deletions d WHERE d.message_id = m.id AND d.user_id = :userId)
            ORDER BY m.timestamp DESC
            LIMIT :limit OFFSET :offset
            """, nativeQuery = true)
    List<Message> findMessagesWithLinks(@Param("roomId") Long roomId, @Param("userId") Long userId,
                                         @Param("limit") int limit, @Param("offset") int offset);

    // Count messages containing URLs in a room
    @Query(value = """
            SELECT COUNT(*) FROM messages m
            WHERE m.room_id = :roomId
            AND m.is_deleted = false
            AND m.type = 'TEXT'
            AND (
                JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.text')) LIKE '%http://%'
                OR JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.text')) LIKE '%https://%'
            )
            AND NOT EXISTS (SELECT 1 FROM message_user_deletions d WHERE d.message_id = m.id AND d.user_id = :userId)
            """, nativeQuery = true)
    long countMessagesWithLinks(@Param("roomId") Long roomId, @Param("userId") Long userId);

    // Delete all messages in a room (for room deletion)
    @Modifying
    @Query("DELETE FROM Message m WHERE m.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);

    // ====== Analytics aggregation queries ======

    @Query("SELECT COUNT(m) FROM Message m WHERE m.createdAt > :from AND m.createdAt < :to")
    long countMessagesCreatedBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query(value = """
            SELECT DATE(m.created_at) AS day, COUNT(*) AS cnt
            FROM messages m WHERE m.created_at > :fromDate AND m.created_at < :toDate
            GROUP BY DATE(m.created_at) ORDER BY day
            """, nativeQuery = true)
    List<Object[]> countMessagesGroupedByDay(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query(value = """
            SELECT HOUR(m.created_at) AS hr, COUNT(*) AS cnt
            FROM messages m WHERE m.created_at > :fromDate AND m.created_at < :toDate
            GROUP BY HOUR(m.created_at) ORDER BY hr
            """, nativeQuery = true)
    List<Object[]> countMessagesGroupedByHour(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query(value = """
            SELECT m.sender_id, COUNT(*) AS cnt
            FROM messages m WHERE m.created_at > :fromDate AND m.created_at < :toDate
            GROUP BY m.sender_id ORDER BY cnt DESC LIMIT :limit
            """, nativeQuery = true)
    List<Object[]> findTopSenders(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate, @Param("limit") int limit);

    @Query(value = """
            SELECT COUNT(DISTINCT m.sender_id)
            FROM messages m WHERE m.created_at > :fromDate AND m.created_at < :toDate
            """, nativeQuery = true)
    long countDistinctSendersBetween(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query(value = """
            SELECT m.room_id, COUNT(*) AS cnt
            FROM messages m WHERE m.created_at > :fromDate AND m.created_at < :toDate
            GROUP BY m.room_id ORDER BY cnt DESC LIMIT :limit
            """, nativeQuery = true)
    List<Object[]> findTopRoomsByMessageCount(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate, @Param("limit") int limit);

    @Query("SELECT COUNT(m) FROM Message m WHERE m.createdAt > :from AND m.createdAt < :to AND m.media IS NOT NULL")
    long countMediaMessagesBetween(@Param("from") Instant from, @Param("to") Instant to);

    // ====== Global message search (across all rooms user participates in) ======

    /**
     * Search messages globally across all rooms the user is a participant in.
     * Searches in TEXT message content.
     */
    @Query(value = """
            SELECT m.* FROM messages m
            JOIN room_participants rp ON m.room_id = rp.room_id
            WHERE rp.user_id = :userId
            AND m.is_deleted = false
            AND m.type IN ('TEXT', 'IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'FILE')
            AND (LOWER(JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.text'))) LIKE LOWER(CONCAT('%', :keyword, '%'))
                 OR LOWER(JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.filename'))) LIKE LOWER(CONCAT('%', :keyword, '%'))
                 OR LOWER(CAST(JSON_EXTRACT(m.content, '$.images[*].filename') AS CHAR)) LIKE LOWER(CONCAT('%', :keyword, '%')))
            AND NOT EXISTS (SELECT 1 FROM message_user_deletions d WHERE d.message_id = m.id AND d.user_id = :userId)
            ORDER BY m.timestamp DESC
            LIMIT :limit OFFSET :offset
            """, nativeQuery = true)
    List<Message> searchGlobalByKeyword(@Param("userId") Long userId, @Param("keyword") String keyword,
                                        @Param("limit") int limit, @Param("offset") int offset);

    /**
     * Count global message search results.
     */
    @Query(value = """
            SELECT COUNT(*) FROM messages m
            JOIN room_participants rp ON m.room_id = rp.room_id
            WHERE rp.user_id = :userId
            AND m.is_deleted = false
            AND m.type IN ('TEXT', 'IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'FILE')
            AND (LOWER(JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.text'))) LIKE LOWER(CONCAT('%', :keyword, '%'))
                 OR LOWER(JSON_UNQUOTE(JSON_EXTRACT(m.content, '$.filename'))) LIKE LOWER(CONCAT('%', :keyword, '%'))
                 OR LOWER(CAST(JSON_EXTRACT(m.content, '$.images[*].filename') AS CHAR)) LIKE LOWER(CONCAT('%', :keyword, '%')))
            AND NOT EXISTS (SELECT 1 FROM message_user_deletions d WHERE d.message_id = m.id AND d.user_id = :userId)
            """, nativeQuery = true)
    long countGlobalByKeyword(@Param("userId") Long userId, @Param("keyword") String keyword);

    /**
     * Retention: ids of messages that are not deleted yet and were sent before {@code cutoff}, in id order after
     * {@code afterId} (keyset paging, so items that fail stay behind instead of being fetched again).
     */
    @Query("""
            SELECT m.id FROM Message m
            WHERE m.isDeleted = false AND m.timestamp < :cutoff AND m.id > :afterId
            ORDER BY m.id ASC
            """)
    List<Long> findUndeletedIdsSentBefore(@Param("cutoff") Instant cutoff, @Param("afterId") Long afterId,
                                          Pageable pageable);

    // ===== Room summaries =====

    /** Summarizable messages after a watermark: not withdrawn and not SYSTEM (what the summary would show). */
    @Query("""
            SELECT COUNT(m) FROM Message m
            WHERE m.room.id = :roomId AND m.id > :afterId AND m.isDeleted = false
              AND m.type <> com.codelabr.chatserver.domain.Message.MessageType.SYSTEM
            """)
    long countSummarizableAfter(@Param("roomId") Long roomId, @Param("afterId") Long afterId);

    /** Summarizable messages in {@code (fromId, toId]}. */
    @Query("""
            SELECT COUNT(m) FROM Message m
            WHERE m.room.id = :roomId AND m.id > :fromId AND m.id <= :toId AND m.isDeleted = false
              AND m.type <> com.codelabr.chatserver.domain.Message.MessageType.SYSTEM
            """)
    long countSummarizableBetween(@Param("roomId") Long roomId, @Param("fromId") Long fromId,
                                  @Param("toId") Long toId);

    /** First summarizable message in {@code (fromId, toId]}: where "Jump to messages" lands. */
    @Query("""
            SELECT MIN(m.id) FROM Message m
            WHERE m.room.id = :roomId AND m.id > :fromId AND m.id <= :toId AND m.isDeleted = false
              AND m.type <> com.codelabr.chatserver.domain.Message.MessageType.SYSTEM
            """)
    Long findFirstSummarizableId(@Param("roomId") Long roomId, @Param("fromId") Long fromId,
                                 @Param("toId") Long toId);

    /**
     * Messages of {@code (afterId, upToId]} that are not withdrawn, in id order, with their senders; SYSTEM messages
     * are included so a segment's range covers them (the transcript leaves them out).
     */
    @Query("""
            SELECT m FROM Message m JOIN FETCH m.sender
            WHERE m.room.id = :roomId AND m.id > :afterId AND m.id <= :upToId AND m.isDeleted = false
            ORDER BY m.id ASC
            """)
    List<Message> findForSummary(@Param("roomId") Long roomId, @Param("afterId") Long afterId,
                                 @Param("upToId") Long upToId, Pageable pageable);

    /** Newest summarizable message ids since a time, newest first: where a room's first summary starts. */
    @Query("""
            SELECT m.id FROM Message m
            WHERE m.room.id = :roomId AND m.timestamp >= :since AND m.isDeleted = false
              AND m.type <> com.codelabr.chatserver.domain.Message.MessageType.SYSTEM
            ORDER BY m.id DESC
            """)
    List<Long> findRecentSummarizableIds(@Param("roomId") Long roomId, @Param("since") Instant since,
                                         Pageable pageable);
}
