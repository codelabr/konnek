package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "group_calls", indexes = {
    @Index(name = "idx_group_call_room", columnList = "room_id"),
    @Index(name = "idx_group_call_started_by", columnList = "started_by_id"),
    @Index(name = "idx_group_call_status", columnList = "status"),
    @Index(name = "idx_group_call_created_at", columnList = "createdAt")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupCall extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = false)
    private Room room;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "started_by_id", nullable = false)
    private User startedBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CallType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private GroupCallStatus status = GroupCallStatus.RINGING;

    @Column(nullable = false, unique = true)
    private String livekitRoomName;

    // When the ringing phase ends and call becomes active
    private Instant activeAt;

    // When call ended
    private Instant endedAt;

    @OneToMany(mappedBy = "groupCall", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<GroupCallParticipant> participants = new ArrayList<>();

    public enum CallType {
        AUDIO,
        VIDEO
    }

    public enum GroupCallStatus {
        RINGING,    // Initial phase - ringing online members (60 seconds)
        ACTIVE,     // Call is active, members can join
        ENDED       // Call has ended
    }
}
