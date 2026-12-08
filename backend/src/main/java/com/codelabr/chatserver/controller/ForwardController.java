package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.ForwardTargetResponse;
import com.codelabr.chatserver.service.ForwardService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/forward")
@RequiredArgsConstructor
public class ForwardController {

    private final ForwardService forwardService;

    @GetMapping("/targets")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ForwardTargetResponse> getForwardTargets(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String filter,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(defaultValue = "0") int offset) {

        // Enforce reasonable limits
        if (limit > 50) limit = 50;
        if (limit < 1) limit = 1;
        if (offset < 0) offset = 0;

        ForwardTargetResponse response = forwardService.getForwardTargets(
                jwt.getSubject(), query, filter, limit, offset);
        return ResponseEntity.ok(response);
    }
}
