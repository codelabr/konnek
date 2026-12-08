package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.dto.AdminRoomDTO;
import com.codelabr.chatserver.dto.AdminRoomDetailDTO;
import com.codelabr.chatserver.dto.AdminRoomMembersRequest;
import com.codelabr.chatserver.dto.AdminRoomUpdateRequest;
import com.codelabr.chatserver.dto.PageResponseDTO;
import com.codelabr.chatserver.service.AdminRoomService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Admin portal room management: every room, not only the caller's own. */
@RestController
@RequestMapping("/api/admin/rooms")
@PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
@RequiredArgsConstructor
public class AdminRoomController {

    private final AdminRoomService adminRoomService;

    @GetMapping
    public ResponseEntity<PageResponseDTO<AdminRoomDTO>> searchRooms(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Room.RoomType type,
            @RequestParam(required = false) Boolean archived,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        return ResponseEntity.ok(adminRoomService.search(search, type, archived, page, size));
    }

    @GetMapping("/{roomId}")
    public ResponseEntity<AdminRoomDetailDTO> getRoom(@PathVariable Long roomId) {
        return ResponseEntity.ok(adminRoomService.getRoom(roomId));
    }

    @PutMapping("/{roomId}")
    public ResponseEntity<AdminRoomDetailDTO> updateRoom(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestBody AdminRoomUpdateRequest request) {
        return ResponseEntity.ok(adminRoomService.updateRoom(jwt.getSubject(), roomId, request));
    }

    @PostMapping("/{roomId}/members")
    public ResponseEntity<AdminRoomDetailDTO> addMembers(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestBody AdminRoomMembersRequest request) {
        return ResponseEntity.ok(adminRoomService.addMembers(jwt.getSubject(), roomId, request.userIds()));
    }

    @DeleteMapping("/{roomId}/members/{userId}")
    public ResponseEntity<AdminRoomDetailDTO> removeMember(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @PathVariable Long userId) {
        return ResponseEntity.ok(adminRoomService.removeMember(jwt.getSubject(), roomId, userId));
    }

    @PostMapping("/{roomId}/archive")
    public ResponseEntity<AdminRoomDetailDTO> archiveRoom(@PathVariable Long roomId) {
        return ResponseEntity.ok(adminRoomService.setArchived(roomId, true));
    }

    @PostMapping("/{roomId}/unarchive")
    public ResponseEntity<AdminRoomDetailDTO> unarchiveRoom(@PathVariable Long roomId) {
        return ResponseEntity.ok(adminRoomService.setArchived(roomId, false));
    }

    @DeleteMapping("/{roomId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteRoom(@AuthenticationPrincipal Jwt jwt, @PathVariable Long roomId) {
        adminRoomService.deleteRoom(jwt.getSubject(), roomId);
        return ResponseEntity.noContent().build();
    }
}
