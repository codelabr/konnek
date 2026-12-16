package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.service.SettingsService;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class RoomSummaryGeneratorTest {

    private static final long ROOM = 7L;
    private static final Instant NOW = Instant.parse("2026-12-16T10:00:00Z");
    private static final String GOOD = "{\"overview\":\"The team agreed to ship on Friday.\"}";

    private final SummaryEligibility eligibility = mock(SummaryEligibility.class);
    private final RoomSummaryLock lock = mock(RoomSummaryLock.class);
    private final SummaryJobPublisher publisher = mock(SummaryJobPublisher.class);
    private final SummaryCircuitBreaker circuitBreaker = mock(SummaryCircuitBreaker.class);
    private final SettingsService settingsService = mock(SettingsService.class);
    private final SummaryProperties properties = new SummaryProperties("http://llm/v1", "m", "", 1000, 1000, 1, 16384, "none");
    private final MessageRepository messages = mock(MessageRepository.class);
    private final RoomSummarySegmentRepository segments = mock(RoomSummarySegmentRepository.class);
    private final RoomSummaryStateRepository states = mock(RoomSummaryStateRepository.class);
    private final LlmClient llm = mock(LlmClient.class);
    private final RoomSummaryWriter writer = mock(RoomSummaryWriter.class);
    private final org.springframework.messaging.simp.SimpMessagingTemplate messaging =
            mock(org.springframework.messaging.simp.SimpMessagingTemplate.class);

    private final RoomSummaryGenerator generator = new RoomSummaryGenerator(eligibility, lock, publisher,
            circuitBreaker, settingsService, properties, messages, segments, states, new TranscriptRenderer(), llm,
            new SummaryOutputValidator(new JsonMapper()), writer, messaging, Clock.fixed(NOW, ZoneOffset.UTC),
            Duration.ZERO);

    @BeforeEach
    void setUp() {
        when(eligibility.isFeatureAvailable()).thenReturn(true);
        when(eligibility.isRoomSubscribed(ROOM)).thenReturn(true);
        when(lock.tryAcquire(eq(ROOM), any())).thenReturn("token");
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder()
                .summaryEnabled(true).summaryIntervalMinutes(30).summaryMaxMessagesPerSegment(3)
                .summaryLanguage("vi").build());
        when(writer.saveSegment(any())).thenAnswer(invocation -> {
            RoomSummarySegment segment = new RoomSummarySegment();
            segment.setId(99L);
            return segment;
        });
    }

    private static Message message(long id, Message.MessageType type, String text) {
        User sender = User.builder().displayName("Alice").username("alice").build();
        Map<String, Object> content = new HashMap<>();
        content.put("text", text);
        Message message = Message.builder().sender(sender).type(type).content(content)
                .timestamp(NOW.minusSeconds(600 - id)).build();
        message.setId(id);
        return message;
    }

    private void watermark(long id) {
        when(states.findByRoomId(ROOM)).thenReturn(Optional.of(RoomSummaryState.builder().roomId(ROOM)
                .lastSummarizedMessageId(id).build()));
    }

    private void answers(String... contents) {
        var stubbing = when(llm.complete(anyString(), anyString(), anyString(), any(), anyInt()));
        for (String content : contents) {
            stubbing = stubbing.thenReturn(new LlmClient.Completion(content, "m", 100, 20, 1500, false));
        }
    }

    private RoomSummaryWriter.SegmentDraft savedDraft() {
        ArgumentCaptor<RoomSummaryWriter.SegmentDraft> draft = ArgumentCaptor.forClass(RoomSummaryWriter.SegmentDraft.class);
        verify(writer).saveSegment(draft.capture());
        return draft.getValue();
    }

    @Test
    void summarizesTheMessagesAfterTheWatermarkAndTellsTheRoom() {
        watermark(10);
        when(messages.findForSummary(eq(ROOM), eq(10L), eq(Long.MAX_VALUE), any()))
                .thenReturn(List.of(message(11, Message.MessageType.TEXT, "ship friday?"),
                        message(12, Message.MessageType.TEXT, "yes")));
        answers(GOOD);

        generator.generate(SummaryJob.scheduled(ROOM));

        RoomSummaryWriter.SegmentDraft draft = savedDraft();
        assertThat(draft.fromMessageId()).isEqualTo(10L);
        assertThat(draft.toMessageId()).isEqualTo(12L);
        assertThat(draft.messageCount()).isEqualTo(2);
        assertThat(draft.language()).isEqualTo("vi");
        assertThat(draft.content().overview()).isEqualTo("The team agreed to ship on Friday.");
        ArgumentCaptor<String> system = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> user = ArgumentCaptor.forClass(String.class);
        verify(llm).complete(system.capture(), user.capture(), anyString(), any(), anyInt());
        assertThat(system.getValue()).contains("Write in Vietnamese");
        assertThat(user.getValue()).contains("Alice (@alice): ship friday?");

        ArgumentCaptor<WebSocketMessage> event = ArgumentCaptor.forClass(WebSocketMessage.class);
        verify(messaging).convertAndSend(eq("/topic/room.7"), event.capture());
        assertThat(event.getValue().getType()).isEqualTo(WebSocketMessage.MessageType.ROOM_SUMMARY_UPDATED);
        assertThat(event.getValue().getData()).isEqualTo(Map.of("roomId", ROOM, "segmentId", 99L));
        verify(lock).release(ROOM, "token");
        verify(publisher).finished(SummaryJob.scheduled(ROOM));
        verify(publisher, never()).publish(any());
    }

    @Test
    void aJobForARoomThatIsAlreadyBeingSummarizedIsDropped() {
        when(lock.tryAcquire(eq(ROOM), any())).thenReturn(null);

        generator.generate(SummaryJob.manual(ROOM));

        verifyNoInteractions(llm, writer);
        verify(publisher).finished(SummaryJob.manual(ROOM));
    }

    @Test
    void aRoomThatNoLongerWantsSummariesIsSkipped() {
        when(eligibility.isRoomSubscribed(ROOM)).thenReturn(false);

        generator.generate(SummaryJob.scheduled(ROOM));

        verifyNoInteractions(llm, writer);
        verify(lock).release(ROOM, "token");
    }

    @Test
    void aBacklogLargerThanOneSegmentQueuesAFollowUp() {
        watermark(10);
        when(messages.findForSummary(eq(ROOM), eq(10L), eq(Long.MAX_VALUE), any())).thenReturn(List.of(
                message(11, Message.MessageType.TEXT, "a"), message(12, Message.MessageType.TEXT, "b"),
                message(13, Message.MessageType.TEXT, "c")));
        answers(GOOD);

        generator.generate(SummaryJob.manual(ROOM));

        assertThat(savedDraft().toMessageId()).isEqualTo(13L);
        verify(publisher).publish(SummaryJob.scheduled(ROOM));
    }

    @Test
    void aRoomsFirstSummaryStartsAtItsRecentMessages() {
        when(states.findByRoomId(ROOM)).thenReturn(Optional.empty());
        when(messages.findRecentSummarizableIds(eq(ROOM), eq(NOW.minus(RoomSummaryGenerator.INITIAL_LOOKBACK)), any()))
                .thenReturn(List.of(52L, 51L, 50L));
        when(messages.findForSummary(eq(ROOM), eq(49L), eq(Long.MAX_VALUE), any()))
                .thenReturn(List.of(message(50, Message.MessageType.TEXT, "hello")));
        answers(GOOD);

        generator.generate(SummaryJob.scheduled(ROOM));

        assertThat(savedDraft().fromMessageId()).isEqualTo(49L);
    }

    @Test
    void anUnusableAnswerIsRetriedOnceWithAReminder() {
        watermark(10);
        when(messages.findForSummary(eq(ROOM), eq(10L), eq(Long.MAX_VALUE), any()))
                .thenReturn(List.of(message(11, Message.MessageType.TEXT, "hi")));
        answers("Sure! Here you go.", GOOD);

        generator.generate(SummaryJob.scheduled(ROOM));

        ArgumentCaptor<String> user = ArgumentCaptor.forClass(String.class);
        verify(llm, times(2)).complete(anyString(), user.capture(), anyString(), any(), anyInt());
        assertThat(user.getAllValues().get(1)).endsWith(RoomSummaryGenerator.JSON_REMINDER);
        assertThat(savedDraft().attempts()).isEqualTo(2);
    }

    @Test
    void twoFailuresPutTheRoomInBackoffAndCountTowardsTheCircuit() {
        watermark(10);
        when(messages.findForSummary(eq(ROOM), eq(10L), eq(Long.MAX_VALUE), any()))
                .thenReturn(List.of(message(11, Message.MessageType.TEXT, "hi")));
        when(llm.complete(anyString(), anyString(), anyString(), any(), anyInt()))
                .thenThrow(new LlmException("timed out", true));
        when(writer.recordFailure(eq(ROOM), any())).thenReturn(1);

        generator.generate(SummaryJob.scheduled(ROOM));

        verify(llm, times(2)).complete(anyString(), anyString(), anyString(), any(), anyInt());
        verify(circuitBreaker, times(2)).recordFailure();
        verify(writer).recordFailure(ROOM, Duration.ofMinutes(30));
        verify(writer, never()).saveSegment(any());
        verify(messaging, never()).convertAndSend(anyString(), any(Object.class));
    }

    @Test
    void onlySystemMessagesMoveTheWatermarkWithoutCallingTheModel() {
        watermark(10);
        when(messages.findForSummary(eq(ROOM), eq(10L), eq(Long.MAX_VALUE), any()))
                .thenReturn(List.of(message(11, Message.MessageType.SYSTEM, null)));

        generator.generate(SummaryJob.scheduled(ROOM));

        verify(writer).skipTo(ROOM, 11L);
        verifyNoInteractions(llm);
    }

    @Test
    void regeneratingKeepsTheStaleSegmentsRange() {
        RoomSummarySegment stale = RoomSummarySegment.builder().roomId(ROOM).fromMessageId(10L).toMessageId(15L)
                .status(RoomSummarySegment.Status.STALE).build();
        stale.setId(5L);
        when(segments.findById(5L)).thenReturn(Optional.of(stale));
        when(messages.findForSummary(eq(ROOM), eq(10L), eq(15L), any()))
                .thenReturn(List.of(message(11, Message.MessageType.TEXT, "kept")));
        answers(GOOD);

        generator.generate(SummaryJob.regenerate(ROOM, 5L));

        RoomSummaryWriter.SegmentDraft draft = savedDraft();
        assertThat(draft.fromMessageId()).isEqualTo(10L);
        assertThat(draft.toMessageId()).isEqualTo(15L);
        assertThat(draft.trigger()).isEqualTo(RoomSummarySegment.Trigger.REGENERATE);
        verify(publisher, never()).publish(any());
    }

    @Test
    void aStaleSegmentWithNoMessagesLeftIsRemoved() {
        RoomSummarySegment stale = RoomSummarySegment.builder().roomId(ROOM).fromMessageId(10L).toMessageId(15L)
                .status(RoomSummarySegment.Status.STALE).build();
        stale.setId(5L);
        when(segments.findById(5L)).thenReturn(Optional.of(stale));
        when(messages.findForSummary(eq(ROOM), eq(10L), eq(15L), any())).thenReturn(new ArrayList<>());

        generator.generate(SummaryJob.regenerate(ROOM, 5L));

        verify(writer).deleteSegment(5L);
        verify(messaging).convertAndSend(eq("/topic/room.7"), any(Object.class));
        verifyNoInteractions(llm);
    }

    @Test
    void doesNothingWhileTheFeatureIsOff() {
        when(eligibility.isFeatureAvailable()).thenReturn(false);

        generator.generate(SummaryJob.scheduled(ROOM));

        verify(lock, never()).tryAcquire(anyLong(), any());
        verify(publisher).finished(SummaryJob.scheduled(ROOM));
    }
}
