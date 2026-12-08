package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.dto.*;
import com.codelabr.chatserver.service.SipCallLogService;
import com.codelabr.chatserver.service.SipService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/sip")
@RequiredArgsConstructor
public class SipController {

    private final SipService sipService;

    private final AuditService auditService;
    private final SipCallLogService callLogService;

    // ==================== SIP Configuration ====================

    /**
     * Get SIP configuration for the current user (if they have access)
     */
    @GetMapping("/config")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<SipConfigurationDTO> getConfiguration(@AuthenticationPrincipal Jwt jwt) {
        return sipService.getActiveConfiguration(jwt.getSubject())
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Check if current user has SIP access
     */
    @GetMapping("/access")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Boolean>> checkAccess(@AuthenticationPrincipal Jwt jwt) {
        boolean hasAccess = sipService.hasSipAccess(jwt.getSubject());
        return ResponseEntity.ok(Map.of("hasAccess", hasAccess));
    }

    /**
     * Get current user's service code
     */
    @GetMapping("/my-service-code")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserServiceCodeDTO> getMyServiceCode(@AuthenticationPrincipal Jwt jwt) {
        return sipService.getMyServiceCode(jwt.getSubject())
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    // ==================== Admin Endpoints ====================

    /**
     * Get SIP configuration (admin view, without password)
     */
    @GetMapping("/admin/config")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SipConfigurationDTO> getAdminConfiguration() {
        return sipService.getConfiguration()
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Create or update SIP configuration (admin only)
     */
    @PostMapping("/admin/config")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SipConfigurationDTO> saveConfiguration(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody SipConfigurationRequest request) {
        SipConfigurationDTO config = sipService.saveConfiguration(jwt.getSubject(), request);
        auditService.record(AuditService.SIP_CONFIG_UPDATED, "SIP_CONFIGURATION", config.getId(), null);
        return ResponseEntity.ok(config);
    }

    /**
     * Assign service code to a user (admin only)
     */
    @PostMapping("/admin/service-codes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserServiceCodeDTO> assignServiceCode(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UserServiceCodeRequest request) {
        UserServiceCodeDTO serviceCode = sipService.assignServiceCode(jwt.getSubject(), request);
        auditService.record(AuditService.SIP_SERVICE_CODE_ASSIGNED, "USER", serviceCode.getUserId(),
                Map.of("serviceCode", serviceCode.getServiceCode()));
        return ResponseEntity.status(HttpStatus.CREATED).body(serviceCode);
    }

    /**
     * Revoke service code from a user (admin only)
     */
    @DeleteMapping("/admin/service-codes/{userId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> revokeServiceCode(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long userId) {
        sipService.revokeServiceCode(jwt.getSubject(), userId);
        auditService.record(AuditService.SIP_SERVICE_CODE_REVOKED, "USER", userId, null);
        return ResponseEntity.ok().build();
    }

    /**
     * Get all service code assignments (admin only)
     */
    @GetMapping("/admin/service-codes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<UserServiceCodeDTO>> getAllServiceCodes() {
        List<UserServiceCodeDTO> serviceCodes = sipService.getAllServiceCodes();
        return ResponseEntity.ok(serviceCodes);
    }

    // ==================== SIP Call Logs ====================

    /**
     * Log a SIP call
     */
    @PostMapping("/calls")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<SipCallLogDTO> logCall(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody SipCallLogRequest request) {
        SipCallLogDTO callLog = callLogService.logCall(jwt.getSubject(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(callLog);
    }

    /**
     * Update a SIP call log
     */
    @PutMapping("/calls/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<SipCallLogDTO> updateCallLog(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id,
            @Valid @RequestBody SipCallLogRequest request) {
        SipCallLogDTO callLog = callLogService.updateCallLog(jwt.getSubject(), id, request);
        return ResponseEntity.ok(callLog);
    }

    /**
     * Get SIP call history
     */
    @GetMapping("/calls/history")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Page<SipCallLogDTO>> getCallHistory(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Page<SipCallLogDTO> history = callLogService.getCallHistory(
                jwt.getSubject(),
                PageRequest.of(page, size, Sort.by("createdAt").descending())
        );
        return ResponseEntity.ok(history);
    }

    /**
     * Get SIP call history before cursor (for infinite scroll)
     */
    @GetMapping("/calls/history/before")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<SipCallLogDTO>> getCallHistoryBeforeCursor(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String cursor,
            @RequestParam(defaultValue = "20") int size) {
        Instant cursorInstant = Instant.parse(cursor);
        List<SipCallLogDTO> history = callLogService.getCallHistoryBeforeCursor(jwt.getSubject(), cursorInstant, size);
        return ResponseEntity.ok(history);
    }

    /**
     * Get SIP call history after cursor (for infinite scroll)
     */
    @GetMapping("/calls/history/after")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<SipCallLogDTO>> getCallHistoryAfterCursor(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String cursor,
            @RequestParam(defaultValue = "20") int size) {
        Instant cursorInstant = Instant.parse(cursor);
        List<SipCallLogDTO> history = callLogService.getCallHistoryAfterCursor(jwt.getSubject(), cursorInstant, size);
        return ResponseEntity.ok(history);
    }

    /**
     * Delete a SIP call log
     */
    @DeleteMapping("/calls/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> deleteCallLog(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        callLogService.deleteCallLog(jwt.getSubject(), id);
        return ResponseEntity.ok().build();
    }

    /**
     * Get calls with a specific phone number
     */
    @GetMapping("/calls/by-phone")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<SipCallLogDTO>> getCallsWithPhoneNumber(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String phoneNumber) {
        List<SipCallLogDTO> calls = callLogService.getCallsWithPhoneNumber(jwt.getSubject(), phoneNumber);
        return ResponseEntity.ok(calls);
    }
}
