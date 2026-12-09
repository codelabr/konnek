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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

/**
 * Both sides of a call report "connected to LiveKit" at the same moment: exactly one of the two requests must
 * see both participants connected and move the call to ACTIVE; if each transaction saw only its own participant
 * row, the call would stay CONNECTING ("Establishing secure connection" on both screens).
 *
 * <p>Runs without the test transaction, so its rows are committed; {@link #deleteCommittedRows()} removes them,
 * because the other repository tests share this MySQL container and count rooms and users.
 */
@Import(CallService.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CallConnectedConcurrencyTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private CallService callService;
    @Autowired
    private UserRepository userRepository;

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

    @AfterEach
    void deleteCommittedRows() {
        jdbc.update("DELETE FROM call_participants WHERE call_id = ?", callId);
        jdbc.update("DELETE FROM calls WHERE id = ?", callId);
        jdbc.update("DELETE FROM room_participants WHERE room_id = ?", room);
        jdbc.update("DELETE FROM rooms WHERE id = ?", room);
        jdbc.update("DELETE FROM users WHERE id IN (?, ?)", caller, callee);
    }

    @Test
    void simultaneousConnectedReportsActivateTheCall() throws Exception {
        caller = insertUser("conc-caller");
        callee = insertUser("conc-callee");
        room = insertGroupRoom(caller, caller, callee);
        callId = insertConnectingCall(room, caller, callee);

        // Each request reads its user (that read opens the transaction's snapshot), then both continue together
        CyclicBarrier together = new CyclicBarrier(2);
        when(userService.findByKeycloakId(anyString())).thenAnswer(invocation -> {
            String keycloakId = invocation.getArgument(0);
            User user = userRepository.findByKeycloakId(keycloakId).orElseThrow();
            together.await(10, TimeUnit.SECONDS);
            return user;
        });

        // Two dedicated threads: the common pool has (CPUs - 1) threads, a single one on a 2-CPU CI runner,
        // where the second request would never start and the first would wait at the barrier until it times out
        try (ExecutorService twoThreads = Executors.newFixedThreadPool(2)) {
            CompletableFuture<Void> a = CompletableFuture.runAsync(
                    () -> callService.markCallConnectedByKeycloakId("kc-conc-caller", callId), twoThreads);
            CompletableFuture<Void> b = CompletableFuture.runAsync(
                    () -> callService.markCallConnectedByKeycloakId("kc-conc-callee", callId), twoThreads);
            CompletableFuture.allOf(a, b).get(30, TimeUnit.SECONDS);
        }

        assertThat(jdbc.queryForObject("SELECT status FROM calls WHERE id = ?", String.class, callId))
                .isEqualTo("ACTIVE");
        assertThat(jdbc.queryForObject("SELECT started_at IS NOT NULL FROM calls WHERE id = ?", Boolean.class, callId))
                .isTrue();
    }

    private long insertConnectingCall(long roomId, long callerId, long calleeId) {
        jdbc.update("""
                INSERT INTO calls (created_at, updated_at, livekit_room_name, status, type, callee_id, caller_id,
                                   room_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 'call-test', 'CONNECTING', 'VIDEO', ?, ?, ?, 0)
                """, calleeId, callerId, roomId);
        Long callId = jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
        jdbc.update("""
                INSERT INTO call_participants (created_at, updated_at, role, status, call_id, user_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 'INITIATOR', 'JOINING', ?, ?, 0),
                       (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 'PARTICIPANT', 'JOINING', ?, ?, 0)
                """, callId, callerId, callId, calleeId);
        return callId;
    }
}
