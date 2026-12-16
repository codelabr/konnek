package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.RoomSummaryCatchUpDTO;
import com.codelabr.chatserver.dto.RoomSummaryPageDTO;
import com.codelabr.chatserver.dto.SummaryRefreshResultDTO;
import com.codelabr.chatserver.summary.RoomSummaryQueryService;
import com.codelabr.chatserver.summary.RoomSummaryRefreshService;
import com.codelabr.chatserver.summary.RoomSummarySettingsService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Room summaries: reading them, "Summarize now", and the per-room switch. */
@RestController
@RequestMapping("/api/rooms/{roomId}")
@PreAuthorize("isAuthenticated()")
@RequiredArgsConstructor
public class RoomSummaryController {

    private final RoomSummaryQueryService queryService;
    private final RoomSummaryRefreshService refreshService;
    private final RoomSummarySettingsService settingsService;

    public record UpdateSummarySettingsRequest(@NotNull Boolean disabled) {
    }

    @GetMapping("/summaries")
    public RoomSummaryPageDTO list(@AuthenticationPrincipal Jwt jwt, @PathVariable Long roomId,
                                   @RequestParam(required = false) Long before,
                                   @RequestParam(required = false) Integer limit) {
        return queryService.list(jwt.getSubject(), roomId, before, limit);
    }

    @GetMapping("/summaries/catch-up")
    public RoomSummaryCatchUpDTO catchUp(@AuthenticationPrincipal Jwt jwt, @PathVariable Long roomId) {
        return queryService.catchUp(jwt.getSubject(), roomId);
    }

    /** 202 when a job was queued (or one already was), 200 when there is nothing new to summarize. */
    @PostMapping("/summaries/refresh")
    public ResponseEntity<SummaryRefreshResultDTO> refresh(@AuthenticationPrincipal Jwt jwt,
                                                           @PathVariable Long roomId) {
        SummaryRefreshResultDTO result = refreshService.refresh(jwt.getSubject(), roomId);
        HttpStatus status = SummaryRefreshResultDTO.QUEUED.equals(result.getStatus())
                ? HttpStatus.ACCEPTED : HttpStatus.OK;
        return ResponseEntity.status(status).body(result);
    }

    @PutMapping("/summary-settings")
    public Map<String, Boolean> updateSettings(@AuthenticationPrincipal Jwt jwt, @PathVariable Long roomId,
                                               @Valid @RequestBody UpdateSummarySettingsRequest request) {
        return Map.of("summariesDisabled", settingsService.setDisabled(jwt.getSubject(), roomId, request.disabled()));
    }
}
