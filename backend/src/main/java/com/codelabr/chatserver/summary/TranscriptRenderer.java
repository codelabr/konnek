package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Message.MessageType;
import com.codelabr.chatserver.util.MentionText;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Turns messages into the transcript the model reads: one line per message, {@code [time] Name (@username): text},
 * with media, polls, locations and calls described in words. SYSTEM messages are left out. Rendering stops before
 * the transcript would exceed the character budget, so the caller knows which messages a segment covers.
 */
@Component
public class TranscriptRenderer {

    /** Longest message text kept; longer text is cut with an ellipsis. */
    static final int MAX_TEXT_CHARS = 2000;
    static final int REPLY_QUOTE_CHARS = 60;
    /** Rough characters per token, used to turn the token budget into a character budget. */
    public static final int CHARS_PER_TOKEN = 4;

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm", Locale.ROOT);
    private static final Pattern LINE_BREAKS = Pattern.compile("\\s*\\R\\s*");
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cntrl}&&[^\\n]]");

    /**
     * Renders messages in the given order until {@code maxChars} would be exceeded. The first message is always
     * included, so a segment never ends up empty.
     */
    public RenderedTranscript render(List<TranscriptMessage> messages, ZoneId zone, int maxChars) {
        StringBuilder transcript = new StringBuilder();
        int included = 0;
        Long lastId = null;
        Instant first = null;
        Instant last = null;
        int consumed = 0;
        for (TranscriptMessage message : messages) {
            String body = body(message);
            if (body == null) {
                // nothing to say (SYSTEM): covered by the segment, not shown to the model
                consumed++;
                lastId = message.id();
                continue;
            }
            String line = "[" + TIME.format(message.timestamp().atZone(zone)) + "] " + sender(message) + ": "
                    + replyPrefix(message) + body + "\n";
            if (included > 0 && transcript.length() + line.length() > maxChars) {
                break;
            }
            transcript.append(line);
            included++;
            consumed++;
            lastId = message.id();
            if (first == null) {
                first = message.timestamp();
            }
            last = message.timestamp();
        }
        return new RenderedTranscript(transcript.toString(), included, consumed, lastId, first, last);
    }

    private static String sender(TranscriptMessage message) {
        String name = clean(message.senderName());
        String username = clean(message.senderUsername());
        if (name.isBlank()) {
            return username.isBlank() ? "Unknown" : "@" + username;
        }
        return username.isBlank() ? name : name + " (@" + username + ")";
    }

    private static String replyPrefix(TranscriptMessage message) {
        if (message.replyToSender() == null && message.replyToText() == null) {
            return "";
        }
        String quote = message.replyToText() == null ? "" : oneLine(MentionText.toPlainText(message.replyToText()));
        if (quote.length() > REPLY_QUOTE_CHARS) {
            quote = quote.substring(0, REPLY_QUOTE_CHARS) + "…";
        }
        String who = message.replyToSender() == null ? "a message" : clean(message.replyToSender());
        return quote.isBlank() ? "(reply to " + who + ") " : "(reply to " + who + ": \"" + quote + "\") ";
    }

    /** The message in words, or null when it should not appear in the transcript. */
    static String body(TranscriptMessage message) {
        Map<String, Object> content = message.content() == null ? Map.of() : message.content();
        String text = text(content);
        return switch (message.type()) {
            case TEXT -> text.isBlank() ? null : text;
            case IMAGE -> withCaption("[shared an image]", text);
            case IMAGE_GALLERY -> {
                int count = content.get("images") instanceof List<?> images ? images.size() : 0;
                yield withCaption(count > 1 ? "[shared " + count + " images]" : "[shared an image]", text);
            }
            case VIDEO -> withCaption("[shared a video]", text);
            case AUDIO -> {
                Integer seconds = seconds(content.get("duration"), content.get("durationSeconds"));
                yield withCaption(seconds == null ? "[voice message]"
                        : "[voice message, " + seconds / 60 + ":" + String.format(Locale.ROOT, "%02d", seconds % 60)
                        + "]", text);
            }
            case GIF -> withCaption("[GIF]", text);
            case FILE -> {
                String name = content.get("filename") instanceof String f ? clean(f) : "";
                yield withCaption(name.isBlank() ? "[shared a file]" : "[shared file: " + name + "]", text);
            }
            case POLL -> poll(content);
            case LOCATION -> withCaption("[shared a location]", text);
            case LIVE_LOCATION -> withCaption("[shared a live location]", text);
            case CALL -> call(content);
            case SYSTEM -> null;
        };
    }

    private static String poll(Map<String, Object> content) {
        String question = content.get("question") instanceof String q ? oneLine(q) : "";
        StringBuilder poll = new StringBuilder("[poll] ").append(question.isBlank() ? "(no question)" : question);
        if (content.get("options") instanceof List<?> options && !options.isEmpty()) {
            poll.append(" — ");
            boolean firstOption = true;
            for (Object option : options) {
                if (!(option instanceof Map<?, ?> map) || !(map.get("text") instanceof String optionText)) {
                    continue;
                }
                poll.append(firstOption ? "" : "; ").append(oneLine(optionText));
                if (map.get("voteCount") instanceof Number votes) {
                    poll.append(" (").append(votes.intValue()).append(votes.intValue() == 1 ? " vote)" : " votes)");
                }
                firstOption = false;
            }
        }
        return poll.toString();
    }

    private static String call(Map<String, Object> content) {
        String kind = "VIDEO".equals(content.get("callType")) ? "video call" : "voice call";
        if (Boolean.TRUE.equals(content.get("isGroupCall"))) {
            kind = "group " + kind;
        }
        Object status = content.get("status");
        if ("MISSED".equals(status)) {
            return "[missed " + kind + "]";
        }
        if ("DECLINED".equals(status)) {
            return "[declined " + kind + "]";
        }
        Integer seconds = seconds(content.get("durationSeconds"), null);
        if (seconds == null || seconds <= 0) {
            return "[" + kind + "]";
        }
        int minutes = Math.max(1, Math.round(seconds / 60f));
        return "[" + kind + ", " + minutes + " min]";
    }

    private static String text(Map<String, Object> content) {
        Object raw = content.get("text") instanceof String t && !t.isBlank() ? t : content.get("caption");
        if (!(raw instanceof String value) || value.isBlank()) {
            return "";
        }
        String text = oneLine(MentionText.toPlainText(value));
        return text.length() > MAX_TEXT_CHARS ? text.substring(0, MAX_TEXT_CHARS) + "…" : text;
    }

    private static String withCaption(String description, String caption) {
        return caption.isBlank() ? description : description + " " + caption;
    }

    private static Integer seconds(Object value, Object fallback) {
        Object chosen = value instanceof Number ? value : fallback;
        return chosen instanceof Number n ? (int) Math.round(n.doubleValue()) : null;
    }

    /** Line breaks become " / " so each message stays on one transcript line. */
    private static String oneLine(String value) {
        return clean(LINE_BREAKS.matcher(value.strip()).replaceAll(" / "));
    }

    private static String clean(String value) {
        return value == null ? "" : CONTROL.matcher(value).replaceAll("").strip();
    }

    /**
     * The rendered text, how many messages it shows ({@code includedCount}) and how many of the input it covers
     * ({@code consumedCount}, including skipped SYSTEM messages), up to {@code lastMessageId}.
     */
    public record RenderedTranscript(String text, int includedCount, int consumedCount, Long lastMessageId,
                                     Instant firstMessageAt, Instant lastMessageAt) {
    }
}
