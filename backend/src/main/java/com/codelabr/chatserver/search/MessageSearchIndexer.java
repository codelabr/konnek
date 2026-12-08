package com.codelabr.chatserver.search;

import com.codelabr.chatserver.config.ClusterRoles;
import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.util.MentionText;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Drains the search outbox into Meilisearch. Each outbox row only names a message id; the indexer re-reads the
 * message and upserts it (TEXT, IMAGE, IMAGE_GALLERY, VIDEO or FILE with text, caption or file name, not
 * deleted) or removes it from the index otherwise, so processing is idempotent
 * and the latest state always wins. Rows are deleted only after Meilisearch accepted the batch: if it is down,
 * they stay and are retried on the next tick.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MessageSearchIndexer {

    private static final int BATCH_SIZE = 500;
    // Bounded work per tick so a big backlog (e.g. initial reindex) cannot monopolise the scheduler thread
    private static final int MAX_BATCHES_PER_TICK = 20;

    private final MeilisearchClient meilisearchClient;
    private final JdbcTemplate jdbcTemplate;
    private final MessageRepository messageRepository;
    private final TransactionTemplate transactionTemplate;
    private final ClusterRoles clusterRoles;

    private final AtomicBoolean running = new AtomicBoolean(false);
    private volatile boolean ready = false;

    // synchronized: called by the startup event and, until it succeeds, by the scheduler — only one may run
    @EventListener(ApplicationReadyEvent.class)
    public synchronized void initialize() {
        // Only workers index; api nodes just write the outbox (MessageSearchListener)
        if (!meilisearchClient.isEnabled() || ready || !clusterRoles.isWorker()) {
            return;
        }
        try {
            meilisearchClient.ensureIndex();
            ready = true;
            // Empty or out of sync (e.g. after new message types became searchable): queue everything again.
            // Upserts are idempotent, so an unnecessary resync only costs time.
            long indexed = meilisearchClient.documentCount();
            long indexable = countIndexableMessages();
            if (indexed != indexable) {
                int queued = enqueueAllIndexableMessages();
                log.info("[Search] Index has {} documents but {} messages are searchable: queued {} for indexing",
                        indexed, indexable, queued);
            }
        } catch (Exception e) {
            // Retried on the next tick; search falls back to SQL meanwhile
            log.warn("[Search] Meilisearch not ready yet: {}", e.getMessage());
        }
    }

    public boolean isEnabled() {
        return meilisearchClient.isEnabled();
    }

    /** Clears the index and queues every searchable message again (admin action). */
    public int reindexAll() {
        if (!meilisearchClient.isEnabled()) {
            return 0;
        }
        meilisearchClient.ensureIndex();
        meilisearchClient.deleteAll();
        jdbcTemplate.update("DELETE FROM search_outbox");
        return enqueueAllIndexableMessages();
    }

    // SQL mirror of toDocument(): text messages with text, and media messages (which always carry a file name)
    private static final String INDEXABLE_MESSAGES_WHERE = """
            is_deleted = false AND (
                (type = 'TEXT' AND TRIM(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(content, '$.text')), '')) <> '')
                OR type IN ('IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'FILE'))
            """;

    private long countIndexableMessages() {
        Long count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM messages WHERE " + INDEXABLE_MESSAGES_WHERE, Long.class);
        return count != null ? count : 0L;
    }

    private int enqueueAllIndexableMessages() {
        return jdbcTemplate.update("INSERT INTO search_outbox (message_id, created_at) "
                + "SELECT id, UTC_TIMESTAMP(6) FROM messages WHERE " + INDEXABLE_MESSAGES_WHERE);
    }

    @Scheduled(fixedDelayString = "${app.search.meilisearch.sync-interval-ms:2000}")
    @SchedulerLock(name = "search-index-drain", lockAtMostFor = "PT5M")
    public void drain() {
        if (!meilisearchClient.isEnabled() || !running.compareAndSet(false, true)) {
            return;
        }
        try {
            if (!ready) {
                initialize();
                if (!ready) {
                    return;
                }
            }
            for (int i = 0; i < MAX_BATCHES_PER_TICK; i++) {
                if (!processBatch()) {
                    break;
                }
            }
        } catch (Exception e) {
            log.warn("[Search] Index sync failed, will retry: {}", e.getMessage());
        } finally {
            running.set(false);
        }
    }

    /** @return true when a full batch was processed (more may be waiting) */
    private boolean processBatch() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, message_id FROM search_outbox ORDER BY id LIMIT ?", BATCH_SIZE);
        if (rows.isEmpty()) {
            return false;
        }
        String outboxIds = rows.stream()
                .map(r -> String.valueOf(((Number) r.get("id")).longValue()))
                .collect(Collectors.joining(","));
        Set<Long> messageIds = rows.stream()
                .map(r -> ((Number) r.get("message_id")).longValue())
                .collect(Collectors.toCollection(LinkedHashSet::new));

        List<Map<String, Object>> documents = new ArrayList<>();
        List<Long> toDelete = new ArrayList<>();
        transactionTemplate.executeWithoutResult(status -> {
            Map<Long, Message> messages = messageRepository.findByIdInWithFetch(new ArrayList<>(messageIds)).stream()
                    .collect(Collectors.toMap(Message::getId, Function.identity()));
            for (Long id : messageIds) {
                Map<String, Object> document = toDocument(messages.get(id));
                if (document != null) {
                    documents.add(document);
                } else {
                    toDelete.add(id);
                }
            }
        });

        meilisearchClient.upsert(documents);
        meilisearchClient.delete(toDelete);
        // Only the rows of this batch (numeric ids read above): changes queued meanwhile are kept for the next one
        jdbcTemplate.update("DELETE FROM search_outbox WHERE id IN (" + outboxIds + ")");
        return rows.size() == BATCH_SIZE;
    }

    /**
     * Index document for a searchable message, or null when it must not be (or no longer be) in the index.
     * Text messages are indexed by their text; images, galleries, videos and files by caption and file name(s).
     * Voice messages are skipped: their file names are generated and only add noise.
     */
    private Map<String, Object> toDocument(Message message) {
        if (message == null || Boolean.TRUE.equals(message.getIsDeleted()) || message.getContent() == null
                || !SEARCHABLE_TYPES.contains(message.getType())) {
            return null;
        }
        Map<String, Object> content = message.getContent();
        String text = content.get("text") instanceof String t && !t.isBlank() ? MentionText.toPlainText(t) : null;
        String fileName = fileNamesOf(content);
        if (text == null && fileName == null) {
            return null;
        }
        Map<String, Object> document = new HashMap<>();
        document.put("id", message.getId());
        document.put("roomId", message.getRoom().getId());
        document.put("senderId", message.getSender() != null ? message.getSender().getId() : null);
        document.put("senderName", message.getSender() != null
                ? (message.getSender().getDisplayName() != null ? message.getSender().getDisplayName() : message.getSender().getUsername())
                : null);
        document.put("text", text);
        document.put("fileName", fileName);
        document.put("type", message.getType().name());
        document.put("timestamp", message.getTimestamp() != null ? message.getTimestamp().toEpochMilli() : 0L);
        return document;
    }

    private static final Set<Message.MessageType> SEARCHABLE_TYPES = Set.of(
            Message.MessageType.TEXT, Message.MessageType.IMAGE, Message.MessageType.IMAGE_GALLERY,
            Message.MessageType.VIDEO, Message.MessageType.FILE);

    /** "filename" of a single attachment, or the space-joined file names of a gallery's images. */
    private static String fileNamesOf(Map<String, Object> content) {
        if (content.get("filename") instanceof String name && !name.isBlank()) {
            return name;
        }
        if (content.get("images") instanceof List<?> images) {
            String names = images.stream()
                    .filter(Map.class::isInstance)
                    .map(image -> ((Map<?, ?>) image).get("filename"))
                    .filter(name -> name instanceof String s && !s.isBlank())
                    .map(Object::toString)
                    .collect(Collectors.joining(" "));
            return names.isBlank() ? null : names;
        }
        return null;
    }
}
