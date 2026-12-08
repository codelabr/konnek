package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "polls", indexes = {
    @Index(name = "idx_poll_room", columnList = "room_id"),
    @Index(name = "idx_poll_creator", columnList = "creator_id"),
    @Index(name = "idx_poll_message", columnList = "message_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Poll extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = false)
    private Room room;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "creator_id", nullable = false)
    private User creator;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "message_id")
    private Message message;

    @Column(nullable = false, length = 500)
    private String question;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isAnonymous = false;

    private Instant expiresAt;

    private Instant closedAt;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isDeleted = false;

    @OneToMany(mappedBy = "poll", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private Set<PollOption> options = new HashSet<>();

    public boolean isActive() {
        if (closedAt != null) return false;
        if (isDeleted) return false;
        if (expiresAt != null && Instant.now().isAfter(expiresAt)) return false;
        return true;
    }

    public int getTotalVotes() {
        return options.stream()
                .mapToInt(opt -> opt.getVotes().size())
                .sum();
    }

    public void addOption(PollOption option) {
        options.add(option);
        option.setPoll(this);
    }

}
