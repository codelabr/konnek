package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.UserClassification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserClassificationRepository extends JpaRepository<UserClassification, Long> {

    /**
     * Find all classifications for a user, ordered by sortOrder
     */
    @Query("SELECT c FROM UserClassification c WHERE c.user.id = :userId ORDER BY c.sortOrder ASC, c.createdAt ASC")
    List<UserClassification> findByUserIdOrderBySortOrder(@Param("userId") Long userId);

    /**
     * Find a specific classification by id and user
     */
    @Query("SELECT c FROM UserClassification c WHERE c.id = :id AND c.user.id = :userId")
    Optional<UserClassification> findByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

    /**
     * Check if a classification name already exists for a user
     */
    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN true ELSE false END FROM UserClassification c WHERE c.user.id = :userId AND LOWER(c.name) = LOWER(:name)")
    boolean existsByUserIdAndNameIgnoreCase(@Param("userId") Long userId, @Param("name") String name);

    /**
     * Check if a classification name already exists for a user, excluding a specific id
     */
    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN true ELSE false END FROM UserClassification c WHERE c.user.id = :userId AND LOWER(c.name) = LOWER(:name) AND c.id <> :excludeId")
    boolean existsByUserIdAndNameIgnoreCaseExcludingId(@Param("userId") Long userId, @Param("name") String name, @Param("excludeId") Long excludeId);

    /**
     * Get the maximum sortOrder for a user's classifications
     */
    @Query("SELECT COALESCE(MAX(c.sortOrder), 0) FROM UserClassification c WHERE c.user.id = :userId")
    Integer findMaxSortOrderByUserId(@Param("userId") Long userId);

    /**
     * Count classifications for a user
     */
    @Query("SELECT COUNT(c) FROM UserClassification c WHERE c.user.id = :userId")
    long countByUserId(@Param("userId") Long userId);

    /**
     * Delete a classification and clear references in UserRoomSettings
     */
    @Modifying
    @Query("UPDATE UserRoomSettings urs SET urs.classification = null WHERE urs.classification.id = :classificationId")
    void clearClassificationReferences(@Param("classificationId") Long classificationId);
}
