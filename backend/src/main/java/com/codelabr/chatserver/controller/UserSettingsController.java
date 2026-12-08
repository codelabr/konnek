package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.UserSettingsDTO;
import com.codelabr.chatserver.service.UserSettingsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/settings")
@RequiredArgsConstructor
public class UserSettingsController {

    private final UserSettingsService userSettingsService;

    /**
     * Get current user's settings.
     * Returns default values if no settings exist.
     */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserSettingsDTO> getSettings(@AuthenticationPrincipal Jwt jwt) {
        UserSettingsDTO settings = userSettingsService.getSettings(jwt.getSubject());
        return ResponseEntity.ok(settings);
    }

    /**
     * Update current user's settings.
     * Only provided fields will be updated.
     */
    @PutMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserSettingsDTO> updateSettings(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody UserSettingsDTO request) {
        UserSettingsDTO updated = userSettingsService.updateSettings(jwt.getSubject(), request);
        return ResponseEntity.ok(updated);
    }

    /**
     * Reset all settings to defaults.
     */
    @PostMapping("/reset")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserSettingsDTO> resetSettings(@AuthenticationPrincipal Jwt jwt) {
        UserSettingsDTO defaults = userSettingsService.resetSettings(jwt.getSubject());
        return ResponseEntity.ok(defaults);
    }
}
