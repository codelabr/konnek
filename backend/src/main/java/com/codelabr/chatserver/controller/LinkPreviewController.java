package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.security.RateLimiter;
import com.codelabr.chatserver.service.LinkPreviewService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/link-preview")
@RequiredArgsConstructor
public class LinkPreviewController {

    private final LinkPreviewService linkPreviewService;
    private final RateLimiter rateLimiter;

    // Rate limiting configuration
    private static final int MAX_REQUESTS_PER_MINUTE = 30;
    private static final Duration RATE_LIMIT_WINDOW = Duration.ofMinutes(1);

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> getPreview(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String url) {

        String userId = jwt.getSubject();

        // Security: Apply rate limiting per user
        String rateLimitKey = "link-preview:" + userId;
        RateLimiter.Decision decision = rateLimiter.check(rateLimitKey, MAX_REQUESTS_PER_MINUTE, RATE_LIMIT_WINDOW,
                false);
        if (!decision.allowed()) {
            long retryAfter = Math.max(1, decision.retryAfter().toSeconds());
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header("X-RateLimit-Remaining", "0")
                .header("Retry-After", String.valueOf(retryAfter))
                .body(Map.of(
                    "error", "Rate limit exceeded",
                    "retryAfter", retryAfter
                ));
        }

        try {
            Map<String, Object> metadata = linkPreviewService.fetchMetadata(url);

            // Add rate limit headers to successful response
            return ResponseEntity.ok()
                .header("X-RateLimit-Remaining", String.valueOf(decision.remaining()))
                .header("X-RateLimit-Limit", String.valueOf(MAX_REQUESTS_PER_MINUTE))
                .body(metadata);

        } catch (SecurityException e) {
            // Security: Log the full error but return generic message to client
            log.warn("Security violation in link preview for user {}: URL={}, Error={}",
                userId, url, e.getMessage());
            return ResponseEntity.badRequest().body(Map.of(
                "error", "URL not allowed"
            ));

        } catch (Exception e) {
            // Security: Don't expose internal error details to client
            log.warn("Failed to fetch link preview for user {}: URL={}, Error={}",
                userId, url, e.getMessage());
            return ResponseEntity.badRequest().body(Map.of(
                "error", "Failed to fetch preview"
            ));
        }
    }
}
