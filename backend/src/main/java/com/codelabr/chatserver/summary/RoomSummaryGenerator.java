package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.domain.RoomSummarySegment.Trigger;
import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.service.SettingsService;
import com.codelabr.chatserver.util.SupportedLanguages;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Runs one summary job (worker nodes, from the queue):
 * <ol>
 *   <li>take the room's lock (a duplicate job is dropped) and re-check that the room still wants summaries;</li>
 *   <li>load the messages after the watermark (or the stale segment's range), render the transcript within the
 *       model's budget, ask the model, validate the answer (one retry);</li>
 *   <li>store the segment and move the watermark in one transaction, then tell the room's subscribers;</li>
 *   <li>queue a follow-up job when more messages are waiting than one segment holds.</li>
 * </ol>
 * Failures put the room in backoff and count towards the {@link SummaryCircuitBreaker}.
 */
@Slf4j
@Service
public class RoomSummaryGenerator {

    /** How far back a room's first summary reaches. */
    static final Duration INITIAL_LOOKBACK = Duration.ofDays(7);
    /** Tokens kept for the instructions and the earlier overview. */
    static final int PROMPT_RESERVE_TOKENS = 1200;
    static final int MIN_TRANSCRIPT_CHARS = 4000;
    static final int MAX_ATTEMPTS = 2;
    static final String JSON_REMINDER = "\n\nReturn only the JSON object described in the instructions, nothing else.";

    private final SummaryEligibility eligibility;
    private final RoomSummaryLock lock;
    private final SummaryJobPublisher publisher;
    private final SummaryCircuitBreaker circuitBreaker;
    private final SettingsService settingsService;
    private final SummaryProperties properties;
    private final MessageRepository messageRepository;
    private final RoomSummarySegmentRepository segmentRepository;
    private final RoomSummaryStateRepository stateRepository;
    private final TranscriptRenderer renderer;
    private final LlmClient llmClient;
    private final SummaryOutputValidator validator;
    private final RoomSummaryWriter writer;
    private final SimpMessagingTemplate messagingTemplate;
    private final Clock clock;
    private final Duration retryDelay;

    @Autowired
    public RoomSummaryGenerator(SummaryEligibility eligibility, RoomSummaryLock lock, SummaryJobPublisher publisher,
                                SummaryCircuitBreaker circuitBreaker, SettingsService settingsService,
                                SummaryProperties properties, MessageRepository messageRepository,
                                RoomSummarySegmentRepository segmentRepository,
                                RoomSummaryStateRepository stateRepository, TranscriptRenderer renderer,
                                LlmClient llmClient, SummaryOutputValidator validator, RoomSummaryWriter writer,
                                SimpMessagingTemplate messagingTemplate) {
        this(eligibility, lock, publisher, circuitBreaker, settingsService, properties, messageRepository,
                segmentRepository, stateRepository, renderer, llmClient, validator, writer, messagingTemplate,
                Clock.systemUTC(), Duration.ofSeconds(2));
    }

    RoomSummaryGenerator(SummaryEligibility eligibility, RoomSummaryLock lock, SummaryJobPublisher publisher,
                         SummaryCircuitBreaker circuitBreaker, SettingsService settingsService,
                         SummaryProperties properties, MessageRepository messageRepository,
                         RoomSummarySegmentRepository segmentRepository, RoomSummaryStateRepository stateRepository,
                         TranscriptRenderer renderer, LlmClient llmClient, SummaryOutputValidator validator,
                         RoomSummaryWriter writer, SimpMessagingTemplate messagingTemplate, Clock clock,
                         Duration retryDelay) {
        this.eligibility = eligibility;
        this.lock = lock;
        this.publisher = publisher;
        this.circuitBreaker = circuitBreaker;
        this.settingsService = settingsService;
        this.properties = properties;
        this.messageRepository = messageRepository;
        this.segmentRepository = segmentRepository;
        this.stateRepository = stateRepository;
        this.renderer = renderer;
        this.llmClient = llmClient;
        this.validator = validator;
        this.writer = writer;
        this.messagingTemplate = messagingTemplate;
        this.clock = clock;
        this.retryDelay = retryDelay;
    }

    public void generate(SummaryJob job) {
        boolean more = false;
        String token = null;
        try {
            if (!eligibility.isFeatureAvailable()) {
                return;
            }
            // Up to two model calls, plus loading and saving
            Duration lockTtl = Duration.ofMillis(2L * properties.getReadTimeoutMs()).plusSeconds(60);
            token = lock.tryAcquire(job.roomId(), lockTtl);
            if (token == null) {
                log.debug("[Summary] Room {} is already being summarized; dropping {}", job.roomId(), job.encode());
                return;
            }
            if (!eligibility.isRoomSubscribed(job.roomId())) {
                return;
            }
            more = run(job, settingsService.getServerSettings());
        } catch (RuntimeException e) {
            log.error("[Summary] Job {} failed: {}", job.encode(), e.getMessage(), e);
        } finally {
            if (token != null) {
                lock.release(job.roomId(), token);
            }
            publisher.finished(job);
        }
        if (more) {
            publisher.publish(SummaryJob.scheduled(job.roomId()));
        }
    }

    /** Returns true when more messages wait after the segment just written. */
    private boolean run(SummaryJob job, ServerSettingsDTO settings) {
        long roomId = job.roomId();
        int maxMessages = positive(settings.getSummaryMaxMessagesPerSegment(), 300);
        Duration interval = Duration.ofMinutes(positive(settings.getSummaryIntervalMinutes(), 30));
        String language = SupportedLanguages.orDefault(settings.getSummaryLanguage());

        RoomSummarySegment stale = null;
        long afterId;
        long upToId = Long.MAX_VALUE;
        if (job.trigger() == Trigger.REGENERATE) {
            stale = segmentRepository.findById(job.segmentId())
                    .filter(segment -> segment.getRoomId() == roomId)
                    .filter(segment -> segment.getStatus() == RoomSummarySegment.Status.STALE)
                    .orElse(null);
            if (stale == null) {
                return false;
            }
            afterId = stale.getFromMessageId();
            upToId = stale.getToMessageId();
        } else {
            Optional<Long> watermark = stateRepository.findByRoomId(roomId)
                    .map(RoomSummaryState::getLastSummarizedMessageId);
            if (watermark.isPresent()) {
                afterId = watermark.get();
            } else {
                List<Long> recent = messageRepository.findRecentSummarizableIds(roomId,
                        clock.instant().minus(INITIAL_LOOKBACK), PageRequest.of(0, maxMessages));
                if (recent.isEmpty()) {
                    return false;
                }
                afterId = recent.getLast() - 1;
            }
        }

        List<Message> messages = messageRepository.findForSummary(roomId, afterId, upToId,
                PageRequest.of(0, maxMessages));
        if (messages.isEmpty()) {
            if (stale != null) {
                removeSegment(stale);
            }
            return false;
        }
        int budgetChars = Math.max(MIN_TRANSCRIPT_CHARS, (properties.getContextTokens() - PROMPT_RESERVE_TOKENS
                - SummaryPrompt.MAX_OUTPUT_TOKENS) * TranscriptRenderer.CHARS_PER_TOKEN);
        TranscriptRenderer.RenderedTranscript transcript = renderer.render(
                messages.stream().map(RoomSummaryGenerator::toTranscript).toList(), ZoneId.systemDefault(), budgetChars);
        if (transcript.includedCount() == 0) {
            // Only SYSTEM messages: nothing to summarize
            if (stale != null) {
                removeSegment(stale);
            } else {
                writer.skipTo(roomId, transcript.lastMessageId());
            }
            return false;
        }

        String earlier = segmentRepository
                .findFirstByRoomIdAndStatusAndToMessageIdLessThanEqualOrderByToMessageIdDesc(roomId,
                        RoomSummarySegment.Status.READY, afterId)
                .map(segment -> segment.getContent() != null ? segment.getContent().get("overview") : null)
                .filter(String.class::isInstance)
                .map(String.class::cast)
                .orElse(null);

        Answer answer = ask(SummaryPrompt.systemPrompt(language), SummaryPrompt.userPrompt(earlier, transcript.text()));
        if (answer == null) {
            int failures = writer.recordFailure(roomId, interval);
            log.warn("[Summary] No summary for room {} ({} failure(s) in a row)", roomId, failures);
            return false;
        }

        long toId = stale != null ? stale.getToMessageId() : transcript.lastMessageId();
        RoomSummarySegment saved = writer.saveSegment(new RoomSummaryWriter.SegmentDraft(roomId, afterId, toId,
                transcript.firstMessageAt(), transcript.lastMessageAt(), transcript.includedCount(), answer.content(),
                language, job.trigger(), answer.completion().model(), SummaryPrompt.VERSION,
                answer.completion().inputTokens(), answer.completion().outputTokens(),
                answer.completion().durationMs(), answer.attempts()));
        log.info("[Summary] Room {}: segment {} ({} messages, {} ms)", roomId, saved.getId(),
                transcript.includedCount(), answer.completion().durationMs());
        notifyRoom(roomId, saved.getId());

        return stale == null && (messages.size() >= maxMessages || transcript.consumedCount() < messages.size());
    }

    private record Answer(SummaryContent content, LlmClient.Completion completion, int attempts) {
    }

    /** Asks the model, with one retry; null when no usable answer came back. */
    private Answer ask(String systemPrompt, String userPrompt) {
        String prompt = userPrompt;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                LlmClient.Completion completion = llmClient.complete(systemPrompt, prompt, SummaryPrompt.SCHEMA_NAME,
                        SummaryPrompt.jsonSchema(), SummaryPrompt.MAX_OUTPUT_TOKENS);
                circuitBreaker.recordSuccess();
                if (completion.truncated()) {
                    throw new InvalidSummaryException("Answer cut off by the token limit");
                }
                return new Answer(validator.parse(completion.content()), completion, attempt);
            } catch (InvalidSummaryException e) {
                log.warn("[Summary] Unusable answer (attempt {}): {}", attempt, e.getMessage());
                prompt = userPrompt + JSON_REMINDER;
            } catch (LlmException e) {
                circuitBreaker.recordFailure();
                log.warn("[Summary] LLM call failed (attempt {}): {}", attempt, e.getMessage());
                if (!e.isRetryable() || circuitBreaker.isOpen()) {
                    return null;
                }
                pause();
            }
        }
        return null;
    }

    private void pause() {
        try {
            Thread.sleep(retryDelay);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private void removeSegment(RoomSummarySegment segment) {
        writer.deleteSegment(segment.getId());
        notifyRoom(segment.getRoomId(), segment.getId());
    }

    private void notifyRoom(long roomId, long segmentId) {
        try {
            messagingTemplate.convertAndSend("/topic/room." + roomId, WebSocketMessage.builder()
                    .type(WebSocketMessage.MessageType.ROOM_SUMMARY_UPDATED)
                    .timestamp(clock.instant())
                    .data(Map.of("roomId", roomId, "segmentId", segmentId))
                    .build());
        } catch (RuntimeException e) {
            log.warn("[Summary] Could not notify room {}: {}", roomId, e.getMessage());
        }
    }

    static TranscriptMessage toTranscript(Message message) {
        Map<String, Object> content = message.getContent() == null ? Map.of() : message.getContent();
        String replyToSender = null;
        String replyToText = null;
        if (content.get("quote") instanceof Map<?, ?> quote) {
            replyToSender = quote.get("senderName") instanceof String name ? name : null;
            replyToText = quote.get("text") instanceof String text ? text : null;
        }
        return new TranscriptMessage(message.getId(), message.getTimestamp(), message.getSender().getDisplayName(),
                message.getSender().getUsername(), message.getType(), content, replyToSender, replyToText);
    }

    private static int positive(Integer value, int fallback) {
        return value != null && value > 0 ? value : fallback;
    }
}
