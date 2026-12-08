package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.GroupCallParticipant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface GroupCallParticipantRepository extends JpaRepository<GroupCallParticipant, Long> {

    /**
     * Find participant by call and user
     */
    @Query("SELECT gcp FROM GroupCallParticipant gcp WHERE gcp.groupCall.id = :callId AND gcp.user.id = :userId")
    Optional<GroupCallParticipant> findByCallIdAndUserId(@Param("callId") Long callId, @Param("userId") Long userId);

    /**
     * Find all participants in a call
     */
    @Query("SELECT gcp FROM GroupCallParticipant gcp JOIN FETCH gcp.user WHERE gcp.groupCall.id = :callId")
    List<GroupCallParticipant> findByCallId(@Param("callId") Long callId);

    /**
     * Find all participants currently in the call (JOINED status)
     */
    @Query("SELECT gcp FROM GroupCallParticipant gcp JOIN FETCH gcp.user WHERE gcp.groupCall.id = :callId AND gcp.status = 'JOINED'")
    List<GroupCallParticipant> findActiveParticipants(@Param("callId") Long callId);

    /**
     * Count participants currently in the call
     */
    @Query("SELECT COUNT(gcp) FROM GroupCallParticipant gcp WHERE gcp.groupCall.id = :callId AND gcp.status = 'JOINED'")
    long countActiveParticipants(@Param("callId") Long callId);

    /**
     * Find participants still ringing
     */
    @Query("SELECT gcp FROM GroupCallParticipant gcp JOIN FETCH gcp.user WHERE gcp.groupCall.id = :callId AND gcp.status = 'RINGING'")
    List<GroupCallParticipant> findRingingParticipants(@Param("callId") Long callId);

    /**
     * Update all RINGING participants to MISSED (for timeout)
     */
    @Modifying
    @Query("UPDATE GroupCallParticipant gcp SET gcp.status = 'MISSED', gcp.updatedAt = CURRENT_TIMESTAMP WHERE gcp.groupCall.id = :callId AND gcp.status = 'RINGING'")
    int updateRingingToMissed(@Param("callId") Long callId);

    /**
     * Check if user is currently in any active group call
     */
    @Query("SELECT CASE WHEN COUNT(gcp) > 0 THEN true ELSE false END FROM GroupCallParticipant gcp WHERE gcp.user.id = :userId AND gcp.status = 'JOINED' AND gcp.groupCall.status IN ('RINGING', 'ACTIVE')")
    boolean isUserInActiveCall(@Param("userId") Long userId);

    /**
     * Find the active call a user is currently in
     */
    @Query("SELECT gcp FROM GroupCallParticipant gcp JOIN FETCH gcp.groupCall WHERE gcp.user.id = :userId AND gcp.status = 'JOINED' AND gcp.groupCall.status IN ('RINGING', 'ACTIVE')")
    Optional<GroupCallParticipant> findActiveCallForUser(@Param("userId") Long userId);
}
