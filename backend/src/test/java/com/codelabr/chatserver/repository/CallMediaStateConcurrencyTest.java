package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.service.CallService;
import com.codelabr.chatserver.service.CallStateService;
import com.codelabr.chatserver.service.LiveKitService;
import com.codelabr.chatserver.service.MessageService;
import com.codelabr.chatserver.service.RoomMembershipService;
import com.codelabr.chatserver.service.UserService;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Media updates of a 1:1 call that meet another change of the same call: the client reports the end of a screen
 * share twice at the same moment, and the other side can hang up while the camera is being switched on.
 *
 * <p>Runs without the test transaction, so its rows are committed; {@link #deleteCommittedRows()} removes them,
 * because the other repository tests share this MySQL container and count rooms and users.
 */
@Import(CallService.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CallMediaStateConcurrencyTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private CallService callService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PlatformTransactionManager transactionManager;

    @MockitoBean
    private RoomMembershipService roomMembershipService;
    @MockitoBean
    private CallStateService callStateService;
    @MockitoBean
    private LiveKitService liveKitService;
    @MockitoBean
    private UserService userService;
    @MockitoBean
    private MessageService messageService;
    @MockitoBean
    private SimpMessagingTemplate messagingTemplate;

    private long caller;
    private long callee;
    private long room;
    private long callId;

    @BeforeEach
    void insertActiveCall() {
        caller = insertUser("media-caller");
        callee = insertUser("media-callee");
        room = insertGroupRoom(caller, caller, callee);
        jdbc.update("""
                INSERT INTO calls (created_at, updated_at, started_at, livekit_room_name, status, type, callee_id,
                                   caller_id, room_id, video_enabled, screen_share_used, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 'call-media-test', 'ACTIVE', 'AUDIO',
                        ?, ?, ?, 0, 1, 0)
                """, callee, caller, room);
        callId = jdbc.queryForObject("SELECT id FROM calls WHERE livekit_room_name = 'call-media-test'", Long.class);
        jdbc.update("""
                INSERT INTO call_participants (created_at, updated_at, role, status, screen_sharing, call_id, user_id,
                                               version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 'INITIATOR', 'CONNECTED', 1, ?, ?, 0),
                       (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 'PARTICIPANT', 'CONNECTED', 0, ?, ?, 0)
                """, callId, caller, callId, callee);
        when(userService.findByKeycloakId(anyString())).thenAnswer(invocation -> findUser(invocation.getArgument(0)));
    }

    @AfterEach
    void deleteCommittedRows() {
        jdbc.update("DELETE FROM call_participants WHERE call_id = ?", callId);
        jdbc.update("DELETE FROM calls WHERE id = ?", callId);
        jdbc.update("DELETE FROM room_participants WHERE room_id = ?", room);
        jdbc.update("DELETE FROM rooms WHERE id = ?", room);
        jdbc.update("DELETE FROM users WHERE id IN (?, ?)", caller, callee);
    }

    @Test
    void simultaneousMediaUpdatesOfOneUserAreBothApplied() throws Exception {
        letBothRequestsReadTheirUserFirst();

        runTogether(
                () -> callService.updateMediaState("kc-media-caller", callId, null, null, false),
                () -> callService.updateMediaState("kc-media-caller", callId, true, null, null));

        assertThat(jdbc.queryForMap(
                "SELECT screen_sharing + 0 AS sharing, audio_enabled + 0 AS audio FROM call_participants "
                        + "WHERE call_id = ? AND user_id = ?", callId, caller))
                .hasEntrySatisfying("sharing", v -> assertThat(((Number) v).intValue()).isZero())
                .hasEntrySatisfying("audio", v -> assertThat(((Number) v).intValue()).isOne());
    }

    @Test
    void mediaUpdateWhileTheOtherSideHangsUpKeepsTheCallEnded() throws Exception {
        letBothRequestsReadTheirUserFirst();

        runTogether(
                () -> callService.updateMediaState("kc-media-caller", callId, null, true, null),
                () -> callService.endCall("kc-media-callee", callId));

        assertThat(jdbc.queryForObject("SELECT status FROM calls WHERE id = ?", String.class, callId))
                .isEqualTo("ENDED");
        assertThat(participantStatuses()).containsExactly("LEFT", "LEFT");
    }

    @Test
    void mediaEventOfARolledBackRequestIsNotSent() {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            callService.updateMediaState("kc-media-caller", callId, true, null, null);
            status.setRollbackOnly();
        });

        verifyNoInteractions(messagingTemplate);
    }

    /** Each request reads its user (that read opens the transaction's snapshot), then both continue together. */
    private void letBothRequestsReadTheirUserFirst() {
        CyclicBarrier together = new CyclicBarrier(2);
        doAnswer(invocation -> {
            User user = findUser(invocation.getArgument(0));
            together.await(10, TimeUnit.SECONDS);
            return user;
        }).when(userService).findByKeycloakId(anyString());
    }

    /** Two dedicated threads: the common pool can have a single one on a small CI runner. */
    private static void runTogether(Runnable a, Runnable b) throws Exception {
        try (ExecutorService twoThreads = Executors.newFixedThreadPool(2)) {
            CompletableFuture.allOf(CompletableFuture.runAsync(a, twoThreads), CompletableFuture.runAsync(b, twoThreads))
                    .get(30, TimeUnit.SECONDS);
        }
    }

    private User findUser(String keycloakId) {
        return userRepository.findByKeycloakId(keycloakId).orElseThrow();
    }

    private List<String> participantStatuses() {
        return jdbc.queryForList("SELECT status FROM call_participants WHERE call_id = ?", String.class, callId);
    }
}
