package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.ReactionService;
import com.codelabr.chatserver.service.ReactionService.ReactionResult;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/messages/{messageId}/reactions")
@RequiredArgsConstructor
public class ReactionController {

    private final ReactionService reactionService;

    /**
     * Add, toggle, or replace a reaction.
     * - If user has no reaction: adds the new reaction
     * - If user has same emoji: removes it (toggle off)
     * - If user has different emoji: replaces it
     */
    @PostMapping
    public ResponseEntity<ReactionResult> addReaction(
            @PathVariable Long messageId,
            @RequestParam String emoji,
            @AuthenticationPrincipal Jwt jwt
    ) {
        ReactionResult result = reactionService.addReaction(jwt.getSubject(), messageId, emoji);
        return ResponseEntity.ok(result);
    }

    /**
     * Remove the user's reaction from a message (regardless of which emoji)
     *
     * @return 204 No Content if reaction was deleted, 404 Not Found if no reaction existed
     */
    @DeleteMapping
    public ResponseEntity<Void> removeReaction(
            @PathVariable Long messageId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        boolean deleted = reactionService.removeReaction(jwt.getSubject(), messageId);
        if (deleted) {
            return ResponseEntity.noContent().build();
        } else {
            return ResponseEntity.notFound().build();
        }
    }
}
