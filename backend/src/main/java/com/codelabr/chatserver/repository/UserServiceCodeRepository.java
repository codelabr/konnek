package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.UserServiceCode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserServiceCodeRepository extends JpaRepository<UserServiceCode, Long> {

    /**
     * Find active service code for a user
     */
    @Query("SELECT sc FROM UserServiceCode sc WHERE sc.user.id = :userId AND sc.active = true")
    Optional<UserServiceCode> findActiveByUserId(@Param("userId") Long userId);

    /**
     * Find all service codes for a user
     */
    List<UserServiceCode> findByUserIdOrderByCreatedAtDesc(Long userId);

    /**
     * Check if user has an active service code
     */
    @Query("SELECT COUNT(sc) > 0 FROM UserServiceCode sc WHERE sc.user.id = :userId AND sc.active = true")
    boolean hasActiveServiceCode(@Param("userId") Long userId);

    /**
     * Deactivate all service codes for a user
     */
    @Query("UPDATE UserServiceCode sc SET sc.active = false WHERE sc.user.id = :userId")
    void deactivateAllForUser(@Param("userId") Long userId);
}
