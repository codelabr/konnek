package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.service.AuditService;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class RoomSummarySettingsServiceTest {

    private static final long ROOM = 7L;

    private final RoomSummaryAccess access = mock(RoomSummaryAccess.class);
    private final RoomRepository rooms = mock(RoomRepository.class);
    private final RoomSummarySegmentRepository segments = mock(RoomSummarySegmentRepository.class);
    private final RoomSummaryStateRepository states = mock(RoomSummaryStateRepository.class);
    private final AuditService audit = mock(AuditService.class);
    private final SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
    private final RoomSummarySettingsService service = new RoomSummarySettingsService(access, rooms, segments,
            states, audit, messaging);

    private static User user(long id, User.UserRole role) {
        User user = User.builder().username("u" + id).roles(Set.of(role)).build();
        user.setId(id);
        return user;
    }

    private static Room room(Room.RoomType type, User creator) {
        Room room = Room.builder().type(type).createdBy(creator).build();
        room.setId(ROOM);
        return room;
    }

    private void caller(User user, Room room, boolean member) {
        when(access.resolve("kc", ROOM, true)).thenReturn(new RoomSummaryAccess.Context(user, room, null, member));
    }

    @Test
    void eitherParticipantOfADirectRoomCanTurnSummariesOffAndTheyAreDeleted() {
        User other = user(2, User.UserRole.KONNEK_USER);
        Room direct = room(Room.RoomType.DIRECT, user(1, User.UserRole.KONNEK_USER));
        caller(other, direct, true);
        when(segments.deleteByRoomId(ROOM)).thenReturn(3);

        assertThat(service.setDisabled("kc", ROOM, true)).isTrue();

        assertThat(direct.getSummariesDisabled()).isTrue();
        verify(rooms).save(direct);
        verify(segments).deleteByRoomId(ROOM);
        verify(states).deleteByRoomId(ROOM);
        verify(audit).record(AuditService.ROOM_SUMMARIES_DISABLED, "ROOM", ROOM, Map.of("segmentsDeleted", 3));
        verify(messaging).convertAndSend(eq("/topic/room.7"), any(Object.class));
    }

    @Test
    void onlyTheCreatorOrAnAdminManagesAGroup() {
        User creator = user(1, User.UserRole.KONNEK_USER);
        Room group = room(Room.RoomType.GROUP, creator);

        caller(user(2, User.UserRole.KONNEK_USER), group, true);
        assertThatThrownBy(() -> service.setDisabled("kc", ROOM, true)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(segments, audit);

        caller(creator, group, true);
        assertThat(service.setDisabled("kc", ROOM, true)).isTrue();

        group.setSummariesDisabled(false);
        caller(user(3, User.UserRole.KONNEK_ADMIN), group, false);
        assertThat(service.setDisabled("kc", ROOM, true)).isTrue();
    }

    @Test
    void turningSummariesBackOnKeepsNothingToDeleteAndIsAudited() {
        User creator = user(1, User.UserRole.KONNEK_USER);
        Room group = room(Room.RoomType.CHANNEL, creator);
        group.setSummariesDisabled(true);
        caller(creator, group, true);

        assertThat(service.setDisabled("kc", ROOM, false)).isFalse();

        verify(segments, never()).deleteByRoomId(anyLong());
        verify(audit).record(AuditService.ROOM_SUMMARIES_ENABLED, "ROOM", ROOM, Map.of());
    }

    @Test
    void noChangeDoesNothing() {
        User creator = user(1, User.UserRole.KONNEK_USER);
        Room group = room(Room.RoomType.GROUP, creator);
        caller(creator, group, true);

        assertThat(service.setDisabled("kc", ROOM, false)).isFalse();

        verifyNoInteractions(rooms, segments, states, audit, messaging);
    }
}
