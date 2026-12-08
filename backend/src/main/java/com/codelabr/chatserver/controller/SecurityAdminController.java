package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.AuditEventDTO;
import com.codelabr.chatserver.dto.PageResponseDTO;
import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.service.KeyRotationService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

/** Security administration: audit trail and data-key rotation (ADMIN only). */
@RestController
@RequestMapping("/api/admin/security")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class SecurityAdminController {

    private final AuditService auditService;
    private final KeyRotationService keyRotationService;

    @GetMapping("/audit")
    public ResponseEntity<PageResponseDTO<AuditEventDTO>> auditLog(
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String actor,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return ResponseEntity.ok(auditService.search(action, actor, from, to, page, size));
    }

    /** After rotating DATA_ENCRYPTION_KEY: rewrite every encrypted column with the new active key. */
    @PostMapping("/reencrypt")
    public ResponseEntity<Map<String, Integer>> reencrypt() {
        Map<String, Integer> result = keyRotationService.reencryptAll();
        auditService.record(AuditService.DATA_REENCRYPTED, "DATA_KEY", null, Map.copyOf(result));
        return ResponseEntity.ok(result);
    }
}
