package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Room;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.Repository;

import java.time.Instant;
import java.util.List;

/**
 * Queries of the maintenance job that archives idle rooms. A room is inactive when it is a group or channel
 * (direct conversations are never archived), is not archived yet, was created before the cutoff and has no
 * message (of any kind) sent since the cutoff.
 */
public interface InactiveRoomRepository extends Repository<Room, Long> {

    @Query(value = """
            SELECT r.id FROM rooms r
            WHERE r.id > :afterId
            AND r.is_archived = false
            AND r.type <> 'DIRECT'
            AND r.created_at < :cutoff
            AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.room_id = r.id AND m.timestamp >= :cutoff)
            ORDER BY r.id ASC
            LIMIT :limit
            """, nativeQuery = true)
    List<Long> findInactiveRoomIds(@Param("cutoff") Instant cutoff, @Param("afterId") Long afterId,
                                   @Param("limit") int limit);

    /**
     * Archives one room if it is still inactive (a message may have arrived since it was selected). Bumps the
     * optimistic-lock version so a concurrently loaded Room entity cannot overwrite the flag. Returns 1 when archived.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            UPDATE rooms r
            SET r.is_archived = true, r.updated_at = :now, r.version = COALESCE(r.version, 0) + 1
            WHERE r.id = :roomId
            AND r.is_archived = false
            AND r.type <> 'DIRECT'
            AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.room_id = r.id AND m.timestamp >= :cutoff)
            """, nativeQuery = true)
    int archiveIfInactive(@Param("roomId") Long roomId, @Param("cutoff") Instant cutoff, @Param("now") Instant now);
}
