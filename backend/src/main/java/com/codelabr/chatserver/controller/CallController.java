package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.*;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.service.CallService;
import com.codelabr.chatserver.service.CallService.CallEligibilityDTO;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.format.DateTimeParseException;

@Slf4j
@RestController
@RequestMapping("/api/calls")
@RequiredArgsConstructor
public class CallController {

    private final CallService callService;

    @PostMapping("/initiate")
    public ResponseEntity<CallDTO> initiateCall(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CallInitiateRequest request) {
        CallDTO call = callService.initiateCall(jwt.getSubject(), request);
        return ResponseEntity.ok(call);
    }

    @PostMapping("/{callId}/accept")
    public ResponseEntity<CallDTO> acceptCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        CallDTO call = callService.acceptCall(jwt.getSubject(), callId);
        return ResponseEntity.ok(call);
    }

    @PostMapping("/{callId}/decline")
    public ResponseEntity<Void> declineCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        callService.declineCall(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/cancel")
    public ResponseEntity<Void> cancelCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        callService.cancelCall(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/end")
    public ResponseEntity<Void> endCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        callService.endCall(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/connected")
    public ResponseEntity<Void> markConnected(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        callService.markCallConnectedByKeycloakId(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/media")
    public ResponseEntity<Void> updateMediaState(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId,
            @RequestBody MediaStateRequest request) {
        callService.updateMediaState(
                jwt.getSubject(),
                callId,
                request.audioEnabled(),
                request.videoEnabled(),
                request.screenSharing()
        );
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/request-video")
    public ResponseEntity<Void> requestVideoUpgrade(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        callService.requestVideoUpgrade(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/respond-video")
    public ResponseEntity<Void> respondToVideoUpgrade(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId,
            @RequestBody VideoUpgradeResponse request) {
        callService.respondToVideoUpgrade(jwt.getSubject(), callId, request.accept());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/reconnecting")
    public ResponseEntity<Void> handleReconnecting(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        callService.handleReconnecting(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/reconnected")
    public ResponseEntity<Void> handleReconnected(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        callService.handleReconnected(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/history")
    public ResponseEntity<Page<CallDTO>> getCallHistory(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "desc") String sort) {
        Page<CallDTO> history = callService.getCallHistory(jwt.getSubject(), page, size, sort);
        return ResponseEntity.ok(history);
    }

    @GetMapping("/history/before")
    public ResponseEntity<?> getCallHistoryBeforeCursor(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String cursor,
            @RequestParam(defaultValue = "20") int limit) {
        Instant cursorInstant = parseCursor(cursor);
        var calls = callService.getCallHistoryBeforeCursor(jwt.getSubject(), cursorInstant, limit);
        return ResponseEntity.ok(calls);
    }

    @GetMapping("/history/after")
    public ResponseEntity<?> getCallHistoryAfterCursor(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String cursor,
            @RequestParam(defaultValue = "20") int limit) {
        Instant cursorInstant = parseCursor(cursor);
        var calls = callService.getCallHistoryAfterCursor(jwt.getSubject(), cursorInstant, limit);
        return ResponseEntity.ok(calls);
    }

    @DeleteMapping("/history/{callId}")
    public ResponseEntity<Void> deleteCallLog(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        callService.deleteCallLog(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/active")
    public ResponseEntity<?> getActiveCall(@AuthenticationPrincipal Jwt jwt) {
        return callService.getActiveCall(jwt.getSubject())
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build());
    }

    @GetMapping("/incoming")
    public ResponseEntity<?> getIncomingCall(@AuthenticationPrincipal Jwt jwt) {
        return callService.getIncomingCall(jwt.getSubject())
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build());
    }

    @GetMapping("/eligibility")
    public ResponseEntity<CallEligibilityDTO> checkCallEligibility(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam Long roomId) {
        CallEligibilityDTO eligibility = callService.checkCallEligibility(jwt.getSubject(), roomId);
        return ResponseEntity.ok(eligibility);
    }

    // ==================== UNIFIED CALL HISTORY ====================

    @GetMapping("/unified")
    public ResponseEntity<?> getUnifiedCallHistory(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "50") int limit) {
        var calls = callService.getUnifiedCallHistory(jwt.getSubject(), limit);
        return ResponseEntity.ok(calls);
    }

    @GetMapping("/unified/before")
    public ResponseEntity<?> getUnifiedCallHistoryBeforeCursor(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String cursor,
            @RequestParam(defaultValue = "20") int limit) {
        Instant cursorInstant = parseCursor(cursor);
        var calls = callService.getUnifiedCallHistoryBeforeCursor(jwt.getSubject(), cursorInstant, limit);
        return ResponseEntity.ok(calls);
    }

    @GetMapping("/unified/after")
    public ResponseEntity<?> getUnifiedCallHistoryAfterCursor(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String cursor,
            @RequestParam(defaultValue = "20") int limit) {
        Instant cursorInstant = parseCursor(cursor);
        var calls = callService.getUnifiedCallHistoryAfterCursor(jwt.getSubject(), cursorInstant, limit);
        return ResponseEntity.ok(calls);
    }

    // ==================== Helpers ====================

    private Instant parseCursor(String cursor) {
        try {
            return Instant.parse(cursor);
        } catch (DateTimeParseException e) {
            throw new BadRequestException("INVALID_CURSOR", "Invalid cursor format. Expected ISO-8601 timestamp.");
        }
    }

    // Request/Response DTOs

    record MediaStateRequest(Boolean audioEnabled, Boolean videoEnabled, Boolean screenSharing) {}

    record VideoUpgradeResponse(boolean accept) {}
}
