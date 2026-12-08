package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.GroupCall;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface GroupCallRepository extends JpaRepository<GroupCall, Long> {

    /**
     * Find active group call for a room (RINGING or ACTIVE status)
     */
    @Query("SELECT gc FROM GroupCall gc WHERE gc.room.id = :roomId AND gc.status IN ('RINGING', 'ACTIVE')")
    Optional<GroupCall> findActiveCallByRoomId(@Param("roomId") Long roomId);

    /**
     * Find group call by LiveKit room name
     */
    Optional<GroupCall> findByLivekitRoomName(String livekitRoomName);

    /**
     * Find calls that are in RINGING status and have exceeded timeout
     */
    @Query("SELECT gc FROM GroupCall gc WHERE gc.status = 'RINGING' AND gc.createdAt < :timeout")
    List<GroupCall> findRingingCallsExceedingTimeout(@Param("timeout") java.time.Instant timeout);

    /**
     * Check if there's an active call in a room
     */
    @Query("SELECT CASE WHEN COUNT(gc) > 0 THEN true ELSE false END FROM GroupCall gc WHERE gc.room.id = :roomId AND gc.status IN ('RINGING', 'ACTIVE')")
    boolean hasActiveCall(@Param("roomId") Long roomId);
}
