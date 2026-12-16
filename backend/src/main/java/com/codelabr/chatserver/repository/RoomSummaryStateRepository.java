package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.RoomSummaryState;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface RoomSummaryStateRepository extends JpaRepository<RoomSummaryState, Long> {

    Optional<RoomSummaryState> findByRoomId(Long roomId);

    /** A room waiting for a summary and how many summarizable messages it has after its watermark. */
    interface DueRoom {
        Long getRoomId();

        Long getPending();
    }

    /**
     * Rooms the planner should summarize now, rooms waiting longest first:
     * <ul>
     *   <li>summaries allowed in the room and the room not archived;</li>
     *   <li>at least one participant has summaries on for the room's type;</li>
     *   <li>no segment written since {@code dueBefore} and not in backoff at {@code now};</li>
     *   <li>at least {@code minNew} summarizable messages (not withdrawn, not SYSTEM) after the watermark. A room
     *       without state only counts messages since {@code initialSince}, so its first summary does not reach
     *       back through years of history.</li>
     * </ul>
     */
    @Query(value = """
            SELECT r.id AS roomId, COUNT(m.id) AS pending
            FROM rooms r
            LEFT JOIN room_summary_state s ON s.room_id = r.id
            JOIN messages m ON m.room_id = r.id
                AND m.id > COALESCE(s.last_summarized_message_id, 0)
                AND m.is_deleted = b'0'
                AND m.type <> 'SYSTEM'
                AND (s.id IS NOT NULL OR m.timestamp >= :initialSince)
            WHERE r.summaries_disabled = b'0'
              AND r.is_archived = b'0'
              AND (s.last_run_at IS NULL OR s.last_run_at <= :dueBefore)
              AND (s.backoff_until IS NULL OR s.backoff_until <= :now)
              AND EXISTS (
                  SELECT 1 FROM room_participants rp
                  JOIN user_settings us ON us.user_id = rp.user_id
                  WHERE rp.room_id = r.id
                    AND us.summary_enabled = 1
                    AND ((r.type = 'DIRECT' AND us.summary_direct = 1)
                      OR (r.type = 'GROUP' AND us.summary_group = 1)
                      OR (r.type = 'CHANNEL' AND us.summary_channel = 1)))
            GROUP BY r.id
            HAVING COUNT(m.id) >= :minNew
            ORDER BY MIN(m.id)
            LIMIT :limit
            """, nativeQuery = true)
    List<DueRoom> findDueRooms(@Param("dueBefore") Instant dueBefore, @Param("now") Instant now,
                               @Param("initialSince") Instant initialSince, @Param("minNew") int minNew,
                               @Param("limit") int limit);

    /** 1 when the room meets the subscription rule of {@link #findDueRooms} (allowed, not archived, a subscriber), else 0. */
    @Query(value = """
            SELECT COUNT(*)
            FROM rooms r
            WHERE r.id = :roomId
              AND r.summaries_disabled = b'0'
              AND r.is_archived = b'0'
              AND EXISTS (
                  SELECT 1 FROM room_participants rp
                  JOIN user_settings us ON us.user_id = rp.user_id
                  WHERE rp.room_id = r.id
                    AND us.summary_enabled = 1
                    AND ((r.type = 'DIRECT' AND us.summary_direct = 1)
                      OR (r.type = 'GROUP' AND us.summary_group = 1)
                      OR (r.type = 'CHANNEL' AND us.summary_channel = 1)))
            """, nativeQuery = true)
    long countSubscribed(@Param("roomId") Long roomId);

    @Modifying
    @Query("DELETE FROM RoomSummaryState s WHERE s.roomId = :roomId")
    int deleteByRoomId(@Param("roomId") Long roomId);
}
