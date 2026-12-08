package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.LocationPoint;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LocationPointDTO {
    private Long id;
    private Double latitude;
    private Double longitude;
    private Double accuracy;
    private Instant recordedAt;

    public static LocationPointDTO fromEntity(LocationPoint point) {
        return LocationPointDTO.builder()
                .id(point.getId())
                .latitude(point.getLatitude())
                .longitude(point.getLongitude())
                .accuracy(point.getAccuracy())
                .recordedAt(point.getRecordedAt())
                .build();
    }
}
