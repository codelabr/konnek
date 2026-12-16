package com.codelabr.chatserver.domain;

import java.util.HashSet;
import java.util.Set;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import com.codelabr.chatserver.service.RoomMembershipListener;
import jakarta.persistence.EntityListeners;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@EntityListeners(RoomMembershipListener.class)
@Table(name = "rooms", indexes = {
    @Index(name = "idx_room_type", columnList = "type")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Room extends BaseEntity {

    @Column(nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private RoomType type;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_id", nullable = false)
    private User createdBy;

    private String avatarUrl;

    @Column(columnDefinition = "INTEGER DEFAULT 50")
    @Builder.Default
    private Integer avatarPositionX = 50; // Horizontal position percentage (0-100)

    @Column(columnDefinition = "INTEGER DEFAULT 50")
    @Builder.Default
    private Integer avatarPositionY = 50; // Vertical position percentage (0-100)

    @Column(columnDefinition = "DOUBLE DEFAULT 1.0")
    @Builder.Default
    private Double avatarZoom = 1.0; // Zoom level (1.0-3.0)

    private String description;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isEncrypted = false;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isArchived = false;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isPublic = false;

    /** Per-room opt-out of LLM summaries (set by a DM participant, the room creator or an admin). */
    @Column(nullable = false)
    @Builder.Default
    private Boolean summariesDisabled = false;

    @Column(name = "font_style")
    private String fontStyle;

    @ManyToMany
    @JoinTable(
        name = "room_participants",
        joinColumns = @JoinColumn(name = "room_id"),
        inverseJoinColumns = @JoinColumn(name = "user_id")
    )
    @Builder.Default
    private Set<User> participants = new HashSet<>();

    @OneToMany(mappedBy = "room")
    @Builder.Default
    private Set<Message> messages = new HashSet<>();

    public enum RoomType {
        DIRECT,     // 1-on-1 chat
        GROUP,      // Small group
        CHANNEL     // Large channel/broadcast
    }

    public void addParticipant(User user) {
        participants.add(user);
        user.getRooms().add(this);
    }

    public void removeParticipant(User user) {
        participants.remove(user);
        user.getRooms().remove(this);
    }
}
