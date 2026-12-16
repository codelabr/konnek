package com.codelabr.chatserver.summary;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Parses and bounds the model's answer. Only the schema's fields survive, every string is trimmed, stripped of
 * control characters and cut to a maximum length, and lists are capped, so a misbehaving model cannot store or
 * show more than a summary's worth of text. Fails when the answer is not JSON or has no overview.
 */
@Component
@RequiredArgsConstructor
public class SummaryOutputValidator {

    static final int MAX_OVERVIEW_CHARS = 800;
    static final int MAX_ITEM_CHARS = 300;
    static final int MAX_TOPICS = 6;
    static final int MAX_POINTS = 5;
    static final int MAX_LIST_ENTRIES = 10;

    private static final Pattern CODE_FENCE = Pattern.compile("^```(?:json)?\\s*|\\s*```$");
    private static final Pattern CONTROL = Pattern.compile("\\p{Cntrl}");
    private static final Pattern SPACES = Pattern.compile("\\s+");

    private final JsonMapper jsonMapper;

    public SummaryContent parse(String answer) {
        if (answer == null || answer.isBlank()) {
            throw new InvalidSummaryException("Empty answer");
        }
        Map<?, ?> root;
        try {
            // Some models wrap JSON in a markdown code fence even when asked not to
            root = jsonMapper.readValue(CODE_FENCE.matcher(answer.strip()).replaceAll(""), Map.class);
        } catch (JacksonException e) {
            throw new InvalidSummaryException("Answer is not a JSON object", e);
        }
        if (root == null) {
            throw new InvalidSummaryException("Answer is not a JSON object");
        }
        String overview = text(root.get("overview"), MAX_OVERVIEW_CHARS);
        if (overview == null) {
            throw new InvalidSummaryException("Answer has no overview");
        }
        List<SummaryContent.Topic> topics = new ArrayList<>();
        for (Object entry : list(root.get("topics"))) {
            if (topics.size() == MAX_TOPICS) {
                break;
            }
            if (entry instanceof Map<?, ?> topic) {
                String title = text(topic.get("title"), MAX_ITEM_CHARS);
                if (title != null) {
                    topics.add(new SummaryContent.Topic(title, texts(topic.get("points"), MAX_POINTS)));
                }
            }
        }
        List<SummaryContent.ActionItem> actionItems = new ArrayList<>();
        for (Object entry : list(root.get("actionItems"))) {
            if (actionItems.size() == MAX_LIST_ENTRIES) {
                break;
            }
            if (entry instanceof Map<?, ?> item) {
                String task = text(item.get("task"), MAX_ITEM_CHARS);
                if (task != null) {
                    actionItems.add(new SummaryContent.ActionItem(text(item.get("owner"), MAX_ITEM_CHARS), task,
                            text(item.get("due"), MAX_ITEM_CHARS)));
                }
            }
        }
        return new SummaryContent(overview, List.copyOf(topics), texts(root.get("decisions"), MAX_LIST_ENTRIES),
                List.copyOf(actionItems), texts(root.get("openQuestions"), MAX_LIST_ENTRIES));
    }

    private static List<?> list(Object value) {
        return value instanceof List<?> list ? list : List.of();
    }

    private static List<String> texts(Object value, int max) {
        List<String> result = new ArrayList<>();
        for (Object entry : list(value)) {
            if (result.size() == max) {
                break;
            }
            String text = text(entry, MAX_ITEM_CHARS);
            if (text != null) {
                result.add(text);
            }
        }
        return List.copyOf(result);
    }

    /** A cleaned, length-capped string, or null for anything blank or not a string ("null" included). */
    private static String text(Object value, int maxChars) {
        if (!(value instanceof String raw)) {
            return null;
        }
        String text = SPACES.matcher(CONTROL.matcher(raw).replaceAll(" ")).replaceAll(" ").strip();
        if (text.isEmpty() || text.equalsIgnoreCase("null")) {
            return null;
        }
        return text.length() > maxChars ? text.substring(0, maxChars - 1).stripTrailing() + "…" : text;
    }
}
