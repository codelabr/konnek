package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.search.MessageSearchIndexer;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/admin/search")
@RequiredArgsConstructor
public class SearchAdminController {

    private final MessageSearchIndexer messageSearchIndexer;

    private final AuditService auditService;

    /** Rebuilds the message search index from the database (runs in the background via the outbox). */
    @PostMapping("/reindex")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> reindex() {
        boolean enabled = messageSearchIndexer.isEnabled();
        int queued = messageSearchIndexer.reindexAll();
        auditService.record(AuditService.SEARCH_REINDEX, "SEARCH_INDEX", "messages",
                Map.of("searchEnabled", enabled, "queuedMessages", queued));
        return ResponseEntity.accepted().body(Map.of("searchEnabled", enabled, "queuedMessages", queued));
    }
}
