package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Poll;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PollRepository extends JpaRepository<Poll, Long> {

    @Query("SELECT p FROM Poll p WHERE p.room.id = :roomId AND p.isDeleted = false ORDER BY p.createdAt DESC")
    List<Poll> findByRoomId(@Param("roomId") Long roomId);

    @Query("SELECT DISTINCT p FROM Poll p LEFT JOIN FETCH p.options WHERE p.id = :id AND p.isDeleted = false")
    Optional<Poll> findByIdWithOptions(@Param("id") Long id);

    @Query("SELECT DISTINCT p FROM Poll p LEFT JOIN FETCH p.options WHERE p.message.id = :messageId AND p.isDeleted = false")
    Optional<Poll> findByMessageIdWithOptions(@Param("messageId") Long messageId);

    @Query("SELECT p FROM Poll p WHERE p.room.id = :roomId AND p.closedAt IS NULL AND p.isDeleted = false AND (p.expiresAt IS NULL OR p.expiresAt > CURRENT_TIMESTAMP)")
    List<Poll> findActiveByRoomId(@Param("roomId") Long roomId);
}
