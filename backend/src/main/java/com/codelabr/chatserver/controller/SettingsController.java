package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.AdminProfileDTO;
import com.codelabr.chatserver.dto.CacheClearResultDTO;
import com.codelabr.chatserver.dto.CleanupRequest;
import com.codelabr.chatserver.dto.CleanupResultDTO;
import com.codelabr.chatserver.dto.IntegrationSettingsDTO;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.dto.SystemInfoDTO;
import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.service.ClientSettingsService;
import com.codelabr.chatserver.service.MaintenanceService;
import com.codelabr.chatserver.service.SettingsService;
import com.codelabr.chatserver.summary.RoomSummaryMaintenance;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/settings")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class SettingsController {

    private final SettingsService settingsService;
    private final MaintenanceService maintenanceService;
    private final AuditService auditService;
    private final ClientSettingsService clientSettingsService;
    private final RoomSummaryMaintenance roomSummaryMaintenance;

    @GetMapping("/profile")
    public ResponseEntity<AdminProfileDTO> getAdminProfile(@AuthenticationPrincipal Jwt jwt) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return ResponseEntity.ok(settingsService.getAdminProfile(jwt,
                authentication != null ? authentication.getAuthorities() : List.of()));
    }

    @GetMapping("/server")
    public ResponseEntity<ServerSettingsDTO> getServerSettings() {
        return ResponseEntity.ok(settingsService.getServerSettings());
    }

    @PutMapping("/server")
    public ResponseEntity<ServerSettingsDTO> updateServerSettings(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ServerSettingsDTO settings) {
        ServerSettingsDTO updated = settingsService.updateServerSettings(jwt.getSubject(), settings);
        auditService.record(AuditService.SETTINGS_SERVER_UPDATED, "SETTINGS", "server", null);
        // After the commit (the service call above), so open clients apply the new values at once
        clientSettingsService.broadcastUpdate();
        return ResponseEntity.ok(updated);
    }

    @GetMapping("/integrations")
    public ResponseEntity<IntegrationSettingsDTO> getIntegrationSettings() {
        return ResponseEntity.ok(settingsService.getIntegrationSettings());
    }

    @PostMapping("/test-connection/{service}")
    public ResponseEntity<Map<String, Object>> testConnection(@PathVariable String service) {
        return ResponseEntity.ok(settingsService.testConnection(service));
    }

    @GetMapping("/system-info")
    public ResponseEntity<SystemInfoDTO> getSystemInfo() {
        return ResponseEntity.ok(settingsService.getSystemInfo());
    }

    @PostMapping("/maintenance/cleanup")
    public ResponseEntity<CleanupResultDTO> runCleanup(@RequestBody CleanupRequest request) {
        CleanupResultDTO result = maintenanceService.runCleanup(request);
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("trigger", "manual");
        details.put("deleteOldMessages", request.deleteOldMessages());
        details.put("deleteUnusedMedia", request.deleteUnusedMedia());
        details.put("archiveInactiveRooms", request.archiveInactiveRooms());
        details.put("messagesDeleted", result.messagesDeleted());
        details.put("mediaDeleted", result.mediaDeleted());
        details.put("mediaBytesFreed", result.mediaBytesFreed());
        details.put("roomsArchived", result.roomsArchived());
        details.put("failures", result.failures());
        details.put("incomplete", result.incomplete());
        auditService.record(AuditService.MAINTENANCE_CLEANUP, "SYSTEM", null, details);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/maintenance/cache/clear")
    public ResponseEntity<CacheClearResultDTO> clearCache() {
        CacheClearResultDTO result = maintenanceService.clearCaches();
        auditService.record(AuditService.MAINTENANCE_CACHE_CLEAR, "SYSTEM", null,
                Map.of("keysRemoved", result.keysRemoved(), "keysRemovedByPattern", result.keysRemovedByPattern()));
        return ResponseEntity.ok(result);
    }

    /** "Delete all summaries": removes every room summary segment; returns how many were deleted. */
    @DeleteMapping("/summaries")
    public ResponseEntity<Map<String, Long>> deleteAllSummaries() {
        long deleted = roomSummaryMaintenance.deleteAll();
        auditService.record(AuditService.ROOM_SUMMARIES_PURGED, "SYSTEM", null, Map.of("segmentsDeleted", deleted));
        return ResponseEntity.ok(Map.of("segmentsDeleted", deleted));
    }
}
