package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.exception.BusinessRuleException;
import com.codelabr.chatserver.exception.ChatException;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserRoomSettingsRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.mock.web.MockMultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.util.HashSet;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** maxRoomsPerUser on every creation path, maxRoomMembers counting only new members, room avatar size limit. */
class RoomServiceLimitsTest {

    private static final String KC = "kc-alice";

    private RoomRepository roomRepository;
    private RoomMembershipService roomMembershipService;
    private UserService userService;
    private SettingsService settingsService;
    private MediaService mediaService;
    private S3Client s3Client;
    private RoomService roomService;
    private User alice;

    @BeforeEach
    void setUp() {
        roomRepository = mock(RoomRepository.class);
        roomMembershipService = mock(RoomMembershipService.class);
        userService = mock(UserService.class);
        settingsService = mock(SettingsService.class);
        mediaService = mock(MediaService.class);
        s3Client = mock(S3Client.class);
        roomService = new RoomService(roomRepository, roomMembershipService, mock(MessageRepository.class),
                mock(UserRoomSettingsRepository.class),
                mock(FriendRepository.class), userService, mock(MessageService.class),
                mock(SimpMessagingTemplate.class), s3Client, settingsService, mock(ContactCacheService.class),
                mock(UserVisibilityService.class), mediaService,
                mock(com.codelabr.chatserver.websocket.web.WebSocketSessionRegistry.class));

        alice = user(1L);
        when(userService.findByKeycloakId(KC)).thenReturn(alice);
        for (long id = 2; id <= 9; id++) {
            when(userService.findById(id)).thenReturn(user(id));
        }
        when(roomRepository.save(any(Room.class))).thenAnswer(invocation -> invocation.getArgument(0));
        limits(2, 4);
    }

    private static User user(long id) {
        User user = User.builder().username("user" + id).displayName("User " + id).keycloakId("kc-" + id).build();
        user.setId(id);
        return user;
    }

    private void limits(int maxRoomsPerUser, int maxRoomMembers) {
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder()
                .maxRoomsPerUser(maxRoomsPerUser)
                .maxRoomMembers(maxRoomMembers)
                .build());
    }

    private void assertRoomLimitReached(Runnable creation) {
        when(roomRepository.countCreatedGroupsAndChannels(1L)).thenReturn(2L);
        assertThatThrownBy(creation::run)
                .isInstanceOfSatisfying(BusinessRuleException.class, e -> {
                    assertThat(e.getErrorCode()).isEqualTo("ROOM_LIMIT_REACHED");
                    assertThat(e.getMessage()).contains("2 groups and channels");
                });
        verify(roomRepository, never()).save(any(Room.class));
    }

    @Test
    void createRoomIsRefusedAtTheRoomLimit() {
        assertRoomLimitReached(() -> roomService.createRoom(KC,
                new RoomService.CreateRoomRequest("Team", Room.RoomType.GROUP, null, null, Set.of(2L))));
    }

    @Test
    void createGroupRoomIsRefusedAtTheRoomLimit() {
        assertRoomLimitReached(() -> roomService.createGroupRoom(KC, "Team", Set.of(2L, 3L), null, null, null, null));
    }

    @Test
    void createPublicChannelIsRefusedAtTheRoomLimit() {
        assertRoomLimitReached(() -> roomService.createPublicChannel(KC, "News", null, null, null, null, null));
    }

    @Test
    void createRoomBelowTheLimitSucceedsAndDirectTypeIsRejected() {
        when(roomRepository.countCreatedGroupsAndChannels(1L)).thenReturn(1L);

        var dto = roomService.createRoom(KC,
                new RoomService.CreateRoomRequest("Team", Room.RoomType.CHANNEL, null, null, Set.of(2L)));

        assertThat(dto.getType()).isEqualTo(Room.RoomType.CHANNEL);
        assertThat(dto.getIsEncrypted()).isFalse();
        assertThatThrownBy(() -> roomService.createRoom(KC,
                new RoomService.CreateRoomRequest("DM", Room.RoomType.DIRECT, null, null, Set.of(2L))))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> roomService.createRoom(KC,
                new RoomService.CreateRoomRequest("None", null, null, null, Set.of(2L))))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void groupCreationOverTheMemberLimitIsABusinessRuleError() {
        assertThatThrownBy(() -> roomService.createGroupRoom(KC, "Team", Set.of(2L, 3L, 4L, 5L), null, null, null, null))
                .isInstanceOfSatisfying(BusinessRuleException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo("ROOM_MEMBER_LIMIT"));
    }

    private Room groupWithMembers(long... memberIds) {
        Room room = Room.builder().name("Team").type(Room.RoomType.GROUP).createdBy(alice)
                .participants(new HashSet<>()).build();
        room.setId(50L);
        room.addParticipant(alice);
        for (long id : memberIds) {
            room.addParticipant(user(id));
        }
        when(roomRepository.findById(50L)).thenReturn(Optional.of(room));
        for (User participant : room.getParticipants()) {
            when(roomMembershipService.isMember(50L, participant.getId())).thenReturn(true);
        }
        return room;
    }

    @Test
    void addMembersCountsOnlyIdsThatAreNotMembersYet() {
        Room room = groupWithMembers(2L, 3L); // 3 members, limit 4

        // Two existing members plus one new one: 4 members afterwards, within the limit
        var dto = roomService.addMembers(KC, 50L, Set.of(2L, 3L, 4L));

        assertThat(dto.getParticipants()).hasSize(4);
        assertThat(room.getParticipants()).extracting(User::getId).contains(4L);
    }

    @Test
    void addMembersOverTheLimitIsABusinessRuleError() {
        groupWithMembers(2L, 3L);

        assertThatThrownBy(() -> roomService.addMembers(KC, 50L, Set.of(4L, 5L)))
                .isInstanceOfSatisfying(BusinessRuleException.class, e -> {
                    assertThat(e.getErrorCode()).isEqualTo("ROOM_MEMBER_LIMIT");
                    assertThat(e.getMessage()).contains("4 members");
                });
    }

    @Test
    void roomAvatarOverTheUploadLimitIsRejectedBeforeStorage() {
        groupWithMembers(2L);
        var avatar = new MockMultipartFile("file", "a.png", "image/png", new byte[2048]);
        doThrow(new ChatException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", "too large"))
                .when(mediaService).requireWithinUploadLimit(anyLong());

        assertThatThrownBy(() -> roomService.uploadRoomAvatar(KC, 50L, avatar, false))
                .isInstanceOfSatisfying(ChatException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE));
        verify(mediaService).requireWithinUploadLimit(2048L);
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    void groupAvatarOverTheUploadLimitFailsTheCreation() {
        var avatar = new MockMultipartFile("avatar", "a.png", "image/png", new byte[2048]);
        doThrow(new ChatException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", "too large"))
                .when(mediaService).requireWithinUploadLimit(anyLong());

        assertThatThrownBy(() -> roomService.createGroupRoom(KC, "Team", Set.of(2L, 3L), avatar, null, null, null))
                .isInstanceOfSatisfying(ChatException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo("FILE_TOO_LARGE"));
        verify(roomRepository, never()).save(any(Room.class));
    }

    @Test
    void roomAvatarMustBeAnImage() {
        var avatar = new MockMultipartFile("avatar", "a.txt", "text/plain", new byte[10]);

        assertThatThrownBy(() -> roomService.createPublicChannel(KC, "News", null, avatar, null, null, null))
                .isInstanceOf(BadRequestException.class);
        verify(roomRepository, never()).save(any(Room.class));
    }
}
