package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "friends",
    uniqueConstraints = @UniqueConstraint(columnNames = {"userId", "friendId"}),
    indexes = {
        @Index(name = "idx_friend_user_id", columnList = "userId"),
        @Index(name = "idx_friend_friend_id", columnList = "friendId"),
        @Index(name = "idx_friend_status", columnList = "status")
    })
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Friend extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "userId", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "friendId", nullable = false)
    private User friend;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private FriendStatus status = FriendStatus.PENDING;

    @Column(nullable = false)
    private Long requestedBy;

    // Custom display name set by the user for this friend (visible only to the user)
    @Column(length = 100)
    private String nickname;

    // Message sent with the friend request
    @Column(length = 250)
    private String requestMessage;

    public enum FriendStatus {
        PENDING,
        ACCEPTED,
        REJECTED,
        BLOCKED
    }
}
