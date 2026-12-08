package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.FriendDTO;
import com.codelabr.chatserver.security.RateLimit;
import com.codelabr.chatserver.service.FriendService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/friends")
@RequiredArgsConstructor
public class FriendController {

    private final FriendService friendService;

    @PostMapping("/request")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(maxRequests = 20, windowSeconds = 60, key = "friend:request")
    public ResponseEntity<FriendDTO> sendFriendRequest(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody SendFriendRequestRequest request) {
        FriendDTO friend = friendService.sendFriendRequest(jwt.getSubject(), request.targetUserId(), request.message());
        return ResponseEntity.status(HttpStatus.CREATED).body(friend);
    }

    @PostMapping("/{id}/accept")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<FriendDTO> acceptFriendRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        FriendDTO friend = friendService.acceptFriendRequest(jwt.getSubject(), id);
        return ResponseEntity.ok(friend);
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> rejectFriendRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        friendService.rejectFriendRequest(jwt.getSubject(), id);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{targetUserId}/block")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> blockUser(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long targetUserId) {
        friendService.blockUser(jwt.getSubject(), targetUserId);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/{targetUserId}/unblock")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> unblockUser(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long targetUserId) {
        friendService.unblockUser(jwt.getSubject(), targetUserId);
        return ResponseEntity.ok().build();
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<FriendDTO>> getFriends(@AuthenticationPrincipal Jwt jwt) {
        List<FriendDTO> friends = friendService.getFriends(jwt.getSubject());
        return ResponseEntity.ok(friends);
    }

    @GetMapping("/requests")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<FriendDTO>> getPendingRequests(@AuthenticationPrincipal Jwt jwt) {
        List<FriendDTO> requests = friendService.getPendingRequests(jwt.getSubject());
        return ResponseEntity.ok(requests);
    }

    @GetMapping("/blocked")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<FriendDTO>> getBlockedUsers(@AuthenticationPrincipal Jwt jwt) {
        List<FriendDTO> blocked = friendService.getBlockedUsers(jwt.getSubject());
        return ResponseEntity.ok(blocked);
    }

    @GetMapping("/sent")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<FriendDTO>> getSentRequests(@AuthenticationPrincipal Jwt jwt) {
        List<FriendDTO> sent = friendService.getSentRequests(jwt.getSubject());
        return ResponseEntity.ok(sent);
    }

    @DeleteMapping("/{id}/withdraw")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> withdrawFriendRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        friendService.withdrawFriendRequest(jwt.getSubject(), id);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> removeFriend(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        friendService.removeFriend(jwt.getSubject(), id);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/user/{userId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<FriendDTO> getFriendship(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long userId) {
        FriendDTO friendship = friendService.getFriendship(jwt.getSubject(), userId);
        return ResponseEntity.ok(friendship);
    }

    @PutMapping("/{friendId}/nickname")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<FriendDTO> updateNickname(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long friendId,
            @RequestBody UpdateNicknameRequest request) {
        FriendDTO friend = friendService.updateNickname(jwt.getSubject(), friendId, request.nickname());
        return ResponseEntity.ok(friend);
    }

    @GetMapping("/{friendId}/nickname")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<String> getNickname(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long friendId) {
        String nickname = friendService.getNickname(jwt.getSubject(), friendId);
        return ResponseEntity.ok(nickname);
    }

    @GetMapping("/search")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<FriendService.FriendSearchResponse> searchFriends(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "0") int offset,
            @RequestParam(defaultValue = "10") int limit) {
        FriendService.FriendSearchResponse response = friendService.searchFriends(jwt.getSubject(), query, offset, limit);
        return ResponseEntity.ok(response);
    }

    record SendFriendRequestRequest(Long targetUserId, String message) {}
    record UpdateNicknameRequest(String nickname) {}
}
