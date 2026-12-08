package com.codelabr.chatserver.search;

import com.codelabr.chatserver.repository.MessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Full-text message search backed by Meilisearch (typo-tolerant, accent-insensitive, ranked).
 *
 * Meilisearch only narrows down candidates: every hit is re-checked against the database for the searching user
 * (room membership, "delete for me", cleared history, deleted messages), so a stale or lagging index can never
 * reveal a message the user may not see. Returns empty when Meilisearch is disabled or failing, and the caller
 * falls back to SQL search.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MessageSearchService {

    private static final String HIGHLIGHT_PRE = "<mark>";
    private static final String HIGHLIGHT_POST = "</mark>";
    private static final int SNIPPET_WORDS = 24;
    private static final String FILE_PREFIX = "\uD83D\uDCCE ";

    private final MeilisearchClient meilisearchClient;
    private final MessageRepository messageRepository;

    /**
     * Highlighted text when the match is in the message text/caption; otherwise the highlighted file name,
     * prefixed with a paperclip so the user sees why a file matched.
     */
    private static String snippetOf(Map<?, ?> hit) {
        if (!(hit.get("_formatted") instanceof Map<?, ?> formatted)) {
            return "";
        }
        String text = formatted.get("text") instanceof String t ? t : "";
        String fileName = formatted.get("fileName") instanceof String f ? f : "";
        if (text.contains(HIGHLIGHT_PRE) || fileName.isEmpty()) {
            return text;
        }
        return text.isEmpty() || fileName.contains(HIGHLIGHT_PRE) ? FILE_PREFIX + fileName : text;
    }

    /** Ordered visible hits: message id -> highlighted snippet. */
    public record SearchPage(LinkedHashMap<Long, String> hits, long total) { }

    public Optional<SearchPage> search(Long userId, String keyword, Collection<Long> roomIds, Long senderId,
                                       Instant from, Instant to, int limit, int offset) {
        if (!meilisearchClient.isEnabled() || keyword == null || keyword.isBlank()) {
            return Optional.empty();
        }
        if (roomIds.isEmpty()) {
            return Optional.of(new SearchPage(new LinkedHashMap<>(), 0));
        }
        try {
            List<String> filters = new ArrayList<>();
            filters.add("roomId IN [" + roomIds.stream().map(String::valueOf).collect(Collectors.joining(",")) + "]");
            if (senderId != null) {
                filters.add("senderId = " + senderId);
            }
            if (from != null) {
                filters.add("timestamp >= " + from.toEpochMilli());
            }
            if (to != null) {
                filters.add("timestamp <= " + to.toEpochMilli());
            }

            Map<String, Object> request = new HashMap<>();
            request.put("q", keyword);
            request.put("filter", String.join(" AND ", filters));
            request.put("sort", List.of("timestamp:desc"));
            request.put("limit", limit);
            request.put("offset", offset);
            request.put("attributesToRetrieve", List.of("id"));
            request.put("attributesToCrop", List.of("text"));
            request.put("cropLength", SNIPPET_WORDS);
            request.put("attributesToHighlight", List.of("text", "fileName"));
            request.put("highlightPreTag", HIGHLIGHT_PRE);
            request.put("highlightPostTag", HIGHLIGHT_POST);

            Map<String, Object> response = meilisearchClient.search(request);
            List<?> rawHits = response != null && response.get("hits") instanceof List<?> l ? l : List.of();
            long total = response != null && response.get("estimatedTotalHits") instanceof Number n ? n.longValue() : 0L;

            LinkedHashMap<Long, String> candidates = new LinkedHashMap<>();
            for (Object rawHit : rawHits) {
                if (rawHit instanceof Map<?, ?> hit && hit.get("id") instanceof Number id) {
                    candidates.put(id.longValue(), snippetOf(hit));
                }
            }
            if (candidates.isEmpty()) {
                return Optional.of(new SearchPage(candidates, total));
            }

            Set<Long> visible = new HashSet<>();
            for (Number id : messageRepository.findVisibleIdsForUser(new ArrayList<>(candidates.keySet()), userId)) {
                visible.add(id.longValue());
            }
            LinkedHashMap<Long, String> hits = new LinkedHashMap<>();
            candidates.forEach((id, snippet) -> {
                if (visible.contains(id)) {
                    hits.put(id, snippet);
                }
            });
            long hidden = candidates.size() - hits.size();
            return Optional.of(new SearchPage(hits, Math.max(hits.size(), total - hidden)));
        } catch (Exception e) {
            log.warn("[Search] Meilisearch query failed, falling back to SQL: {}", e.getMessage());
            return Optional.empty();
        }
    }
}
