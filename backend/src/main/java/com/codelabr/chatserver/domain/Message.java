package com.codelabr.chatserver.domain;

import com.codelabr.chatserver.search.MessageSearchListener;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.*;

@Entity
// Keeps the Meilisearch index in sync through the search outbox
@EntityListeners(MessageSearchListener.class)
@Table(name = "messages", indexes = {
    @Index(name = "idx_message_room", columnList = "room_id"),
    // History pages filter by room and order by timestamp; unread counts / cursors scan by room and id
    @Index(name = "idx_message_room_timestamp", columnList = "room_id, timestamp"),
    @Index(name = "idx_message_room_id", columnList = "room_id, id"),
    @Index(name = "idx_message_sender", columnList = "sender_id"),
    @Index(name = "idx_message_timestamp", columnList = "timestamp"),
    @Index(name = "idx_message_thread", columnList = "thread_id"),
    @Index(name = "idx_message_pinned", columnList = "is_pinned, room_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Message extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = false)
    private Room room;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MessageType type;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "json", nullable = false)
    private Map<String, Object> content;

    @Column(nullable = false)
    private Instant timestamp;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "thread_id")
    private Message thread;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isEdited = false;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isDeleted = false;

    private Instant editedAt;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isPinned = false;

    private Instant pinnedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pinned_by_user_id")
    private User pinnedBy;

    @OneToMany(mappedBy = "message", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @BatchSize(size = 30)
    @Builder.Default
    private Set<Reaction> reactions = new HashSet<>();

    @OneToOne(mappedBy = "message", cascade = CascadeType.ALL, orphanRemoval = true)
    private Media media;

    @OneToOne(mappedBy = "message", cascade = CascadeType.ALL, orphanRemoval = true)
    private Location location;

    public enum MessageType {
        TEXT,
        IMAGE,
        IMAGE_GALLERY,
        VIDEO,
        AUDIO,
        FILE,
        LOCATION,
        LIVE_LOCATION,
        POLL,
        SYSTEM,
        CALL,
        GIF
    }
}
