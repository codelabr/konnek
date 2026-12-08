package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.service.PinMessageService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class PinMessageController {

    private final PinMessageService pinMessageService;

    @PostMapping("/messages/{messageId}/pin")
    public ResponseEntity<MessageDTO> pinMessage(
            @PathVariable Long messageId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        MessageDTO message = pinMessageService.pinMessage(jwt.getSubject(), messageId);
        return ResponseEntity.ok(message);
    }

    @DeleteMapping("/messages/{messageId}/unpin")
    public ResponseEntity<Void> unpinMessage(
            @PathVariable Long messageId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        pinMessageService.unpinMessage(jwt.getSubject(), messageId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/rooms/{roomId}/pinned")
    public ResponseEntity<List<MessageDTO>> getPinnedMessages(
            @PathVariable Long roomId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        List<MessageDTO> messages = pinMessageService.getPinnedMessages(jwt.getSubject(), roomId);
        return ResponseEntity.ok(messages);
    }
}
