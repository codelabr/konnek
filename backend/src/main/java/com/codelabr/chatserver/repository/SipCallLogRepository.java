package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.SipCallLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface SipCallLogRepository extends JpaRepository<SipCallLog, Long> {

    /**
     * Find call history for a user (excluding deleted)
     */
    @Query("SELECT c FROM SipCallLog c WHERE c.user.id = :userId AND c.deletedAt IS NULL ORDER BY c.createdAt DESC")
    Page<SipCallLog> findCallHistoryForUser(@Param("userId") Long userId, Pageable pageable);

    /**
     * Find call history before a cursor (for pagination)
     */
    @Query("SELECT c FROM SipCallLog c WHERE c.user.id = :userId AND c.deletedAt IS NULL " +
           "AND c.createdAt < :cursor ORDER BY c.createdAt DESC")
    List<SipCallLog> findCallHistoryBeforeCursor(@Param("userId") Long userId,
                                                  @Param("cursor") Instant cursor,
                                                  Pageable pageable);

    /**
     * Find call history after a cursor (for pagination)
     */
    @Query("SELECT c FROM SipCallLog c WHERE c.user.id = :userId AND c.deletedAt IS NULL " +
           "AND c.createdAt > :cursor ORDER BY c.createdAt ASC")
    List<SipCallLog> findCallHistoryAfterCursor(@Param("userId") Long userId,
                                                 @Param("cursor") Instant cursor,
                                                 Pageable pageable);

    /**
     * Find missed calls for a user
     */
    @Query("SELECT c FROM SipCallLog c WHERE c.user.id = :userId AND c.deletedAt IS NULL " +
           "AND c.direction = 'INBOUND' AND c.status = 'MISSED' ORDER BY c.createdAt DESC")
    List<SipCallLog> findMissedCallsForUser(@Param("userId") Long userId);

    /**
     * Count missed calls since a given time
     */
    @Query("SELECT COUNT(c) FROM SipCallLog c WHERE c.user.id = :userId AND c.deletedAt IS NULL " +
           "AND c.direction = 'INBOUND' AND c.status = 'MISSED' AND c.createdAt > :since")
    long countMissedCallsSince(@Param("userId") Long userId, @Param("since") Instant since);

    /**
     * Find calls with a specific phone number
     */
    @Query("SELECT c FROM SipCallLog c WHERE c.user.id = :userId AND c.phoneNumber = :phoneNumber " +
           "AND c.deletedAt IS NULL ORDER BY c.createdAt DESC")
    List<SipCallLog> findCallsWithPhoneNumber(@Param("userId") Long userId, @Param("phoneNumber") String phoneNumber);
}
