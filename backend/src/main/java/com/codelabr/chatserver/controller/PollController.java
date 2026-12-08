package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.CreatePollRequest;
import com.codelabr.chatserver.dto.PollDTO;
import com.codelabr.chatserver.dto.UpdatePollRequest;
import com.codelabr.chatserver.service.PollService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/polls")
@RequiredArgsConstructor
public class PollController {

    private final PollService pollService;

    @PostMapping
    public ResponseEntity<PollDTO> createPoll(
            @Valid @RequestBody CreatePollRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        PollDTO poll = pollService.createPoll(jwt.getSubject(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(poll);
    }

    @GetMapping("/{pollId}")
    public ResponseEntity<PollDTO> getPoll(
            @PathVariable Long pollId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        PollDTO poll = pollService.getPoll(jwt.getSubject(), pollId);
        return ResponseEntity.ok(poll);
    }

    @GetMapping("/message/{messageId}")
    public ResponseEntity<PollDTO> getPollByMessageId(
            @PathVariable Long messageId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        PollDTO poll = pollService.getPollByMessageId(jwt.getSubject(), messageId);
        return ResponseEntity.ok(poll);
    }

    @PutMapping("/{pollId}")
    public ResponseEntity<PollDTO> updatePoll(
            @PathVariable Long pollId,
            @Valid @RequestBody UpdatePollRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        PollDTO poll = pollService.updatePoll(jwt.getSubject(), pollId, request);
        return ResponseEntity.ok(poll);
    }

    @PostMapping("/{pollId}/vote")
    public ResponseEntity<PollDTO> vote(
            @PathVariable Long pollId,
            @RequestParam Long optionId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        PollDTO poll = pollService.vote(jwt.getSubject(), pollId, optionId);
        return ResponseEntity.ok(poll);
    }

    @PostMapping("/{pollId}/close")
    public ResponseEntity<PollDTO> closePoll(
            @PathVariable Long pollId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        PollDTO poll = pollService.closePoll(jwt.getSubject(), pollId);
        return ResponseEntity.ok(poll);
    }

    @PostMapping("/{pollId}/reopen")
    public ResponseEntity<PollDTO> reopenPoll(
            @PathVariable Long pollId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        PollDTO poll = pollService.reopenPoll(jwt.getSubject(), pollId);
        return ResponseEntity.ok(poll);
    }

    @DeleteMapping("/{pollId}")
    public ResponseEntity<Void> deletePoll(
            @PathVariable Long pollId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        pollService.deletePoll(jwt.getSubject(), pollId);
        return ResponseEntity.noContent().build();
    }
}
