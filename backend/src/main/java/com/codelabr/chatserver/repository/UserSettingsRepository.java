package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.UserSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.Optional;
import java.util.Set;

@Repository
public interface UserSettingsRepository extends JpaRepository<UserSettings, Long> {

    Optional<UserSettings> findByUserId(Long userId);

    /**
     * Check if a user wants to show their online status.
     * Returns true (default) if no settings exist or if showOnlineStatus is true.
     */
    @Query("SELECT COALESCE(us.showOnlineStatus, true) FROM UserSettings us WHERE us.user.id = :userId")
    Optional<Boolean> findShowOnlineStatusByUserId(@Param("userId") Long userId);

    /**
     * Get user IDs who have hidden their online status (showOnlineStatus = false).
     * Used for batch filtering in presence queries.
     */
    @Query("SELECT us.user.id FROM UserSettings us WHERE us.user.id IN :userIds AND us.showOnlineStatus = false")
    Set<Long> findUserIdsWithHiddenOnlineStatus(@Param("userIds") Collection<Long> userIds);
}
