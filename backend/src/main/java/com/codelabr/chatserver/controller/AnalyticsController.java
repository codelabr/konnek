package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.AnalyticsService;
import com.codelabr.chatserver.service.AnalyticsService.Range;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

/**
 * Analytics for the admin portal. {@code from}/{@code to} are UTC instants (ISO 8601, e.g.
 * {@code 2026-11-01T00:00:00Z}; default: the last 30 days); {@code tz} is the viewer's IANA time zone
 * (default UTC) in which day and hour series are grouped.
 */
@RestController
@RequestMapping("/api/analytics")
@RequiredArgsConstructor
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    @GetMapping("/overview")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<Map<String, Object>> getOverview(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String tz) {
        return ResponseEntity.ok(analyticsService.getOverview(Range.of(from, to, tz, Instant.now())));
    }

    @GetMapping("/users")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<Map<String, Object>> getUserAnalytics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String tz) {
        return ResponseEntity.ok(analyticsService.getUserAnalytics(Range.of(from, to, tz, Instant.now())));
    }

    @GetMapping("/messages")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<Map<String, Object>> getMessageAnalytics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String tz) {
        return ResponseEntity.ok(analyticsService.getMessageAnalytics(Range.of(from, to, tz, Instant.now())));
    }

    @GetMapping("/rooms")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<Map<String, Object>> getRoomAnalytics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String tz) {
        return ResponseEntity.ok(analyticsService.getRoomAnalytics(Range.of(from, to, tz, Instant.now())));
    }

    @GetMapping("/media")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<Map<String, Object>> getMediaAnalytics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String tz) {
        return ResponseEntity.ok(analyticsService.getMediaAnalytics(Range.of(from, to, tz, Instant.now())));
    }
}
