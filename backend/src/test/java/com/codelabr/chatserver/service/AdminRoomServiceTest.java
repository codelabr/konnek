package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.AdminRoomUpdateRequest;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdminRoomServiceTest {

    private RoomRepository rooms;
    private UserRepository users;
    private UserService userService;
    private RoomService roomService;
    private AuditService audit;
    private RoomArchiveNotifier archiveNotifier;
    private AdminRoomService service;

    private User admin;
    private User moderator;
    private User alice;

    @BeforeEach
    void setUp() {
        rooms = mock(RoomRepository.class);
        users = mock(UserRepository.class);
        userService = mock(UserService.class);
        roomService = mock(RoomService.class);
        audit = mock(AuditService.class);
        archiveNotifier = mock(RoomArchiveNotifier.class);
        service = new AdminRoomService(rooms, users, userService, roomService, mock(SettingsService.class), audit,
                archiveNotifier);

        admin = user(1L, "admin", User.UserRole.KONNEK_ADMIN);
        moderator = user(2L, "mod", User.UserRole.KONNEK_MODERATOR);
        alice = user(3L, "alice", User.UserRole.KONNEK_USER);
        when(userService.findByKeycloakId("kc-admin")).thenReturn(admin);
        when(userService.findByKeycloakId("kc-mod")).thenReturn(moderator);
    }

    private static User user(Long id, String username, User.UserRole role) {
        User user = User.builder().username(username).displayName(username).keycloakId("kc-" + username)
                .roles(new HashSet<>(Set.of(role))).build();
        user.setId(id);
        return user;
    }

    private Room room(Long id, Room.RoomType type, User... members) {
        Room room = Room.builder().name("Room " + id).type(type).createdBy(alice)
                .participants(new HashSet<>(List.of(members))).build();
        room.setId(id);
        when(rooms.findById(id)).thenReturn(Optional.of(room));
        return room;
    }

    @Test
    void directRoomsCannotBeRenamed() {
        room(10L, Room.RoomType.DIRECT, alice, admin);

        assertThatThrownBy(() -> service.updateRoom("kc-mod", 10L, new AdminRoomUpdateRequest("New", null)))
                .isInstanceOf(BadRequestException.class);
        verify(roomService, never()).applyDetails(any(), any(), any(), any());
        verify(audit, never()).record(anyString(), anyString(), any(), anyMap());
    }

    @Test
    void renamingAGroupAppliesTheChangeAndIsAudited() {
        Room group = room(11L, Room.RoomType.GROUP, alice);

        service.updateRoom("kc-mod", 11L, new AdminRoomUpdateRequest("  New name  ", null));

        verify(roomService).applyDetails(group, moderator, "New name", null);
        verify(audit).record(eq(AuditService.ROOM_UPDATED), eq("ROOM"), eq(11L), anyMap());
    }

    @Test
    void anUnchangedUpdateIsNotAudited() {
        Room group = room(12L, Room.RoomType.GROUP, alice);
        group.setDescription("same");

        service.updateRoom("kc-mod", 12L, new AdminRoomUpdateRequest("Room 12", "same"));

        verify(roomService, never()).applyDetails(any(), any(), any(), any());
        verify(audit, never()).record(anyString(), anyString(), any(), anyMap());
    }

    @Test
    void directRoomMembersCannotChange() {
        room(13L, Room.RoomType.DIRECT, alice, admin);

        assertThatThrownBy(() -> service.addMembers("kc-admin", 13L, Set.of(2L)))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.removeMember("kc-admin", 13L, 3L))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void disabledUsersCannotBeAdded() {
        room(14L, Room.RoomType.GROUP, alice);
        User disabled = user(9L, "gone", User.UserRole.KONNEK_USER);
        disabled.setEnabled(false);
        when(users.findAllById(Set.of(9L))).thenReturn(List.of(disabled));

        assertThatThrownBy(() -> service.addMembers("kc-admin", 14L, Set.of(9L)))
                .isInstanceOf(BadRequestException.class);
        verify(roomService, never()).applyAddMembers(any(), any(), any());
    }

    @Test
    void removingAMemberIsAudited() {
        Room group = room(15L, Room.RoomType.GROUP, alice, moderator);

        service.removeMember("kc-admin", 15L, 2L);

        verify(roomService).applyRemoveMember(group, admin, moderator);
        verify(audit).record(AuditService.ROOM_MEMBER_REMOVED, "ROOM", 15L,
                Map.of("userId", 2L, "username", "mod"));
    }

    @Test
    void onlyAdminsCanDeleteRooms() {
        room(16L, Room.RoomType.GROUP, alice);

        assertThatThrownBy(() -> service.deleteRoom("kc-mod", 16L)).isInstanceOf(AccessDeniedException.class);
        verify(roomService, never()).hideRoomForAllParticipants(any());
        verify(audit, never()).record(anyString(), anyString(), any(), anyMap());
    }

    @Test
    void adminDeleteHidesTheRoomAndIsAudited() {
        Room group = room(17L, Room.RoomType.GROUP, alice);

        service.deleteRoom("kc-admin", 17L);

        verify(roomService).hideRoomForAllParticipants(group);
        verify(audit).record(eq(AuditService.ROOM_DELETED), eq("ROOM"), eq(17L), anyMap());
    }

    @Test
    void archivingTogglesTheFlagNotifiesClientsAndIsAudited() {
        Room group = room(18L, Room.RoomType.CHANNEL, alice);
        when(rooms.save(group)).thenReturn(group);

        var detail = service.setArchived(18L, true);

        assertThat(group.getIsArchived()).isTrue();
        assertThat(detail.room().isArchived()).isTrue();
        verify(archiveNotifier).notifyArchiveChange(group);
        verify(audit).record(eq(AuditService.ROOM_ARCHIVED), eq("ROOM"), eq(18L), anyMap());
    }

    @Test
    void directRoomsAreNamedAfterTheirParticipants() {
        Room direct = Room.builder().name("Konnek Admin").type(Room.RoomType.DIRECT).build();

        assertThat(AdminRoomService.displayName(direct, List.of("Alice Nguyen", "Konnek Admin")))
                .isEqualTo("Alice Nguyen ↔ Konnek Admin");
        assertThat(AdminRoomService.displayName(direct, null)).isEqualTo("Konnek Admin");
    }
}
