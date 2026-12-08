package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Reaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ReactionRepository extends JpaRepository<Reaction, Long> {

    List<Reaction> findByMessageId(Long messageId);

    /**
     * Find a reaction by message ID and user ID using explicit JPQL.
     * This ensures correct handling of the @ManyToOne relationship.
     */
    @Query("SELECT r FROM Reaction r WHERE r.message.id = :messageId AND r.user.id = :userId")
    Optional<Reaction> findByMessageIdAndUserId(@Param("messageId") Long messageId, @Param("userId") Long userId);

    /**
     * Delete a reaction by ID using direct JPQL DELETE.
     * This ensures the DELETE is executed immediately.
     */
    @Modifying
    @Query("DELETE FROM Reaction r WHERE r.id = :id")
    void deleteReactionById(@Param("id") Long id);

    /**
     * Native query to fetch reactions bypassing Hibernate's first-level cache.
     * Used after delete operations to get fresh data.
     */
    @Query(value = "SELECT r.* FROM reactions r WHERE r.message_id = :messageId", nativeQuery = true)
    List<Reaction> findByMessageIdNative(@Param("messageId") Long messageId);
}
