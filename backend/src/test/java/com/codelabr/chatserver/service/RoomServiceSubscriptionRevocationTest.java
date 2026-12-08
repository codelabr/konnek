package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserRoomSettingsRepository;
import com.codelabr.chatserver.websocket.web.WebSocketSessionRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import software.amazon.awssdk.services.s3.S3Client;

import java.util.HashSet;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * SUBSCRIBE is authorized only once, so a user who loses access to a room must have their sockets closed;
 * otherwise their open subscription keeps receiving the room's events.
 */
class RoomServiceSubscriptionRevocationTest {

    private RoomRepository roomRepository;
    private RoomMembershipService roomMembershipService;
    private UserService userService;
    private WebSocketSessionRegistry sessionRegistry;
    private RoomService roomService;
    private User alice;
    private User bob;
    private Room room;

    @BeforeEach
    void setUp() {
        roomRepository = mock(RoomRepository.class);
        roomMembershipService = mock(RoomMembershipService.class);
        userService = mock(UserService.class);
        sessionRegistry = mock(WebSocketSessionRegistry.class);
        roomService = new RoomService(roomRepository, roomMembershipService, mock(MessageRepository.class),
                mock(UserRoomSettingsRepository.class), mock(FriendRepository.class), userService,
                mock(MessageService.class), mock(SimpMessagingTemplate.class), mock(S3Client.class),
                mock(SettingsService.class), mock(ContactCacheService.class), mock(UserVisibilityService.class),
                mock(MediaService.class), sessionRegistry);

        alice = user(1L);
        bob = user(2L);
        room = Room.builder().name("Team").type(Room.RoomType.GROUP).createdBy(alice)
                .participants(new HashSet<>()).build();
        room.setId(50L);
        room.addParticipant(alice);
        room.addParticipant(bob);

        when(userService.findByKeycloakId("kc-1")).thenReturn(alice);
        when(userService.findByKeycloakId("kc-2")).thenReturn(bob);
        when(userService.findById(2L)).thenReturn(bob);
        when(roomRepository.findById(50L)).thenReturn(Optional.of(room));
        when(roomRepository.save(any(Room.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(roomMembershipService.isMember(50L, 1L)).thenReturn(true);
        when(roomMembershipService.isMember(50L, 2L)).thenReturn(true);
    }

    @Test
    void removedMemberSocketsAreClosed() {
        roomService.removeMember("kc-1", 50L, 2L);

        verify(sessionRegistry).closeUserSessionsAfterCommit(eq("kc-2"), anyString());
    }

    @Test
    void leavingMemberSocketsAreClosed() {
        roomService.leaveRoom("kc-2", 50L);

        verify(sessionRegistry).closeUserSessionsAfterCommit(eq("kc-2"), anyString());
    }

    private static User user(long id) {
        User user = User.builder().username("user" + id).displayName("User " + id).keycloakId("kc-" + id).build();
        user.setId(id);
        return user;
    }
}
