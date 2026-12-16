package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.RoomSummaryState;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface RoomSummaryStateRepository extends JpaRepository<RoomSummaryState, Long> {

    Optional<RoomSummaryState> findByRoomId(Long roomId);
}
