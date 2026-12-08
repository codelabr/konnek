package com.codelabr.chatserver.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;

@Repository
public interface RoomRepository extends JpaRepository<Room, Long> {

    @Query("SELECT r FROM Room r JOIN r.participants p WHERE p.id = :userId AND r.isArchived = false")
    List<Room> findActiveRoomsByUserId(@Param("userId") Long userId);

    @Query("SELECT r FROM Room r JOIN r.participants p WHERE p.id = :userId")
    List<Room> findAllRoomsByUserId(@Param("userId") Long userId);

    @Query("SELECT CASE WHEN COUNT(r) > 0 THEN true ELSE false END FROM Room r JOIN r.participants p WHERE r.id = :roomId AND p.id = :userId")
    boolean isUserInRoom(@Param("roomId") Long roomId, @Param("userId") Long userId);

    /** Member ids of a room; source for RoomMembershipService's cache. */
    @Query("SELECT p.id FROM Room r JOIN r.participants p WHERE r.id = :roomId")
    List<Long> findParticipantIds(@Param("roomId") Long roomId);

    @Query("SELECT r FROM Room r JOIN r.participants p1 JOIN r.participants p2 WHERE r.type = 'DIRECT' AND p1.id = :userId1 AND p2.id = :userId2 AND p1.id <> p2.id")
    Optional<Room> findDirectRoomBetweenUsers(@Param("userId1") Long userId1, @Param("userId2") Long userId2);

    @Query("SELECT r.id FROM Room r JOIN r.participants p WHERE p.id = :userId")
    List<Long> findRoomIdsByParticipant(@Param("userId") Long userId);

    @Query("SELECT r.id FROM Room r JOIN r.participants p1 JOIN r.participants p2 WHERE r.type = 'DIRECT' AND p1.id = :userId1 AND p2.id = :userId2 AND p1.id <> p2.id")
    Optional<Long> findDirectRoomIdByParticipants(@Param("userId1") Long userId1, @Param("userId2") Long userId2);

    // Simple query for public channels (no pagination)
    @Query("SELECT r FROM Room r WHERE r.type = 'CHANNEL' AND r.isPublic = true AND r.isArchived = false AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%'))")
    List<Room> findPublicChannels(@Param("search") String search);

    // Paginated search for public channels sorted by name (ascending) - JPQL
    @Query(value = "SELECT r FROM Room r WHERE r.type = 'CHANNEL' AND r.isPublic = true AND r.isArchived = false AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%')) ORDER BY r.name ASC",
           countQuery = "SELECT COUNT(r) FROM Room r WHERE r.type = 'CHANNEL' AND r.isPublic = true AND r.isArchived = false AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%'))")
    Page<Room> findPublicChannelsSortByNameAsc(@Param("search") String search, Pageable pageable);

    // Native query for sorting by member count - works across JPA implementations
    // Note: MySQL stores booleans as TINYINT, so use = 1 for true, = 0 for false
    @Query(value = "SELECT r.* FROM rooms r LEFT JOIN room_participants rp ON r.id = rp.room_id WHERE r.type = 'CHANNEL' AND r.is_public = 1 AND r.is_archived = 0 AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%')) GROUP BY r.id ORDER BY COUNT(rp.user_id) DESC LIMIT :limit OFFSET :offset",
           nativeQuery = true)
    List<Room> findPublicChannelsSortByMembersDescNative(@Param("search") String search, @Param("limit") int limit, @Param("offset") int offset);

    // Count for native query
    @Query(value = "SELECT COUNT(DISTINCT r.id) FROM rooms r WHERE r.type = 'CHANNEL' AND r.is_public = 1 AND r.is_archived = 0 AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%'))",
           nativeQuery = true)
    long countPublicChannels(@Param("search") String search);

    // Get room participants with pagination
    @Query("SELECT p FROM Room r JOIN r.participants p WHERE r.id = :roomId ORDER BY p.displayName ASC")
    Page<User> findRoomMembers(@Param("roomId") Long roomId, Pageable pageable);

    // Count room participants
    @Query("SELECT COUNT(p) FROM Room r JOIN r.participants p WHERE r.id = :roomId")
    long countRoomMembers(@Param("roomId") Long roomId);

