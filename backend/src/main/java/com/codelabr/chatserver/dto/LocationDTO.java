package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Location;
import lombok.*;

import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LocationDTO {
    private Long id;
    private Long locationShareId; // Alias for id, used by frontend
    private Double latitude;
    private Double longitude;
    private Double accuracy;
    private Boolean isLive;
    private String status; // ACTIVE or ENDED
    private Integer durationMinutes;
    private Instant startedAt;
    private Instant endedAt;
    private Instant expiresAt;
    private Instant lastUpdate;
    private Instant updatedAt; // Alias for lastUpdate, used by frontend
    private String endReason;
    private List<LocationPointDTO> points;

    public static LocationDTO fromEntity(Location location) {
        return fromEntity(location, false);
    }

    public static LocationDTO fromEntity(Location location, boolean includePoints) {
        LocationDTOBuilder builder = LocationDTO.builder()
                .id(location.getId())
                .locationShareId(location.getId())
                .latitude(location.getLatitude())
                .longitude(location.getLongitude())
                .accuracy(location.getAccuracy())
                .isLive(location.getIsLive())
                .status(location.getStatus() != null ? location.getStatus().name() : null)
                .durationMinutes(location.getDurationMinutes())
                .startedAt(location.getStartedAt())
                .endedAt(location.getEndedAt())
                .expiresAt(location.getExpiresAt())
                .lastUpdate(location.getLastUpdate())
                .updatedAt(location.getLastUpdate())
                .endReason(location.getEndReason() != null ? location.getEndReason().name() : null);

        if (includePoints && location.getPoints() != null) {
            builder.points(location.getPoints().stream()
                    .map(LocationPointDTO::fromEntity)
                    .collect(Collectors.toList()));
        }

        return builder.build();
    }

    // For embedding in message content
    public static LocationDTO forMessageContent(Location location) {
        return LocationDTO.builder()
                .locationShareId(location.getId())
                .latitude(location.getLatitude())
                .longitude(location.getLongitude())
                .status(location.getStatus() != null ? location.getStatus().name() : null)
                .durationMinutes(location.getDurationMinutes())
                .startedAt(location.getStartedAt())
                .endedAt(location.getEndedAt())
                .updatedAt(location.getLastUpdate())
                .build();
    }
}
