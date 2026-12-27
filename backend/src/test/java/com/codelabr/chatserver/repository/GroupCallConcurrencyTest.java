package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.GroupCallEventDTO;
import com.codelabr.chatserver.dto.GroupCallEventDTO.GroupCallEventType;
import com.codelabr.chatserver.service.GroupCallService;
import com.codelabr.chatserver.service.LiveKitService;
import com.codelabr.chatserver.service.LiveKitWebhookService;
import com.codelabr.chatserver.service.MessageService;
import com.codelabr.chatserver.service.PresenceService;
import com.codelabr.chatserver.service.RoomMembershipService;
import com.codelabr.chatserver.service.UserService;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Requests that change one group call at the same moment must run one after the other: two invitees joining
 * together, and a hang-up that meets LiveKit's participant_left webhook for the same user.
 *
 * <p>Runs without the test transaction, so its rows are committed; {@link #deleteCommittedRows()} removes them,
 * because the other repository tests share this MySQL container and count rooms and users.
 */
@Import({GroupCallService.class, LiveKitWebhookService.class})
@TestPropertySource(properties = {
        "livekit.api-key=" + GroupCallConcurrencyTest.API_KEY,
        "livekit.api-secret=" + GroupCallConcurrencyTest.API_SECRET
})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class GroupCallConcurrencyTest extends AbstractMySqlRepositoryTest {

    // Test-only values, never real secrets
    static final String API_KEY = "test-key";
    static final String API_SECRET = "test-secret-at-least-32-bytes-long-0123456789";
    private static final String LIVEKIT_ROOM = "groupcall-test";

    @Autowired
    private GroupCallService groupCallService;
    @Autowired
    private LiveKitWebhookService webhookService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PlatformTransactionManager transactionManager;

    @MockitoBean
    private RoomMembershipService roomMembershipService;
    @MockitoBean
    private LiveKitService liveKitService;
    @MockitoBean
    private UserService userService;
    @MockitoBean
    private PresenceService presenceService;
    @MockitoBean
    private MessageService messageService;
    @MockitoBean
    private SimpMessagingTemplate messagingTemplate;
    @MockitoBean
    private RedisTemplate<String, String> redisTemplate;

    private long starter;
    private long first;
    private long second;
    private long room;
    private long callId;

    @BeforeEach
    void insertRoom() {
        starter = insertUser("gc-starter");
        first = insertUser("gc-first");
        second = insertUser("gc-second");
        room = insertGroupRoom(starter, starter, first, second);
        when(roomMembershipService.isMember(anyLong(), anyLong())).thenReturn(true);
        when(userService.findByKeycloakId(anyString())).thenAnswer(invocation -> findUser(invocation.getArgument(0)));
    }

    @AfterEach
    void deleteCommittedRows() {
        jdbc.update("DELETE FROM group_call_participants WHERE group_call_id = ?", callId);
        jdbc.update("DELETE FROM group_calls WHERE id = ?", callId);
        jdbc.update("DELETE FROM room_participants WHERE room_id = ?", room);
        jdbc.update("DELETE FROM rooms WHERE id = ?", room);
        jdbc.update("DELETE FROM users WHERE id IN (?, ?, ?)", starter, first, second);
    }

    @Test
    void simultaneousJoinsBothSucceedAndActivateTheCallOnce() throws Exception {
        insertCall("RINGING", "JOINED", "RINGING", "RINGING");
        letBothRequestsReadTheirUserFirst();

        runTogether(
                () -> groupCallService.joinGroupCall("kc-gc-first", callId),
                () -> groupCallService.joinGroupCall("kc-gc-second", callId));

        assertThat(callStatus()).isEqualTo("ACTIVE");
        assertThat(participantStatus(first)).isEqualTo("JOINED");
        assertThat(participantStatus(second)).isEqualTo("JOINED");
        assertThat(eventsSentTo("kc-gc-starter"))
                .containsExactlyInAnyOrder(GroupCallEventType.CALL_ACTIVE, GroupCallEventType.PARTICIPANT_JOINED,
                        GroupCallEventType.PARTICIPANT_JOINED);
    }

    @Test
    void hangUpAndParticipantLeftWebhookAtTheSameMomentLeaveOnce() throws Exception {
        insertCall("ACTIVE", "JOINED", "JOINED", "JOINED");
        letBothRequestsReadTheirUserFirst();
        String body = participantLeft(first);
        String auth = signWebhook(body);

        runTogether(
                () -> groupCallService.leaveGroupCall("kc-gc-first", callId),
                () -> webhookService.processWebhook(body, auth));

        assertThat(callStatus()).isEqualTo("ACTIVE");
        assertThat(participantStatus(first)).isEqualTo("LEFT");
        assertThat(eventsSentTo("kc-gc-starter")).containsExactly(GroupCallEventType.PARTICIPANT_LEFT);
    }

    @Test
    void lastTwoHangingUpTogetherEndTheCallOnce() throws Exception {
        insertCall("ACTIVE", "JOINED", "JOINED", "DECLINED");
        letBothRequestsReadTheirUserFirst();

        runTogether(
                () -> groupCallService.leaveGroupCall("kc-gc-starter", callId),
                () -> groupCallService.leaveGroupCall("kc-gc-first", callId));

        assertThat(callStatus()).isEqualTo("ENDED");
        assertThat(participantStatus(starter)).isEqualTo("LEFT");
        assertThat(participantStatus(first)).isEqualTo("LEFT");
        assertThat(eventsSentTo("kc-gc-second")).containsExactly(GroupCallEventType.CALL_ENDED);
        verify(messageService, times(1)).sendCallSystemMessage(eq(room), any(), eq(starter));
    }

    @Test
    void hangUpAfterTheWebhookAlreadyMarkedTheUserAsLeftSucceeds() throws Exception {
        insertCall("ACTIVE", "JOINED", "JOINED", "JOINED");
        String body = participantLeft(first);
        webhookService.processWebhook(body, signWebhook(body));
        assertThat(participantStatus(first)).isEqualTo("LEFT");

        groupCallService.leaveGroupCall("kc-gc-first", callId);

        assertThat(participantStatus(first)).isEqualTo("LEFT");
        assertThat(eventsSentTo("kc-gc-starter")).containsExactly(GroupCallEventType.PARTICIPANT_LEFT);
    }

    @Test
    void eventsOfARolledBackRequestAreNotSent() {
        insertCall("RINGING", "JOINED", "RINGING", "RINGING");

        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            groupCallService.joinGroupCall("kc-gc-first", callId);
            status.setRollbackOnly();
        });

        assertThat(callStatus()).isEqualTo("RINGING");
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

    private List<GroupCallEventType> eventsSentTo(String keycloakId) {
        ArgumentCaptor<Object> sent = ArgumentCaptor.forClass(Object.class);
        verify(messagingTemplate, atLeast(0))
                .convertAndSendToUser(eq(keycloakId), eq("/queue/group-calls"), sent.capture());
        return sent.getAllValues().stream()
                .map(message -> ((GroupCallEventDTO) ((WebSocketMessage) message).getData()).getEventType())
                .toList();
    }

    private String callStatus() {
        return jdbc.queryForObject("SELECT status FROM group_calls WHERE id = ?", String.class, callId);
    }

    private String participantStatus(long userId) {
        return jdbc.queryForObject("SELECT status FROM group_call_participants WHERE group_call_id = ? AND user_id = ?",
                String.class, callId, userId);
    }

    private void insertCall(String callStatus, String starterStatus, String firstStatus, String secondStatus) {
        jdbc.update("""
                INSERT INTO group_calls (created_at, updated_at, livekit_room_name, status, type, room_id,
                                         started_by_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), ?, ?, 'VIDEO', ?, ?, 0)
                """, LIVEKIT_ROOM, callStatus, room, starter);
        callId = jdbc.queryForObject("SELECT id FROM group_calls WHERE livekit_room_name = ?", Long.class, LIVEKIT_ROOM);
        insertParticipant(starter, starterStatus);
        insertParticipant(first, firstStatus);
        insertParticipant(second, secondStatus);
    }

    private void insertParticipant(long userId, String status) {
        jdbc.update("""
                INSERT INTO group_call_participants (created_at, updated_at, joined_at, status, group_call_id,
                                                     user_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), IF(? = 'JOINED', UTC_TIMESTAMP(6), NULL), ?, ?, ?, 0)
                """, status, status, callId, userId);
    }

    private static String participantLeft(long userId) {
        return "{\"event\":\"participant_left\",\"room\":{\"name\":\"" + LIVEKIT_ROOM + "\"},"
                + "\"participant\":{\"identity\":\"" + userId + "\"}}";
    }

    /** What the LiveKit server sends: a JWT from the API key whose sha256 claim is the body's SHA-256. */
    private static String signWebhook(String body) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(body.getBytes(StandardCharsets.UTF_8));
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(API_KEY)
                .notBeforeTime(Date.from(Instant.now().minusSeconds(5)))
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .claim("sha256", Base64.getEncoder().encodeToString(digest))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        jwt.sign(new MACSigner(API_SECRET.getBytes(StandardCharsets.UTF_8)));
        return jwt.serialize();
    }
}
