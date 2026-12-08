package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.Friend;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public interface FriendRepository extends JpaRepository<Friend, Long> {

    /**
     * Find friendship where user is the owner (single direction)
     */
    @Query("SELECT f FROM Friend f WHERE f.user.id = :userId AND f.friend.id = :friendId")
    Optional<Friend> findByUserIdAndFriendId(@Param("userId") Long userId, @Param("friendId") Long friendId);

    /**
     * Find any friendship between two users (either direction) - returns first found
     */
    @Query("SELECT f FROM Friend f WHERE (f.user.id = :userId1 AND f.friend.id = :userId2) OR (f.user.id = :userId2 AND f.friend.id = :userId1) ORDER BY f.createdAt ASC")
    List<Friend> findAnyFriendshipBetweenUsers(@Param("userId1") Long userId1, @Param("userId2") Long userId2);

    /**
     * Find friendships where user is involved (either as user or friend field) with given status
     */
    @Query("SELECT f FROM Friend f WHERE (f.user.id = :userId OR f.friend.id = :userId) AND f.status = :status")
    List<Friend> findByUserIdAndStatus(@Param("userId") Long userId, @Param("status") Friend.FriendStatus status);

    @Query("SELECT f FROM Friend f WHERE f.friend.id = :userId AND f.status = 'PENDING'")
    List<Friend> findPendingRequestsForUser(@Param("userId") Long userId);

    @Query("SELECT f FROM Friend f WHERE ((f.user.id = :userId AND f.friend.id = :otherUserId) OR (f.user.id = :otherUserId AND f.friend.id = :userId)) AND f.status = 'BLOCKED'")
    List<Friend> findBlockedRelationship(@Param("userId") Long userId, @Param("otherUserId") Long otherUserId);

    @Query("SELECT CASE WHEN COUNT(f) > 0 THEN true ELSE false END FROM Friend f WHERE ((f.user.id = :userId AND f.friend.id = :otherUserId) OR (f.user.id = :otherUserId AND f.friend.id = :userId)) AND f.status = 'BLOCKED'")
    boolean isBlocked(@Param("userId") Long userId, @Param("otherUserId") Long otherUserId);

    @Query("SELECT f FROM Friend f WHERE f.user.id = :userId AND f.requestedBy = :userId AND f.status = 'PENDING'")
    List<Friend> findSentRequestsByUser(@Param("userId") Long userId);

    /**
     * Get pending sent requests as a map of target user ID to Friend record.
     * Used for efficient lookup when searching strangers.
     */
    @Query("SELECT f FROM Friend f WHERE f.user.id = :userId AND f.requestedBy = :userId AND f.status = 'PENDING' AND f.friend.id IN :targetUserIds")
    List<Friend> findPendingSentRequestsToUsers(@Param("userId") Long userId, @Param("targetUserIds") Set<Long> targetUserIds);

    /**
     * Get pending received requests from specific users.
     * Used for efficient lookup when searching strangers - to show "Request Received" indicator.
     */
    @Query("SELECT f FROM Friend f WHERE f.friend.id = :userId AND f.status = 'PENDING' AND f.user.id IN :senderUserIds")
    List<Friend> findPendingReceivedRequestsFromUsers(@Param("userId") Long userId, @Param("senderUserIds") Set<Long> senderUserIds);

    @Query("SELECT f FROM Friend f WHERE ((f.user.id = :userId AND f.friend.id = :friendId) OR (f.user.id = :friendId AND f.friend.id = :userId)) AND f.status = 'ACCEPTED'")
    List<Friend> findAcceptedFriendship(@Param("userId") Long userId, @Param("friendId") Long friendId);

    /**
     * Get all accepted friend IDs for a user (both directions of friendship)
     */
    @Query("SELECT CASE WHEN f.user.id = :userId THEN f.friend.id ELSE f.user.id END FROM Friend f WHERE (f.user.id = :userId OR f.friend.id = :userId) AND f.status = 'ACCEPTED'")
    Set<Long> findAcceptedFriendIds(@Param("userId") Long userId);

    /**
     * Check if two users are friends (accepted status)
     */
    @Query("SELECT CASE WHEN COUNT(f) > 0 THEN true ELSE false END FROM Friend f WHERE ((f.user.id = :userId1 AND f.friend.id = :userId2) OR (f.user.id = :userId2 AND f.friend.id = :userId1)) AND f.status = 'ACCEPTED'")
    boolean areFriends(@Param("userId1") Long userId1, @Param("userId2") Long userId2);

    /**
     * Find friendship where the specific user is the owner (for nickname updates)
     */
    @Query("SELECT f FROM Friend f WHERE f.user.id = :userId AND f.friend.id = :friendId")
    Optional<Friend> findByOwnerAndFriend(@Param("userId") Long userId, @Param("friendId") Long friendId);

    /**
     * Get accepted friendships with pagination.
     * Returns Friend entities - caller should extract the "other" user.
     */
    @Query("SELECT f FROM Friend f " +
           "JOIN FETCH f.user JOIN FETCH f.friend " +
           "WHERE (f.user.id = :userId OR f.friend.id = :userId) AND f.status = 'ACCEPTED'")
    List<Friend> findAcceptedFriendshipsPageable(@Param("userId") Long userId,
                                                  org.springframework.data.domain.Pageable pageable);

    /**
     * Count accepted friends for a user.
     */
    @Query("SELECT COUNT(f) FROM Friend f " +
           "WHERE (f.user.id = :userId OR f.friend.id = :userId) AND f.status = 'ACCEPTED'")
    long countAcceptedFriends(@Param("userId") Long userId);

    /**
     * Search accepted friendships by keyword with pagination.
     * Returns Friend entities - caller should extract the "other" user.
     */
    @Query("SELECT f FROM Friend f " +
           "JOIN FETCH f.user JOIN FETCH f.friend " +
           "WHERE (f.user.id = :userId OR f.friend.id = :userId) AND f.status = 'ACCEPTED' " +
           "AND ((f.user.id = :userId AND (LOWER(f.friend.displayName) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(f.friend.username) LIKE LOWER(CONCAT('%', :query, '%')))) " +
           "OR (f.friend.id = :userId AND (LOWER(f.user.displayName) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(f.user.username) LIKE LOWER(CONCAT('%', :query, '%')))))")
    List<Friend> searchAcceptedFriendships(@Param("userId") Long userId, @Param("query") String query,
                                            org.springframework.data.domain.Pageable pageable);

    /**
     * Count accepted friends matching search query.
     */
    @Query("SELECT COUNT(f) FROM Friend f " +
           "WHERE (f.user.id = :userId OR f.friend.id = :userId) AND f.status = 'ACCEPTED' " +
           "AND ((f.user.id = :userId AND (LOWER(f.friend.displayName) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(f.friend.username) LIKE LOWER(CONCAT('%', :query, '%')))) " +
           "OR (f.friend.id = :userId AND (LOWER(f.user.displayName) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(f.user.username) LIKE LOWER(CONCAT('%', :query, '%')))))")
    long countSearchAcceptedFriends(@Param("userId") Long userId, @Param("query") String query);

    /**
     * Get nicknames that the user has set for multiple friends.
     * Returns Friend entities where the user is the owner and has set a nickname.
     * Used for batch lookup when enriching room participants.
     */
    @Query("SELECT f FROM Friend f WHERE f.user.id = :userId AND f.friend.id IN :friendIds AND f.nickname IS NOT NULL")
    List<Friend> findNicknamesForFriends(@Param("userId") Long userId, @Param("friendIds") Set<Long> friendIds);
}
