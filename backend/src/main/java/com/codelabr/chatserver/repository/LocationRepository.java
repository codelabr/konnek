package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Location;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface LocationRepository extends JpaRepository<Location, Long> {

    @Query("SELECT l FROM Location l WHERE l.isLive = true AND l.status = 'ACTIVE' AND l.expiresAt < :now")
    List<Location> findExpiredLiveLocations(@Param("now") Instant now);

    @Query("SELECT l FROM Location l WHERE l.user.id = :userId AND l.isLive = true AND l.status = 'ACTIVE'")
    List<Location> findActiveLiveLocationsByUserId(@Param("userId") Long userId);

    @Query("SELECT l FROM Location l WHERE l.room.id = :roomId AND l.isLive = true AND l.status = 'ACTIVE'")
    List<Location> findActiveLiveLocationsByRoomId(@Param("roomId") Long roomId);

    @Query("SELECT l FROM Location l WHERE l.message.id = :messageId")
    Optional<Location> findByMessageId(@Param("messageId") Long messageId);

    @Query("SELECT l FROM Location l LEFT JOIN FETCH l.points WHERE l.id = :id")
    Optional<Location> findByIdWithPoints(@Param("id") Long id);

    @Query("SELECT l FROM Location l WHERE l.user.id = :userId AND l.room.id = :roomId " +
           "AND l.isLive = true AND l.status = 'ACTIVE'")
    Optional<Location> findActiveLiveLocationByUserAndRoom(
            @Param("userId") Long userId,
            @Param("roomId") Long roomId
    );
}
