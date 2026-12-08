package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Call;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface CallRepository extends JpaRepository<Call, Long> {

    /**
     * Find active call by LiveKit room name
     */
    @Query("SELECT c FROM Call c WHERE c.livekitRoomName = :roomName AND c.status NOT IN ('ENDED', 'MISSED', 'DECLINED', 'FAILED', 'BUSY')")
    Optional<Call> findActiveByLivekitRoomName(@Param("roomName") String roomName);

    /**
     * Find call by LiveKit room name (any status)
     */
    Optional<Call> findByLivekitRoomName(String livekitRoomName);

    /** Row lock (SELECT ... FOR UPDATE) to serialise concurrent state transitions of one call. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Call c WHERE c.id = :id")
    Optional<Call> findByIdForUpdate(@Param("id") Long id);

    /**
     * Find active call for a user (as caller or callee)
     */
    @Query("SELECT c FROM Call c WHERE (c.caller.id = :userId OR c.callee.id = :userId) " +
           "AND c.status IN ('INITIATING', 'RINGING', 'CONNECTING', 'ACTIVE')")
    Optional<Call> findActiveCallForUser(@Param("userId") Long userId);

    /**
     * Find active call in a specific room
     */
    @Query("SELECT c FROM Call c WHERE c.room.id = :roomId " +
           "AND c.status IN ('INITIATING', 'RINGING', 'CONNECTING', 'ACTIVE')")
    Optional<Call> findActiveCallInRoom(@Param("roomId") Long roomId);

    /**
     * Find incoming call for a user (where they are the callee and call is ringing)
     */
    @Query("SELECT c FROM Call c WHERE c.callee.id = :userId AND c.status = 'RINGING'")
    Optional<Call> findIncomingCallForUser(@Param("userId") Long userId);

    /**
     * Find all incoming calls for a user (ringing status)
     */
    @Query("SELECT c FROM Call c WHERE c.callee.id = :userId AND c.status = 'RINGING' ORDER BY c.createdAt DESC")
    List<Call> findAllIncomingCallsForUser(@Param("userId") Long userId);

    /**
     * Find call history for a user (paginated), excluding soft-deleted calls
     * Sort order is determined by the Pageable parameter
     */
    @Query("SELECT c FROM Call c WHERE " +
           "((c.caller.id = :userId AND c.deletedByCallerAt IS NULL) OR " +
           "(c.callee.id = :userId AND c.deletedByCalleeAt IS NULL)) " +
           "AND c.status IN ('ENDED', 'MISSED', 'DECLINED', 'CANCELLED', 'FAILED', 'BUSY')")
    Page<Call> findCallHistoryForUser(@Param("userId") Long userId, Pageable pageable);

    /**
     * Find call history for a user with cursor-based pagination (for infinite scroll)
     * Returns calls before the given timestamp (for loading older calls when scrolling down in desc mode)
     */
    @Query("SELECT c FROM Call c WHERE " +
           "((c.caller.id = :userId AND c.deletedByCallerAt IS NULL) OR " +
           "(c.callee.id = :userId AND c.deletedByCalleeAt IS NULL)) " +
           "AND c.status IN ('ENDED', 'MISSED', 'DECLINED', 'CANCELLED', 'FAILED', 'BUSY') " +
           "AND c.createdAt < :cursor " +
           "ORDER BY c.createdAt DESC")
    List<Call> findCallHistoryBeforeCursor(@Param("userId") Long userId, @Param("cursor") Instant cursor, Pageable pageable);

    /**
     * Find call history for a user with cursor-based pagination (for infinite scroll)
     * Returns calls after the given timestamp (for loading newer calls when scrolling up in desc mode)
     */
    @Query("SELECT c FROM Call c WHERE " +
           "((c.caller.id = :userId AND c.deletedByCallerAt IS NULL) OR " +
           "(c.callee.id = :userId AND c.deletedByCalleeAt IS NULL)) " +
           "AND c.status IN ('ENDED', 'MISSED', 'DECLINED', 'CANCELLED', 'FAILED', 'BUSY') " +
           "AND c.createdAt > :cursor " +
           "ORDER BY c.createdAt ASC")
    List<Call> findCallHistoryAfterCursor(@Param("userId") Long userId, @Param("cursor") Instant cursor, Pageable pageable);

    /**
     * Find call history for a specific room (for chat system messages)
     */
    @Query("SELECT c FROM Call c WHERE c.room.id = :roomId " +
           "AND c.status IN ('ENDED', 'MISSED', 'DECLINED', 'CANCELLED', 'FAILED', 'BUSY') " +
           "ORDER BY c.createdAt DESC")
    Page<Call> findCallHistoryForRoom(@Param("roomId") Long roomId, Pageable pageable);

    /**
     * Find missed calls for a user that haven't been seen
     */
    @Query("SELECT c FROM Call c WHERE c.callee.id = :userId AND c.status = 'MISSED' " +
           "ORDER BY c.createdAt DESC")
    List<Call> findMissedCallsForUser(@Param("userId") Long userId);

    /**
     * Count missed calls for a user since a specific time
     */
    @Query("SELECT COUNT(c) FROM Call c WHERE c.callee.id = :userId AND c.status = 'MISSED' " +
           "AND c.createdAt > :since")
    long countMissedCallsSince(@Param("userId") Long userId, @Param("since") Instant since);

    /**
     * Find calls that should have timed out (ringing too long)
     */
    @Query("SELECT c FROM Call c WHERE c.status = 'RINGING' AND c.createdAt < :timeout")
    List<Call> findCallsToTimeout(@Param("timeout") Instant timeout);

    /**
     * Check if user has any active call
     */
    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN true ELSE false END FROM Call c " +
           "WHERE (c.caller.id = :userId OR c.callee.id = :userId) " +
           "AND c.status IN ('INITIATING', 'RINGING', 'CONNECTING', 'ACTIVE')")
    boolean hasActiveCall(@Param("userId") Long userId);

    /**
     * Find calls between two specific users
     */
    @Query("SELECT c FROM Call c WHERE " +
           "((c.caller.id = :userId1 AND c.callee.id = :userId2) OR " +
           "(c.caller.id = :userId2 AND c.callee.id = :userId1)) " +
           "ORDER BY c.createdAt DESC")
    Page<Call> findCallsBetweenUsers(@Param("userId1") Long userId1, @Param("userId2") Long userId2, Pageable pageable);

    /**
     * DEBUG: Find ALL calls for a user (caller or callee) regardless of status or deletion
     * This is used for debugging purposes only
     */
    @Query("SELECT c FROM Call c WHERE c.caller.id = :userId OR c.callee.id = :userId ORDER BY c.createdAt DESC")
    List<Call> findAllCallsForUserDebug(@Param("userId") Long userId);
}
