package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.repository.CallParticipantRepository;
import com.codelabr.chatserver.repository.CallRepository;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.SipCallLogRepository;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.HashSet;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * The eligibility check applies the same membership and block rules as initiating a call, so it cannot be
 * used to probe other people's rooms.
 */
class CallServiceEligibilityTest {

    private RoomMembershipService roomMembershipService;
    private FriendRepository friendRepository;
    private CallStateService callStateService;
    private CallService service;

    @BeforeEach
    void setUp() {
        RoomRepository roomRepository = mock(RoomRepository.class);
        roomMembershipService = mock(RoomMembershipService.class);
        friendRepository = mock(FriendRepository.class);
        callStateService = mock(CallStateService.class);
        UserService userService = mock(UserService.class);
        service = new CallService(mock(CallRepository.class), mock(CallParticipantRepository.class), roomRepository,
                roomMembershipService, friendRepository,
                mock(UserSettingsRepository.class), mock(SipCallLogRepository.class), callStateService,
                mock(LiveKitService.class), userService, mock(MessageService.class), mock(SimpMessagingTemplate.class));

        User alice = user(1L);
        User bob = user(2L);
        Room room = new Room();
        room.setId(10L);
        room.setType(Room.RoomType.DIRECT);
        Set<User> participants = new HashSet<>(Set.of(alice, bob));
        room.setParticipants(participants);

        when(userService.findByKeycloakId("alice-kc")).thenReturn(alice);
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(friendRepository.areFriends(1L, 2L)).thenReturn(true);
    }

    @Test
    void nonMemberCannotCheckEligibility() {
        when(roomMembershipService.isMember(10L, 1L)).thenReturn(false);

        assertThatThrownBy(() -> service.checkCallEligibility("alice-kc", 10L))
                .isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(callStateService);
    }

    @Test
    void blockedPairIsNotEligible() {
        when(roomMembershipService.isMember(10L, 1L)).thenReturn(true);
        when(friendRepository.isBlocked(1L, 2L)).thenReturn(true);

        CallService.CallEligibilityDTO result = service.checkCallEligibility("alice-kc", 10L);

        assertThat(result.isEligible()).isFalse();
    }

    @Test
    void memberOfUnblockedRoomIsEligible() {
        when(roomMembershipService.isMember(10L, 1L)).thenReturn(true);

        assertThat(service.checkCallEligibility("alice-kc", 10L).isEligible()).isTrue();
    }

    private static User user(Long id) {
        User user = new User();
        user.setId(id);
        user.setUsername("user" + id);
        return user;
    }
}
