package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.security.RateLimit;
import com.codelabr.chatserver.dto.UniversalSearchResponse;
import com.codelabr.chatserver.service.UniversalSearchService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/search")
@RequiredArgsConstructor
public class SearchController {

    private final UniversalSearchService universalSearchService;

    /**
     * Universal search endpoint.
     * Searches across rooms, public channels, friends, strangers, messages, and files.
     *
     * @param jwt           The authenticated user's JWT
     * @param q             Search query
     * @param categories    Comma-separated list of categories to search: contacts, messages, files, all (default: all)
     * @param limit         Maximum number of results per contact category (default: 3)
     * @param messageLimit  Maximum number of message results (default: 20, max: 100)
     * @param fileLimit     Maximum number of file results (default: 20, max: 100)
     * @param messageOffset Offset for message pagination
     * @param fileOffset    Offset for file pagination
     * @return Search results grouped by category
     */
    @RateLimit(maxRequests = 60, windowSeconds = 60, key = "search:global")
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UniversalSearchResponse> search(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "all") String categories,
            @RequestParam(defaultValue = "3") int limit,
            @RequestParam(defaultValue = "20") int messageLimit,
            @RequestParam(defaultValue = "20") int fileLimit,
            @RequestParam(defaultValue = "0") int messageOffset,
            @RequestParam(defaultValue = "0") int fileOffset) {
        UniversalSearchResponse response = universalSearchService.search(
                jwt.getSubject(),
                q,
                categories,
                limit,
                messageLimit,
                fileLimit,
                messageOffset,
                fileOffset
        );
        return ResponseEntity.ok(response);
    }
}