    /**
     * Get all unique user IDs who share at least one room with the given user (excluding the user themselves)
     */
    @Query("SELECT DISTINCT p2.id FROM Room r JOIN r.participants p1 JOIN r.participants p2 WHERE p1.id = :userId AND p2.id <> :userId")
    Set<Long> findRoomMemberIds(@Param("userId") Long userId);

    /**
     * Search user's rooms by name (for universal search).
     * Searches rooms where user is a participant.
     */
    @Query("SELECT r FROM Room r JOIN r.participants p WHERE p.id = :userId AND r.isArchived = false " +
           "AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%')) ORDER BY r.name ASC")
    List<Room> searchUserRooms(@Param("userId") Long userId, @Param("search") String search, Pageable pageable);

    /**
     * Count user's rooms matching search query.
     */
    @Query("SELECT COUNT(r) FROM Room r JOIN r.participants p WHERE p.id = :userId AND r.isArchived = false " +
           "AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%'))")
    long countUserRooms(@Param("userId") Long userId, @Param("search") String search);

    /**
     * Search public channels where user is NOT a member (for universal search).
     */
    @Query("SELECT r FROM Room r WHERE r.type = 'CHANNEL' AND r.isPublic = true AND r.isArchived = false " +
           "AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "AND r.id NOT IN (SELECT r2.id FROM Room r2 JOIN r2.participants p WHERE p.id = :userId) " +
           "ORDER BY r.name ASC")
    List<Room> searchPublicChannelsNotJoined(@Param("userId") Long userId, @Param("search") String search, Pageable pageable);

