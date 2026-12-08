package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "locations", indexes = {
    @Index(name = "idx_location_message", columnList = "message_id"),
    @Index(name = "idx_location_user", columnList = "user_id"),
    @Index(name = "idx_location_live", columnList = "isLive"),
    @Index(name = "idx_location_status", columnList = "status"),
    @Index(name = "idx_location_room", columnList = "room_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Location extends BaseEntity {

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "message_id", nullable = false)
    private Message message;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = false)
    private Room room;

    @Column(nullable = false)
    private Double latitude;

    @Column(nullable = false)
    private Double longitude;

    private Double accuracy;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isLive = false;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private LocationStatus status = LocationStatus.ACTIVE;

    // Duration in minutes for live location (null for current location)
    private Integer durationMinutes;

    // When the location sharing started
    @Column(nullable = false)
    private Instant startedAt;

    // When the location sharing ended (null if still active)
    private Instant endedAt;

    // For backwards compatibility - same as startedAt + durationMinutes
    private Instant expiresAt;

    // Last time the position was updated
    private Instant lastUpdate;

    // Reason for ending (null if still active or for current location)
    @Enumerated(EnumType.STRING)
    private LocationEndReason endReason;

    // Location history points for live location replay
    @OneToMany(mappedBy = "location", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("recordedAt ASC")
    @Builder.Default
    private List<LocationPoint> points = new ArrayList<>();

    public enum LocationStatus {
        ACTIVE,
        ENDED
    }

    public enum LocationEndReason {
        EXPIRED,    // Duration reached
        STOPPED,    // User manually stopped
        OFFLINE     // User went offline
    }

    // Helper method to add a location point
    public void addPoint(Double latitude, Double longitude, Double accuracy) {
        LocationPoint point = LocationPoint.builder()
                .location(this)
                .latitude(latitude)
                .longitude(longitude)
                .accuracy(accuracy)
                .recordedAt(Instant.now())
                .build();
        this.points.add(point);
        this.latitude = latitude;
        this.longitude = longitude;
        this.accuracy = accuracy;
        this.lastUpdate = Instant.now();
    }

    // Helper method to end location sharing
    public void endSharing(LocationEndReason reason) {
        this.status = LocationStatus.ENDED;
        this.endedAt = Instant.now();
        this.endReason = reason;
    }

    // Helper method to check if sharing has expired
    public boolean isExpired() {
        if (!isLive || expiresAt == null) {
            return false;
        }
        return Instant.now().isAfter(expiresAt);
    }
}
