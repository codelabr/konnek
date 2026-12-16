package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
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
}
