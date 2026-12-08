package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "reactions",
    indexes = {
        @Index(name = "idx_reaction_message", columnList = "message_id"),
        @Index(name = "idx_reaction_user", columnList = "user_id")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_message_user", columnNames = {"message_id", "user_id"})
    }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Reaction extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "message_id", nullable = false)
    private Message message;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false)
    private String emoji;
}
