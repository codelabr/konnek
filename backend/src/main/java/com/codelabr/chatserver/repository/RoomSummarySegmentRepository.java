package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface RoomSummarySegmentRepository extends JpaRepository<RoomSummarySegment, Long> {

    /** The latest segment of a room in a given status (e.g. the previous READY one, for context). */
    Optional<RoomSummarySegment> findFirstByRoomIdAndStatusOrderByToMessageIdDesc(Long roomId,
                                                                                RoomSummarySegment.Status status);

    /** The segment that ends at this message; used to replace a segment when it is regenerated. */
    Optional<RoomSummarySegment> findByRoomIdAndToMessageId(Long roomId, Long toMessageId);
}
