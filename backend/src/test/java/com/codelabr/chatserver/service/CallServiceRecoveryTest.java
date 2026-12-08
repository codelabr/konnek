package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Call;
import com.codelabr.chatserver.domain.Friend;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.CallDTO;
import com.codelabr.chatserver.dto.CallEventDTO;
import com.codelabr.chatserver.repository.CallParticipantRepository;
import com.codelabr.chatserver.repository.CallRepository;
import com.codelabr.chatserver.repository.FriendRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.SipCallLogRepository;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Recovering a ringing call after a browser refresh: the callee gets the incoming-call event back,
 * the caller gets the outgoing call back.
 */
class CallServiceRecoveryTest {

    private CallRepository callRepository;
    private FriendRepository friendRepository;
    private CallStateService callStateService;
    private LiveKitService liveKitService;
    private UserService userService;
    private CallService service;

    private User caller;
    private User callee;
    private Call call;

    @BeforeEach
    void setUp() {
        callRepository = mock(CallRepository.class);
        friendRepository = mock(FriendRepository.class);
        callStateService = mock(CallStateService.class);
        liveKitService = mock(LiveKitService.class);
        userService = mock(UserService.class);
        service = new CallService(callRepository, mock(CallParticipantRepository.class), mock(RoomRepository.class),
                mock(RoomMembershipService.class), friendRepository,
                mock(UserSettingsRepository.class), mock(SipCallLogRepository.class), callStateService,
                liveKitService, userService, mock(MessageService.class), mock(SimpMessagingTemplate.class));

        caller = user(1L, "caller-kc", "alice");
        callee = user(2L, "callee-kc", "bob");
        Room room = new Room();
        room.setId(10L);
        call = Call.builder().room(room).caller(caller).callee(callee).type(Call.CallType.VIDEO)
                .status(Call.CallStatus.RINGING).livekitRoomName("call-99").build();
        call.setId(99L);

        when(userService.findByKeycloakId("caller-kc")).thenReturn(caller);
        when(userService.findByKeycloakId("callee-kc")).thenReturn(callee);
        when(callStateService.getUserActiveCallId(any())).thenReturn(Optional.of(99L));
        when(callRepository.findById(99L)).thenReturn(Optional.of(call));
        when(liveKitService.generateRejoinToken(any(), any())).thenReturn("token");
        when(liveKitService.getWsUrl()).thenReturn("ws://livekit");
    }

    @Test
    void calleeGetsTheRingingCallBackAsAnIncomingCallEvent() {
        when(friendRepository.areFriends(1L, 2L)).thenReturn(true);
        Friend alias = new Friend();
        alias.setNickname("Mom");
        when(friendRepository.findByUserIdAndFriendId(2L, 1L)).thenReturn(Optional.of(alias));

        Optional<CallEventDTO> incoming = service.getIncomingCall("callee-kc");

        assertThat(incoming).isPresent();
        assertThat(incoming.get().getEventType()).isEqualTo(CallEventDTO.CallEventType.INCOMING_CALL);
        assertThat(incoming.get().getCallId()).isEqualTo(99L);
        assertThat(incoming.get().getIsStrangerCall()).isFalse();
        assertThat(incoming.get().getCaller().getNickname()).isEqualTo("Mom");
        // The callee only gets a LiveKit token by accepting
        assertThat(incoming.get().getLivekitToken()).isNull();
    }

    @Test
    void callerDoesNotGetAnIncomingCall() {
        assertThat(service.getIncomingCall("caller-kc")).isEmpty();
    }

    @Test
    void timedOutRingingCallIsNotOfferedAgain() {
        when(callStateService.hasCallTimedOut(99L)).thenReturn(true);

        assertThat(service.getIncomingCall("callee-kc")).isEmpty();
    }

    @Test
    void answeredCallIsNotAnIncomingCall() {
        call.setStatus(Call.CallStatus.ACTIVE);

        assertThat(service.getIncomingCall("callee-kc")).isEmpty();
    }

    @Test
    void callerGetsTheRingingOutgoingCallBack() {
        Optional<CallDTO> active = service.getActiveCall("caller-kc");

        assertThat(active).isPresent();
        assertThat(active.get().getStatus()).isEqualTo(Call.CallStatus.RINGING);
        assertThat(active.get().getLivekitToken()).isEqualTo("token");
    }

    @Test
    void calleeDoesNotRejoinARingingCallBeforeAccepting() {
        assertThat(service.getActiveCall("callee-kc")).isEmpty();
    }

    private static User user(Long id, String keycloakId, String username) {
        User user = new User();
        user.setId(id);
        user.setKeycloakId(keycloakId);
        user.setUsername(username);
        return user;
    }
}
