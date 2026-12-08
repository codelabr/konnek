package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {

    long countByStatusNot(User.UserStatus status);

    Optional<User> findByKeycloakId(String keycloakId);

    /** Admin user table: optional search (username, display name, email) and presence filter. */
    @Query("""
            SELECT u FROM User u
            WHERE (:search IS NULL OR LOWER(u.username) LIKE :search OR LOWER(u.displayName) LIKE :search
                   OR LOWER(u.email) LIKE :search)
            AND (:status IS NULL OR u.status = :status)
            """)
    Page<User> searchForAdmin(@Param("search") String search, @Param("status") User.UserStatus status,
                              Pageable pageable);

    boolean existsByUsername(String username);

    @Query("SELECT u FROM User u WHERE " +
           "LOWER(u.username) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(u.displayName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(u.phone) LIKE LOWER(CONCAT('%', :query, '%'))")
    List<User> searchUsers(@Param("query") String query);

    /**
     * Search users by keyword with pagination, excluding specific user IDs.
     * Used for chat user search to find non-friends.
     */
    @Query("SELECT u FROM User u WHERE u.id NOT IN :excludeIds AND " +
           "(LOWER(u.username) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(u.displayName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(u.phone) LIKE LOWER(CONCAT('%', :query, '%'))) " +
           "ORDER BY u.displayName ASC")
    List<User> searchUsersExcluding(@Param("query") String query, @Param("excludeIds") Set<Long> excludeIds,
                                     org.springframework.data.domain.Pageable pageable);

    /**
     * Count users matching search excluding specific IDs.
     */
    @Query("SELECT COUNT(u) FROM User u WHERE u.id NOT IN :excludeIds AND " +
           "(LOWER(u.username) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(u.displayName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(u.phone) LIKE LOWER(CONCAT('%', :query, '%')))")
    long countSearchUsersExcluding(@Param("query") String query, @Param("excludeIds") Set<Long> excludeIds);

    /**
     * Get all users excluding specific IDs with pagination (for default load without search).
     */
    @Query("SELECT u FROM User u WHERE u.id NOT IN :excludeIds ORDER BY u.displayName ASC")
    List<User> findAllExcluding(@Param("excludeIds") Set<Long> excludeIds, org.springframework.data.domain.Pageable pageable);

    /**
     * Count all users excluding specific IDs.
     */
    @Query("SELECT COUNT(u) FROM User u WHERE u.id NOT IN :excludeIds")
    long countAllExcluding(@Param("excludeIds") Set<Long> excludeIds);

    /**
     * Get keycloakIds for multiple userIds (for WebSocket user destinations)
     */
    @Query("SELECT u.keycloakId FROM User u WHERE u.id IN :userIds")
    List<String> findKeycloakIdsByUserIds(@Param("userIds") Set<Long> userIds);

    /**
     * Get keycloakId for a single userId
     */
    @Query("SELECT u.keycloakId FROM User u WHERE u.id = :userId")
    Optional<String> findKeycloakIdByUserId(@Param("userId") Long userId);

    /**
     * Get users by their IDs with status and lastSeen for presence batch loading
     */
    @Query("SELECT u FROM User u WHERE u.id IN :userIds")
    List<User> findByIds(@Param("userIds") Set<Long> userIds);

    /**
     * Ids of users whose stored status is not the given one (the presence sweep passes OFFLINE), in id order
     * after {@code afterId}: keyset pages for chunked processing.
     */
    @Query("SELECT u.id FROM User u WHERE u.status <> :status AND u.id > :afterId ORDER BY u.id")
    List<Long> findIdsWithStatusNotAfter(@Param("status") User.UserStatus status,
                                         @Param("afterId") Long afterId,
                                         Pageable page);

    /**
     * Directly update user status and lastSeen without version check.
     * This bypasses optimistic locking to prevent concurrent presence update conflicts.
     */
    @Modifying
    @Query("UPDATE User u SET u.status = :status, u.lastSeen = :lastSeen WHERE u.keycloakId = :keycloakId")
    int updateStatusByKeycloakId(@Param("keycloakId") String keycloakId,
                                  @Param("status") User.UserStatus status,
                                  @Param("lastSeen") Instant lastSeen);

    /**
     * Find users whose phone number matches any of the given normalized numbers.
     * Used for flexible phone number matching with different formats.
     */
    @Query("SELECT u FROM User u WHERE u.phone IN :phoneNumbers")
    List<User> findByPhoneIn(@Param("phoneNumbers") List<String> phoneNumbers);

    // ====== Analytics aggregation queries ======

    @Query("SELECT COUNT(u) FROM User u WHERE u.createdAt > :from AND u.createdAt < :to")
    long countUsersCreatedBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query(value = """
            SELECT DATE(u.created_at) AS day, COUNT(*) AS cnt
            FROM users u WHERE u.created_at > :fromDate AND u.created_at < :toDate
            GROUP BY DATE(u.created_at) ORDER BY day
            """, nativeQuery = true)
    List<Object[]> countUsersGroupedByDay(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);
}
