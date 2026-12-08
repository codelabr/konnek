package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.UpdateRoomSettingsRequest;
import com.codelabr.chatserver.dto.UserRoomSettingsDTO;
import com.codelabr.chatserver.service.MessageService;
import com.codelabr.chatserver.service.UserRoomSettingsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/rooms")
@RequiredArgsConstructor
public class UserRoomSettingsController {

    private final UserRoomSettingsService roomSettingsService;
    private final MessageService messageService;

    /**
     * Get all room settings for the current user
     */
    @GetMapping("/settings")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<UserRoomSettingsDTO>> getAllRoomSettings(@AuthenticationPrincipal Jwt jwt) {
        List<UserRoomSettingsDTO> settings = roomSettingsService.getAllRoomSettings(jwt.getSubject());
        return ResponseEntity.ok(settings);
    }

    /**
     * Get settings for a specific room
     */
    @GetMapping("/{roomId}/settings")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> getRoomSettings(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.getRoomSettings(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Update settings for a specific room
     */
    @PutMapping("/{roomId}/settings")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> updateRoomSettings(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestBody UpdateRoomSettingsRequest request) {
        UserRoomSettingsDTO settings = roomSettingsService.updateRoomSettings(jwt.getSubject(), roomId, request);
        return ResponseEntity.ok(settings);
    }

    /**
     * Pin a room
     */
    @PostMapping("/{roomId}/pin")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> pinRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.pinRoom(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Unpin a room
     */
    @DeleteMapping("/{roomId}/pin")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> unpinRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.unpinRoom(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Classify a room (set or clear classification)
     */
    @PostMapping("/{roomId}/classify")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> classifyRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestBody ClassifyRequest request) {
        UserRoomSettingsDTO settings = roomSettingsService.classifyRoom(
                jwt.getSubject(), roomId, request.classificationId());
        return ResponseEntity.ok(settings);
    }

    /**
     * Mark a room as unread (manually)
     */
    @PostMapping("/{roomId}/mark-unread")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> markAsUnread(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.markAsUnread(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Mark a room as read (clear manual unread flag)
     */
    @PostMapping("/{roomId}/mark-read")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> markAsRead(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        // Clears the manual "unread" flag and moves the read watermark to the room's newest message
        messageService.markRoomAsRead(jwt.getSubject(), roomId);
        UserRoomSettingsDTO settings = roomSettingsService.markAsRead(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Mute a room (disable notifications)
     */
    @PostMapping("/{roomId}/mute")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> muteRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.muteRoom(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Unmute a room (enable notifications)
     */
    @DeleteMapping("/{roomId}/mute")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> unmuteRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.unmuteRoom(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Delete (soft) a conversation (hide from view)
     */
    @DeleteMapping("/{roomId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> deleteRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.deleteRoom(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Restore a deleted conversation
     */
    @PostMapping("/{roomId}/restore")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> restoreRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.restoreRoom(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    /**
     * Clear conversation history (hide all messages but keep room visible)
     * Unlike deleteRoom, the room remains in the room list.
     */
    @PostMapping("/{roomId}/clear-history")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserRoomSettingsDTO> clearHistory(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        UserRoomSettingsDTO settings = roomSettingsService.clearHistory(jwt.getSubject(), roomId);
        return ResponseEntity.ok(settings);
    }

    record ClassifyRequest(Long classificationId) {}
}
