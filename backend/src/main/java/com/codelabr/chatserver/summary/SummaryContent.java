package com.codelabr.chatserver.summary;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** A validated summary, as stored in {@code room_summary_segments.content} and returned to clients. */
public record SummaryContent(String overview, List<Topic> topics, List<String> decisions,
                             List<ActionItem> actionItems, List<String> openQuestions) {

    public record Topic(String title, List<String> points) {
    }

    /** {@code owner} and {@code due} are null when the conversation did not state them. */
    public record ActionItem(String owner, String task, String due) {
    }

    /** JSON-column form; keys match the output schema. */
    public Map<String, Object> toMap() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("overview", overview);
        map.put("topics", topics.stream()
                .map(topic -> Map.<String, Object>of("title", topic.title(), "points", topic.points()))
                .toList());
        map.put("decisions", decisions);
        map.put("actionItems", actionItems.stream().map(item -> {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("owner", item.owner());
            entry.put("task", item.task());
            entry.put("due", item.due());
            return entry;
        }).toList());
        map.put("openQuestions", openQuestions);
        return map;
    }
}
