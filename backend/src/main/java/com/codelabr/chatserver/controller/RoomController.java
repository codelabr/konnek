package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.RoomDTO;
import com.codelabr.chatserver.service.RoomService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/rooms")
@RequiredArgsConstructor
public class RoomController {

    private final RoomService roomService;

    /**
     * Extract user roles from JWT claims.
     */
    private Set<String> extractRoles(Jwt jwt) {
        Map<String, Object> realmAccess = jwt.getClaim("realm_access");
        if (realmAccess != null && realmAccess.containsKey("roles")) {
            @SuppressWarnings("unchecked")
            List<String> roles = (List<String>) realmAccess.get("roles");
            return Set.copyOf(roles);
        }
        return Collections.emptySet();
    }

    /**
     * Check if user has admin role.
     */
    private boolean isAdmin(Jwt jwt) {
        Set<String> roles = extractRoles(jwt);
        return roles.contains("KONNEK_ADMIN");
    }

    /**
     * Check if user has admin or moderator role.
     */
    private boolean isAdminOrModerator(Jwt jwt) {
        Set<String> roles = extractRoles(jwt);
        return roles.contains("KONNEK_ADMIN") || roles.contains("KONNEK_MODERATOR");
    }

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> createRoom(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody RoomService.CreateRoomRequest request) {
        RoomDTO room = roomService.createRoom(jwt.getSubject(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(room);
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<RoomDTO>> getUserRooms(@AuthenticationPrincipal Jwt jwt) {
        List<RoomDTO> rooms = roomService.getUserRooms(jwt.getSubject());
        return ResponseEntity.ok(rooms);
    }

    @GetMapping("/{roomId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> getRoomById(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        RoomDTO room = roomService.getRoomById(jwt.getSubject(), roomId);
        return ResponseEntity.ok(room);
    }

    @PostMapping("/{roomId}/join")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> joinRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        roomService.joinRoom(jwt.getSubject(), roomId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{roomId}/leave")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> leaveRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        roomService.leaveRoom(jwt.getSubject(), roomId);
        return ResponseEntity.ok().build();
    }

    @PutMapping("/{roomId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> updateRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestBody RoomService.UpdateRoomRequest request) {
        RoomDTO room = roomService.updateRoom(jwt.getSubject(), roomId, request, isAdminOrModerator(jwt));
        return ResponseEntity.ok(room);
    }

    @PostMapping("/{roomId}/avatar")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> uploadRoomAvatar(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestParam("file") MultipartFile file) {
        RoomDTO room = roomService.uploadRoomAvatar(jwt.getSubject(), roomId, file, isAdminOrModerator(jwt));
        return ResponseEntity.ok(room);
    }

    @DeleteMapping("/{roomId}/avatar")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> deleteRoomAvatar(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        RoomDTO room = roomService.deleteRoomAvatar(jwt.getSubject(), roomId, isAdminOrModerator(jwt));
        return ResponseEntity.ok(room);
    }

    /**
     * Soft delete a room for all members (hide from everyone's view).
     * Only the room creator can perform this action.
     */
    @DeleteMapping("/{roomId}/for-everyone")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> deleteRoomForEveryone(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        roomService.deleteRoomForEveryone(jwt.getSubject(), roomId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/direct")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> createDirectRoom(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody CreateDirectRoomRequest request) {
        RoomDTO room = roomService.createDirectRoom(jwt.getSubject(), request.targetUserId());
        return ResponseEntity.status(HttpStatus.CREATED).body(room);
    }

    @PostMapping(value = "/group", consumes = {"multipart/form-data"})
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> createGroupRoom(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam("name") String name,
            @RequestParam("participantIds") Set<Long> participantIds,
            @RequestParam(value = "avatar", required = false) MultipartFile avatar,
            @RequestParam(value = "avatarPositionX", required = false, defaultValue = "50") Integer avatarPositionX,
            @RequestParam(value = "avatarPositionY", required = false, defaultValue = "50") Integer avatarPositionY,
            @RequestParam(value = "avatarZoom", required = false, defaultValue = "1.0") Double avatarZoom) {
        RoomDTO room = roomService.createGroupRoom(
                jwt.getSubject(),
                name,
                participantIds,
                avatar,
                avatarPositionX,
                avatarPositionY,
                avatarZoom
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(room);
    }

    @GetMapping("/channels/public")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomService.PublicChannelsResponse> searchPublicChannels(
            @RequestParam(required = false) String search,
            @RequestParam(required = false, defaultValue = "members") String sortBy,
            @RequestParam(required = false, defaultValue = "10") int limit,
            @RequestParam(required = false, defaultValue = "0") int offset) {
        RoomService.PublicChannelsResponse response = roomService.searchPublicChannelsPaginated(search, sortBy, limit, offset);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/channels/public", consumes = {"multipart/form-data"})
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> createPublicChannel(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam("name") String name,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "avatar", required = false) MultipartFile avatar,
            @RequestParam(value = "avatarPositionX", required = false, defaultValue = "50") Integer avatarPositionX,
            @RequestParam(value = "avatarPositionY", required = false, defaultValue = "50") Integer avatarPositionY,
            @RequestParam(value = "avatarZoom", required = false, defaultValue = "1.0") Double avatarZoom) {
        RoomDTO room = roomService.createPublicChannel(
                jwt.getSubject(),
                name,
                description,
                avatar,
                avatarPositionX,
                avatarPositionY,
                avatarZoom
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(room);
    }

    @GetMapping("/channels/suggestions")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomService.ChannelNameSuggestionsResponse> getChannelNameSuggestions(
            @RequestParam String query,
            @RequestParam(required = false, defaultValue = "5") int limit) {
        RoomService.ChannelNameSuggestionsResponse response = roomService.getChannelNameSuggestions(query, limit);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{roomId}/members")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomService.RoomMembersResponse> getRoomMembers(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestParam(required = false, defaultValue = "20") int limit,
            @RequestParam(required = false, defaultValue = "0") int offset) {
        RoomService.RoomMembersResponse response = roomService.getRoomMembers(jwt.getSubject(), roomId, limit, offset);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{roomId}/members")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> addMembers(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestBody AddMembersRequest request) {
        RoomDTO room = roomService.addMembers(jwt.getSubject(), roomId, request.memberIds());
        return ResponseEntity.ok(room);
    }

    @DeleteMapping("/{roomId}/members/{memberId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RoomDTO> removeMember(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @PathVariable Long memberId) {
        RoomDTO room = roomService.removeMember(jwt.getSubject(), roomId, memberId);
        return ResponseEntity.ok(room);
    }

    record CreateDirectRoomRequest(Long targetUserId) {}
    record AddMembersRequest(Set<Long> memberIds) {}
}
