package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.ExternalContact;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ExternalContactRepository extends JpaRepository<ExternalContact, Long> {

    /**
     * Find all contacts for a user
     */
    List<ExternalContact> findByUserIdOrderByNameAsc(Long userId);

    /**
     * Find all contacts for a user with pagination
     */
    Page<ExternalContact> findByUserId(Long userId, Pageable pageable);

    /**
     * Find a contact by user and phone number
     */
    Optional<ExternalContact> findByUserIdAndPhoneNumber(Long userId, String phoneNumber);

    /**
     * Search contacts by name or phone number
     */
    @Query("SELECT c FROM ExternalContact c WHERE c.user.id = :userId " +
           "AND (LOWER(c.name) LIKE LOWER(CONCAT('%', :query, '%')) " +
           "OR c.phoneNumber LIKE CONCAT('%', :query, '%'))")
    List<ExternalContact> searchContacts(@Param("userId") Long userId, @Param("query") String query);

    /**
     * Check if a contact exists for a user with a specific phone number
     */
    boolean existsByUserIdAndPhoneNumber(Long userId, String phoneNumber);

    /**
     * Count contacts for a user
     */
    long countByUserId(Long userId);

}
