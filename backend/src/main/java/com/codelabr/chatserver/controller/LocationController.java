package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.LocationDTO;
import com.codelabr.chatserver.dto.LocationPointDTO;
import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.service.LocationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/locations")
@RequiredArgsConstructor
public class LocationController {

    private final LocationService locationService;

    /**
     * Share current location (one-time)
     */
    @PostMapping("/current")
    public ResponseEntity<MessageDTO> shareCurrentLocation(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody ShareLocationRequest request
    ) {
        String keycloakId = jwt.getSubject();
        MessageDTO message = locationService.shareCurrentLocation(
                keycloakId,
                request.getRoomId(),
                request.getLatitude(),
                request.getLongitude(),
                request.getAccuracy()
        );
        return ResponseEntity.ok(message);
    }

    /**
     * Start live location sharing
     */
    @PostMapping("/live/start")
    public ResponseEntity<MessageDTO> startLiveLocation(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody StartLiveLocationRequest request
    ) {
        String keycloakId = jwt.getSubject();
        MessageDTO message = locationService.startLiveLocation(
                keycloakId,
                request.getRoomId(),
                request.getLatitude(),
                request.getLongitude(),
                request.getAccuracy(),
                request.getDurationMinutes()
        );
        return ResponseEntity.ok(message);
    }

    /**
     * Update live location position
     */
    @PutMapping("/{locationId}/update")
    public ResponseEntity<Void> updateLiveLocation(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long locationId,
            @RequestBody UpdateLocationRequest request
    ) {
        String keycloakId = jwt.getSubject();
        locationService.updateLiveLocation(
                keycloakId,
                locationId,
                request.getLatitude(),
                request.getLongitude(),
                request.getAccuracy()
        );
        return ResponseEntity.ok().build();
    }

    /**
     * Stop live location sharing
     */
    @PostMapping("/{locationId}/stop")
    public ResponseEntity<Void> stopLiveLocation(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long locationId
    ) {
        String keycloakId = jwt.getSubject();
        locationService.stopLiveLocation(keycloakId, locationId);
        return ResponseEntity.ok().build();
    }

    /**
     * Get location with full history for replay
     */
    @GetMapping("/{locationId}")
    public ResponseEntity<LocationDTO> getLocation(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long locationId
    ) {
        LocationDTO location = locationService.getLocationWithHistory(jwt.getSubject(), locationId);
        return ResponseEntity.ok(location);
    }

    /**
     * Get location points for a time range
     */
    @GetMapping("/{locationId}/points")
    public ResponseEntity<List<LocationPointDTO>> getLocationPoints(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long locationId,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to
    ) {
        if (from == null) {
            from = Instant.EPOCH;
        }
        if (to == null) {
            to = Instant.now();
        }
        List<LocationPointDTO> points = locationService.getLocationPoints(jwt.getSubject(), locationId, from, to);
        return ResponseEntity.ok(points);
    }

    /**
     * Get active live locations for current user
     */
    @GetMapping("/active")
    public ResponseEntity<List<LocationDTO>> getActiveLiveLocations(@AuthenticationPrincipal Jwt jwt) {
        String keycloakId = jwt.getSubject();
        List<LocationDTO> locations = locationService.getActiveLiveLocationsForUser(keycloakId);
        return ResponseEntity.ok(locations);
    }

    // Request DTOs
    @lombok.Data
    public static class ShareLocationRequest {
        private Long roomId;
        private Double latitude;
        private Double longitude;
        private Double accuracy;
    }

    @lombok.Data
    public static class StartLiveLocationRequest {
        private Long roomId;
        private Double latitude;
        private Double longitude;
        private Double accuracy;
        private Integer durationMinutes;
    }

    @lombok.Data
    public static class UpdateLocationRequest {
        private Double latitude;
        private Double longitude;
        private Double accuracy;
    }
}
