package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Message.MessageType;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class TranscriptRendererTest {

    private static final Instant T0 = Instant.parse("2026-12-16T02:42:00Z");
    private static final ZoneId HANOI = ZoneId.of("Asia/Ho_Chi_Minh");

    private final TranscriptRenderer renderer = new TranscriptRenderer();

    private static TranscriptMessage message(long id, MessageType type, Map<String, Object> content) {
        return new TranscriptMessage(id, T0.plusSeconds(id * 60), "Alice Nguyen", "alice", type, content, null, null);
    }

    private static String body(MessageType type, Map<String, Object> content) {
        return TranscriptRenderer.body(message(1, type, content));
    }

    @Test
    void rendersOneLinePerMessageWithLocalTimeNameAndUsername() {
        TranscriptRenderer.RenderedTranscript result = renderer.render(List.of(
                message(1, MessageType.TEXT, Map.of("text", "Hello {{mention:7:Bob Tran}}\nsee you")),
                message(2, MessageType.TEXT, Map.of("text", "Second"))), HANOI, 10_000);

        assertThat(result.text()).isEqualTo("""
                [2026-12-16 09:43] Alice Nguyen (@alice): Hello @Bob Tran / see you
                [2026-12-16 09:44] Alice Nguyen (@alice): Second
                """);
        assertThat(result.includedCount()).isEqualTo(2);
        assertThat(result.lastMessageId()).isEqualTo(2L);
        assertThat(result.firstMessageAt()).isEqualTo(T0.plusSeconds(60));
        assertThat(result.lastMessageAt()).isEqualTo(T0.plusSeconds(120));
    }

    @Test
    void describesEachMessageTypeInWords() {
        assertThat(body(MessageType.IMAGE, Map.of("caption", "the new logo"))).isEqualTo("[shared an image] the new logo");
        assertThat(body(MessageType.IMAGE_GALLERY, Map.of("images", List.of(Map.of(), Map.of(), Map.of()))))
                .isEqualTo("[shared 3 images]");
        assertThat(body(MessageType.VIDEO, Map.of())).isEqualTo("[shared a video]");
        assertThat(body(MessageType.AUDIO, Map.of("duration", 42.4))).isEqualTo("[voice message, 0:42]");
        assertThat(body(MessageType.AUDIO, Map.of())).isEqualTo("[voice message]");
        assertThat(body(MessageType.GIF, Map.of())).isEqualTo("[GIF]");
        assertThat(body(MessageType.FILE, Map.of("filename", "report-q4.xlsx"))).isEqualTo("[shared file: report-q4.xlsx]");
        assertThat(body(MessageType.POLL, Map.of("question", "Lunch?", "options", List.of(
                Map.of("text", "Pho", "voteCount", 3), Map.of("text", "Bun cha", "voteCount", 1)))))
                .isEqualTo("[poll] Lunch? — Pho (3 votes); Bun cha (1 vote)");
        assertThat(body(MessageType.LOCATION, Map.of())).isEqualTo("[shared a location]");
        assertThat(body(MessageType.LIVE_LOCATION, Map.of())).isEqualTo("[shared a live location]");
        assertThat(body(MessageType.CALL, Map.of("callType", "AUDIO", "status", "ENDED", "durationSeconds", 720)))
                .isEqualTo("[voice call, 12 min]");
        assertThat(body(MessageType.CALL, Map.of("callType", "VIDEO", "status", "MISSED"))).isEqualTo("[missed video call]");
        assertThat(body(MessageType.CALL, Map.of("callType", "VIDEO", "isGroupCall", true, "durationSeconds", 300)))
                .isEqualTo("[group video call, 5 min]");
        assertThat(body(MessageType.SYSTEM, Map.of("event", "MEMBER_ADDED"))).isNull();
        assertThat(body(MessageType.TEXT, Map.of("text", "  "))).isNull();
    }

    @Test
    void cutsLongTextAndQuotesTheRepliedMessage() {
        TranscriptMessage reply = new TranscriptMessage(5, T0, "Bob", "bob", MessageType.TEXT,
                Map.of("text", "y".repeat(3000)), "Alice Nguyen", "z".repeat(100));

        String line = renderer.render(List.of(reply), ZoneOffset.UTC, 100_000).text();

        assertThat(line).contains("(reply to Alice Nguyen: \"" + "z".repeat(60) + "…\") ");
        assertThat(line).contains("y".repeat(TranscriptRenderer.MAX_TEXT_CHARS) + "…\n");
        assertThat(line).doesNotContain("y".repeat(TranscriptRenderer.MAX_TEXT_CHARS + 1));
    }

    @Test
    void systemMessagesAreCoveredButNotShown() {
        TranscriptRenderer.RenderedTranscript result = renderer.render(List.of(
                message(1, MessageType.TEXT, Map.of("text", "hi")),
                message(2, MessageType.SYSTEM, Map.of("event", "MEMBER_ADDED"))), ZoneOffset.UTC, 10_000);

        assertThat(result.includedCount()).isEqualTo(1);
        assertThat(result.consumedCount()).isEqualTo(2);
        assertThat(result.lastMessageId()).isEqualTo(2L);
    }

    @Test
    void stopsAtTheBudgetButAlwaysIncludesTheFirstMessage() {
        List<TranscriptMessage> messages = new ArrayList<>();
        for (long id = 1; id <= 10; id++) {
            messages.add(message(id, MessageType.TEXT, Map.of("text", "x".repeat(50))));
        }

        TranscriptRenderer.RenderedTranscript partial = renderer.render(messages, ZoneOffset.UTC, 250);
        assertThat(partial.includedCount()).isBetween(1, 3);
        assertThat(partial.text().length()).isLessThanOrEqualTo(250);
        assertThat(partial.lastMessageId()).isEqualTo((long) partial.includedCount());

        TranscriptRenderer.RenderedTranscript tiny = renderer.render(messages, ZoneOffset.UTC, 10);
        assertThat(tiny.includedCount()).isEqualTo(1);
        assertThat(tiny.lastMessageId()).isEqualTo(1L);
    }

    @Test
    void stripsControlCharactersFromNames() {
        TranscriptMessage message = new TranscriptMessage(1, T0, "Eve\u0007\u001b", "eve", MessageType.TEXT,
                Map.of("text", "hi"), null, null);

        assertThat(renderer.render(List.of(message), ZoneOffset.UTC, 1000).text()).contains("] Eve (@eve): hi");
    }
}
