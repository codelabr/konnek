package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.MessageUserDeletion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MessageUserDeletionRepository extends JpaRepository<MessageUserDeletion, Long> {

    boolean existsByMessageIdAndUserId(Long messageId, Long userId);

    Optional<MessageUserDeletion> findByMessageIdAndUserId(Long messageId, Long userId);

    @Modifying
    @Query("DELETE FROM MessageUserDeletion d WHERE d.message.id = :messageId AND d.user.id = :userId")
    void deleteByMessageIdAndUserId(@Param("messageId") Long messageId, @Param("userId") Long userId);

    List<MessageUserDeletion> findByUserId(Long userId);

    @Query("SELECT d.message.id FROM MessageUserDeletion d WHERE d.user.id = :userId")
    List<Long> findDeletedMessageIdsByUserId(@Param("userId") Long userId);

    @Modifying
    @Query("DELETE FROM MessageUserDeletion d WHERE d.message.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
