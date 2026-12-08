package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.security.RateLimit;
import com.codelabr.chatserver.dto.CursorPageResponse;
import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.dto.SearchResultResponse;
import com.codelabr.chatserver.service.MessageService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/messages")
@RequiredArgsConstructor
public class MessageController {

    private final MessageService messageService;

    @GetMapping("/room/{roomId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Page<MessageDTO>> getRoomMessages(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @PageableDefault(size = 50, sort = "timestamp", direction = Sort.Direction.DESC) Pageable pageable) {
        Page<MessageDTO> messages = messageService.getRoomMessages(roomId, jwt.getSubject(), pageable);
        return ResponseEntity.ok(messages);
    }

    @GetMapping("/room/{roomId}/cursor")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<CursorPageResponse<MessageDTO>> getMessagesWithCursor(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestParam(required = false) Long cursor,
            @RequestParam(defaultValue = "30") int limit) {
        CursorPageResponse<MessageDTO> response = messageService.getMessagesWithCursor(
                roomId, jwt.getSubject(), cursor, Math.min(limit, 100));
        return ResponseEntity.ok(response);
    }

    @PutMapping("/{messageId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<MessageDTO> editMessage(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long messageId,
            @RequestBody EditMessageRequest request) {
        MessageDTO message = messageService.editMessage(jwt.getSubject(), messageId, request.content());
        return ResponseEntity.ok(message);
    }

    @DeleteMapping("/{messageId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> deleteMessage(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long messageId,
            @RequestParam(defaultValue = "FOR_ME") DeletionType type) {
        if (type == DeletionType.FOR_EVERYONE) {
            messageService.deleteMessageForEveryone(jwt.getSubject(), messageId);
        } else {
            messageService.deleteMessageForMe(jwt.getSubject(), messageId);
        }
        return ResponseEntity.noContent().build();
    }

    public enum DeletionType {
        FOR_ME,
        FOR_EVERYONE
    }

        @PostMapping("/read")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> markMessagesAsRead(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody MarkAsReadRequest request) {
        messageService.markMultipleAsRead(jwt.getSubject(), request.messageIds());
        return ResponseEntity.noContent().build();
    }

    @RateLimit(maxRequests = 60, windowSeconds = 60, key = "messages:search")
    @GetMapping("/room/{roomId}/search")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<SearchResultResponse<MessageDTO>> searchMessages(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestParam String keyword,
            @RequestParam(required = false) Long senderId,
            @RequestParam(required = false) Instant fromDate,
            @RequestParam(required = false) Instant toDate,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(defaultValue = "0") int offset) {
        SearchResultResponse<MessageDTO> response = messageService.searchMessages(
                roomId, jwt.getSubject(), keyword, senderId, fromDate, toDate, Math.min(limit, 100), offset);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/room/{roomId}/around/{messageId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<MessageDTO>> getMessagesAroundId(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @PathVariable Long messageId,
            @RequestParam(defaultValue = "30") int limit) {
        List<MessageDTO> messages = messageService.getMessagesAroundId(
                roomId, jwt.getSubject(), messageId, Math.min(limit, 100));
        return ResponseEntity.ok(messages);
    }

    record EditMessageRequest(String content) {}
    record MarkAsReadRequest(List<Long> messageIds) {}
}