    /**
     * Count public channels where user is NOT a member matching search query.
     */
    @Query("SELECT COUNT(r) FROM Room r WHERE r.type = 'CHANNEL' AND r.isPublic = true AND r.isArchived = false " +
           "AND LOWER(r.name) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "AND r.id NOT IN (SELECT r2.id FROM Room r2 JOIN r2.participants p WHERE p.id = :userId)")
    long countPublicChannelsNotJoined(@Param("userId") Long userId, @Param("search") String search);

    /**
     * Search channel names for suggestions (returns only channel names).
     */
    @Query("SELECT r.name FROM Room r WHERE r.type = 'CHANNEL' AND r.isPublic = true AND r.isArchived = false " +
           "AND LOWER(r.name) LIKE LOWER(CONCAT('%', :query, '%')) ORDER BY r.name ASC")
    List<String> findChannelNameSuggestions(@Param("query") String query, Pageable pageable);

    /**
     * Check if a channel with exact name exists.
     */
    @Query("SELECT CASE WHEN COUNT(r) > 0 THEN true ELSE false END FROM Room r " +
           "WHERE r.type = 'CHANNEL' AND r.isPublic = true AND r.isArchived = false AND LOWER(r.name) = LOWER(:name)")
    boolean existsChannelByName(@Param("name") String name);

    /**
     * Groups and channels created by the user that count towards the maxRoomsPerUser setting: not archived and not
     * deleted for everyone (at least one member still has the room in their list). Direct rooms never count.
     */
    @Query(value = """
            SELECT COUNT(*) FROM rooms r
            WHERE r.created_by_id = :userId
              AND r.type IN ('GROUP', 'CHANNEL')
              AND r.is_archived = 0
              AND EXISTS (
                  SELECT 1 FROM room_participants rp
                  LEFT JOIN user_room_settings s ON s.room_id = rp.room_id AND s.user_id = rp.user_id
                  WHERE rp.room_id = r.id AND (s.is_deleted IS NULL OR s.is_deleted = 0))
            """, nativeQuery = true)
    long countCreatedGroupsAndChannels(@Param("userId") Long userId);

    // ====== Admin room management ======

    /**
     * Admin room table: every room except those deleted for everyone (it has members and all of them have it
     * marked deleted). {@code search} is an escaped lower-case LIKE pattern matching the room name and, for direct
     * rooms, a participant's display name or username. Newest activity (last message, else creation) first.
     */
    @Query(value = """
            SELECT r.* FROM rooms r
            WHERE (:type IS NULL OR r.type = :type)
              AND (:archived IS NULL OR r.is_archived = :archived)
              AND (:search IS NULL OR LOWER(r.name) LIKE :search
                   OR (r.type = 'DIRECT' AND EXISTS (
                        SELECT 1 FROM room_participants sp JOIN users su ON su.id = sp.user_id
                        WHERE sp.room_id = r.id
                          AND (LOWER(su.display_name) LIKE :search OR LOWER(su.username) LIKE :search))))
              AND (NOT EXISTS (SELECT 1 FROM room_participants ep WHERE ep.room_id = r.id)
                   OR EXISTS (SELECT 1 FROM room_participants vp
                              LEFT JOIN user_room_settings vs ON vs.room_id = vp.room_id AND vs.user_id = vp.user_id
                              WHERE vp.room_id = r.id AND (vs.id IS NULL OR vs.is_deleted = 0)))
            ORDER BY COALESCE((SELECT m.created_at FROM messages m WHERE m.room_id = r.id
                               ORDER BY m.id DESC LIMIT 1), r.created_at) DESC, r.id DESC
            """,
            countQuery = """
            SELECT COUNT(*) FROM rooms r
            WHERE (:type IS NULL OR r.type = :type)
              AND (:archived IS NULL OR r.is_archived = :archived)
              AND (:search IS NULL OR LOWER(r.name) LIKE :search
                   OR (r.type = 'DIRECT' AND EXISTS (
                        SELECT 1 FROM room_participants sp JOIN users su ON su.id = sp.user_id
                        WHERE sp.room_id = r.id
                          AND (LOWER(su.display_name) LIKE :search OR LOWER(su.username) LIKE :search))))
              AND (NOT EXISTS (SELECT 1 FROM room_participants ep WHERE ep.room_id = r.id)
                   OR EXISTS (SELECT 1 FROM room_participants vp
                              LEFT JOIN user_room_settings vs ON vs.room_id = vp.room_id AND vs.user_id = vp.user_id
                              WHERE vp.room_id = r.id AND (vs.id IS NULL OR vs.is_deleted = 0)))
            """,
            nativeQuery = true)
    Page<Room> searchForAdmin(@Param("search") String search, @Param("type") String type,
                              @Param("archived") Boolean archived, Pageable pageable);

    /**
     * Per-room figures for the admin table in one query: [roomId, memberCount, messageCount (not deleted, not
     * system), lastMessageAt, creatorId, creatorUsername, creatorDisplayName].
     */
    @Query("""
            SELECT r.id, SIZE(r.participants),
                   (SELECT COUNT(m) FROM Message m WHERE m.room = r AND m.isDeleted = false AND m.type <> 'SYSTEM'),
                   (SELECT MAX(m2.createdAt) FROM Message m2 WHERE m2.room = r),
                   c.id, c.username, c.displayName
            FROM Room r JOIN r.createdBy c
            WHERE r.id IN :roomIds
            """)
    List<Object[]> findAdminRoomStats(@Param("roomIds") Collection<Long> roomIds);

    /** Participants of the given direct rooms: [roomId, userId, username, displayName]. */
    @Query("""
            SELECT r.id, u.id, u.username, u.displayName FROM Room r JOIN r.participants u
            WHERE r.id IN :roomIds AND r.type = 'DIRECT'
            ORDER BY r.id, u.id
            """)
    List<Object[]> findDirectRoomParticipants(@Param("roomIds") Collection<Long> roomIds);

    // ====== Analytics aggregation queries ======

    @Query(value = """
            SELECT COUNT(DISTINCT r.id) FROM rooms r
            JOIN messages m ON m.room_id = r.id
            WHERE m.created_at > :fromDate AND m.created_at < :toDate
            """, nativeQuery = true)
    long countActiveRoomsBetween(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query(value = """
            SELECT AVG(member_count) FROM (
                SELECT COUNT(rp.user_id) AS member_count FROM rooms r
                JOIN room_participants rp ON r.id = rp.room_id
                GROUP BY r.id
            ) sub
            """, nativeQuery = true)
    Double avgMembersPerRoom();

    @Query(value = """
            SELECT COUNT(*) FROM rooms r
            WHERE NOT EXISTS (SELECT 1 FROM room_participants rp WHERE rp.room_id = r.id)
            """, nativeQuery = true)
    long countEmptyRooms();

    @Query(value = """
            SELECT DATE(r.created_at) AS day, COUNT(*) AS cnt
            FROM rooms r WHERE r.created_at > :fromDate AND r.created_at < :toDate
            GROUP BY DATE(r.created_at) ORDER BY day
            """, nativeQuery = true)
    List<Object[]> countRoomsGroupedByDay(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);
}
