package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.CallParticipant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface CallParticipantRepository extends JpaRepository<CallParticipant, Long> {

    /**
     * Find all participants for a call
     */
    @Query("SELECT cp FROM CallParticipant cp JOIN FETCH cp.user WHERE cp.call.id = :callId")
    List<CallParticipant> findByCallId(@Param("callId") Long callId);

    /**
     * Find participant by call and user
     */
    @Query("SELECT cp FROM CallParticipant cp WHERE cp.call.id = :callId AND cp.user.id = :userId")
    Optional<CallParticipant> findByCallIdAndUserId(@Param("callId") Long callId, @Param("userId") Long userId);

    /**
     * Find connected participants in a call
     */
    @Query("SELECT cp FROM CallParticipant cp JOIN FETCH cp.user " +
           "WHERE cp.call.id = :callId AND cp.status = 'CONNECTED'")
    List<CallParticipant> findConnectedParticipants(@Param("callId") Long callId);

    /**
     * Count connected participants in a call
     */
    @Query("SELECT COUNT(cp) FROM CallParticipant cp WHERE cp.call.id = :callId AND cp.status = 'CONNECTED'")
    long countConnectedParticipants(@Param("callId") Long callId);

    /**
     * Find participant's active call (where they are connected or joining)
     */
    @Query("SELECT cp FROM CallParticipant cp WHERE cp.user.id = :userId " +
           "AND cp.status IN ('RINGING', 'JOINING', 'CONNECTED', 'RECONNECTING')")
    Optional<CallParticipant> findActiveParticipationForUser(@Param("userId") Long userId);

    /**
     * Check if user is currently in any active call
     */
    @Query("SELECT CASE WHEN COUNT(cp) > 0 THEN true ELSE false END FROM CallParticipant cp " +
           "WHERE cp.user.id = :userId AND cp.status IN ('JOINING', 'CONNECTED', 'RECONNECTING')")
    boolean isUserInActiveCall(@Param("userId") Long userId);

    /**
     * Find all participants who are screen sharing in a call
     */
    @Query("SELECT cp FROM CallParticipant cp JOIN FETCH cp.user " +
           "WHERE cp.call.id = :callId AND cp.screenSharing = true AND cp.status = 'CONNECTED'")
    List<CallParticipant> findScreenSharingParticipants(@Param("callId") Long callId);

    /**
     * Bulk update all participants of a call to LEFT status
     * This avoids optimistic locking issues by not loading entities first
     */
    @Modifying
    @Query("UPDATE CallParticipant cp SET cp.status = 'LEFT', cp.leftAt = :leftAt " +
           "WHERE cp.call.id = :callId AND cp.status != 'LEFT'")
    int markAllParticipantsAsLeft(@Param("callId") Long callId, @Param("leftAt") Instant leftAt);
}
