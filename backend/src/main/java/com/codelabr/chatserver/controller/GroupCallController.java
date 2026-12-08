package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.domain.GroupCall;
import com.codelabr.chatserver.dto.GroupCallDTO;
import com.codelabr.chatserver.service.GroupCallService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@Slf4j
@RestController
@RequestMapping("/api/group-calls")
@RequiredArgsConstructor
public class GroupCallController {

    private final GroupCallService groupCallService;

    @PostMapping("/start")
    public ResponseEntity<GroupCallDTO> startGroupCall(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody StartGroupCallRequest request) {
        GroupCallDTO call = groupCallService.startGroupCall(
                jwt.getSubject(),
                request.roomId(),
                request.type()
        );
        return ResponseEntity.ok(call);
    }

    @PostMapping("/{callId}/join")
    public ResponseEntity<GroupCallDTO> joinGroupCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        GroupCallDTO call = groupCallService.joinGroupCall(jwt.getSubject(), callId);
        return ResponseEntity.ok(call);
    }

    @PostMapping("/{callId}/decline")
    public ResponseEntity<Void> declineGroupCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        groupCallService.declineGroupCall(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/leave")
    public ResponseEntity<Void> leaveGroupCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        groupCallService.leaveGroupCall(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{callId}/end")
    public ResponseEntity<Void> endGroupCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId) {
        groupCallService.endGroupCall(jwt.getSubject(), callId);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/room/{roomId}")
    public ResponseEntity<?> getActiveCallForRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        return groupCallService.getActiveCallForRoom(jwt.getSubject(), roomId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build());
    }

    @GetMapping("/active")
    public ResponseEntity<?> getActiveCall(@AuthenticationPrincipal Jwt jwt) {
        return groupCallService.getActiveCallForUser(jwt.getSubject())
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build());
    }

    @PostMapping("/{callId}/mute/{userId}")
    public ResponseEntity<Void> requestMuteParticipant(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId,
            @PathVariable Long userId) {
        groupCallService.requestMuteParticipant(jwt.getSubject(), callId, userId);
        return ResponseEntity.ok().build();
    }

    /**
     * Invite a non-call user to join an in-progress group call.
     * Server-side dedup window: 30 seconds. Returns 409 if a recent invitation
     * is already pending for the same target user in the same call.
     */
    @PostMapping("/{callId}/invite/{userId}")
    public ResponseEntity<Void> inviteToCall(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long callId,
            @PathVariable Long userId) {
        groupCallService.inviteToCall(jwt.getSubject(), callId, userId);
        return ResponseEntity.ok().build();
    }

    // Request DTOs
    record StartGroupCallRequest(Long roomId, GroupCall.CallType type) {}
}
