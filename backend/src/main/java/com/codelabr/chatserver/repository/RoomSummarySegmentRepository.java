package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.time.Instant;
import java.util.Optional;

@Repository
public interface RoomSummarySegmentRepository extends JpaRepository<RoomSummarySegment, Long> {

    /** The latest segment of a room in a given status (e.g. the previous READY one, for context). */
    Optional<RoomSummarySegment> findFirstByRoomIdAndStatusOrderByToMessageIdDesc(Long roomId,
                                                                                RoomSummarySegment.Status status);

    /** The segment that ends at this message; used to replace a segment when it is regenerated. */
    Optional<RoomSummarySegment> findByRoomIdAndToMessageId(Long roomId, Long toMessageId);

    /** The READY segment just before a range, whose overview is passed to the model as context. */
    Optional<RoomSummarySegment> findFirstByRoomIdAndStatusAndToMessageIdLessThanEqualOrderByToMessageIdDesc(
            Long roomId, RoomSummarySegment.Status status, Long toMessageId);

    /** Segments waiting for regeneration (STALE), oldest change first. */
    List<RoomSummarySegment> findByStatusOrderByUpdatedAtAsc(RoomSummarySegment.Status status, Pageable pageable);

    /**
     * READY segments a member may see, newest first: those starting at or after the member's cleared history
     * ({@code minFromId}), ending before the cursor {@code beforeToId}.
     */
    @Query("""
            SELECT s FROM RoomSummarySegment s
            WHERE s.roomId = :roomId AND s.status = com.codelabr.chatserver.domain.RoomSummarySegment.Status.READY
              AND s.fromMessageId >= :minFromId AND s.toMessageId < :beforeToId
            ORDER BY s.toMessageId DESC
            """)
    List<RoomSummarySegment> findVisible(@Param("roomId") Long roomId, @Param("minFromId") Long minFromId,
                                         @Param("beforeToId") Long beforeToId, Pageable pageable);

    /** READY segments a member may see that reach past {@code afterId} (their unread messages), oldest first. */
    @Query("""
            SELECT s FROM RoomSummarySegment s
            WHERE s.roomId = :roomId AND s.status = com.codelabr.chatserver.domain.RoomSummarySegment.Status.READY
              AND s.fromMessageId >= :minFromId AND s.toMessageId > :afterId
            ORDER BY s.toMessageId ASC
            """)
    List<RoomSummarySegment> findVisibleAfter(@Param("roomId") Long roomId, @Param("minFromId") Long minFromId,
                                              @Param("afterId") Long afterId, Pageable pageable);

    @Modifying
    @Query("DELETE FROM RoomSummarySegment s WHERE s.roomId = :roomId")
    int deleteByRoomId(@Param("roomId") Long roomId);

    /** The segment whose range {@code (from, to]} holds the message, if any. */
    Optional<RoomSummarySegment> findFirstByRoomIdAndFromMessageIdLessThanAndToMessageIdGreaterThanEqual(
            Long roomId, Long messageId, Long sameMessageId);

    /** Hides a READY segment until it is regenerated (bulk update: never conflicts with the entity's version). */
    @Modifying
    @Query("""
            UPDATE RoomSummarySegment s
            SET s.status = com.codelabr.chatserver.domain.RoomSummarySegment.Status.STALE, s.updatedAt = :now
            WHERE s.id = :id AND s.status = com.codelabr.chatserver.domain.RoomSummarySegment.Status.READY
            """)
    int markStale(@Param("id") Long id, @Param("now") Instant now);

    @Modifying
    @Query("DELETE FROM RoomSummarySegment s WHERE s.id = :id")
    int deleteSegmentById(@Param("id") Long id);

    /**
     * Retention: segments whose newest message is older than {@code summaryCutoff}, and segments reaching back
     * before {@code messageCutoff} (their messages are removed by message retention).
     */
    @Modifying
    @Query("""
            DELETE FROM RoomSummarySegment s
            WHERE COALESCE(s.lastMessageAt, s.createdAt) < :summaryCutoff
               OR COALESCE(s.firstMessageAt, s.createdAt) < :messageCutoff
            """)
    int deleteExpired(@Param("summaryCutoff") Instant summaryCutoff, @Param("messageCutoff") Instant messageCutoff);
}
