package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Tracks per-user message deletions ("delete for me" functionality).
 * When a user deletes a message for themselves, a record is created here.
 * The message remains visible to other users unless deleted for everyone.
 */
@Entity
@Table(name = "message_user_deletions",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_message_user_deletion",
                columnNames = {"message_id", "user_id"}
        ))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MessageUserDeletion extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "message_id", nullable = false)
    private Message message;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "deleted_at", nullable = false)
    private Instant deletedAt;
}
