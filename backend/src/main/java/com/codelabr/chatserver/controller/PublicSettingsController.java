package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.ClientSettingsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/settings")
@RequiredArgsConstructor
public class PublicSettingsController {

    private final ClientSettingsService clientSettingsService;

    /**
     * Server settings the web apps apply in the browser: serverName, message edit/withdraw time limits,
     * maxMessageLength, the effective per-file upload limit (maxFileUploadSizeBytes / maxFileUploadSizeMB),
     * maxRoomMembers and maxRoomsPerUser. The same object is pushed as SETTINGS_UPDATED on /topic/settings.
     */
    @GetMapping("/client")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> getClientSettings() {
        return ResponseEntity.ok(clientSettingsService.getClientSettings());
    }
}
