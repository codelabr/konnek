package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Media;
import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.dto.CacheClearResultDTO;
import com.codelabr.chatserver.dto.CleanupRequest;
import com.codelabr.chatserver.dto.CleanupResultDTO;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.InactiveRoomRepository;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Data maintenance: message retention, removal of media no message uses, archiving of idle rooms (all in chunks,
 * one short transaction per item so a bad row is logged and skipped), and clearing of rebuildable Redis caches.
 * Used by the admin Maintenance page and by {@code MaintenanceScheduler}.
 */
@Slf4j
@Service
public class MaintenanceService {

    static final int CHUNK_SIZE = 200;
    /** Upper bound per step and run (CHUNK_SIZE * MAX_CHUNKS items); a later run continues with the rest. */
    static final int MAX_CHUNKS = 250;
    /** Uploaded media younger than this may still be about to be sent, so it is never treated as unused. */
    static final Duration UNSENT_UPLOAD_GRACE = Duration.ofHours(24);
    /** Redis caches that are rebuilt from the database on a miss. */
    static final List<String> CACHE_KEY_PATTERNS = List.of("user:contacts:*", "room:members:*");
    static final int SCAN_BATCH_SIZE = 500;

    private final MessageRepository messageRepository;
    private final MediaRepository mediaRepository;
    private final InactiveRoomRepository inactiveRoomRepository;
    private final RoomRepository roomRepository;
    private final RoomMembershipCache roomMembershipCache;
    private final RoomArchiveNotifier roomArchiveNotifier;
    private final SettingsService settingsService;
    private final SimpMessagingTemplate messagingTemplate;
    private final RedisTemplate<String, String> redisTemplate;
    private final S3Client s3Client;
    private final String bucketName;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    @Autowired
    public MaintenanceService(MessageRepository messageRepository, MediaRepository mediaRepository,
                              InactiveRoomRepository inactiveRoomRepository, RoomRepository roomRepository,
                              RoomMembershipCache roomMembershipCache, RoomArchiveNotifier roomArchiveNotifier,
                              SettingsService settingsService,
                              SimpMessagingTemplate messagingTemplate, RedisTemplate<String, String> redisTemplate,
                              S3Client s3Client, @Value("${storage.s3.bucket-name}") String bucketName,
                              PlatformTransactionManager transactionManager) {
        this(messageRepository, mediaRepository, inactiveRoomRepository, roomRepository, roomMembershipCache,
                roomArchiveNotifier, settingsService, messagingTemplate, redisTemplate, s3Client, bucketName,
                new TransactionTemplate(transactionManager), Clock.systemUTC());
    }

    MaintenanceService(MessageRepository messageRepository, MediaRepository mediaRepository,
                       InactiveRoomRepository inactiveRoomRepository, RoomRepository roomRepository,
                       RoomMembershipCache roomMembershipCache, RoomArchiveNotifier roomArchiveNotifier,
                       SettingsService settingsService,
                       SimpMessagingTemplate messagingTemplate, RedisTemplate<String, String> redisTemplate,
                       S3Client s3Client, String bucketName, TransactionTemplate transactionTemplate, Clock clock) {
        this.messageRepository = messageRepository;
        this.mediaRepository = mediaRepository;
        this.inactiveRoomRepository = inactiveRoomRepository;
        this.roomRepository = roomRepository;
        this.roomMembershipCache = roomMembershipCache;
        this.roomArchiveNotifier = roomArchiveNotifier;
        this.settingsService = settingsService;
        this.messagingTemplate = messagingTemplate;
        this.redisTemplate = redisTemplate;
        this.s3Client = s3Client;
        this.bucketName = bucketName;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    /** Result of one step: items changed, items that failed, and whether the chunk limit stopped it early. */
    record StepResult(int processed, int failures, boolean incomplete, long bytesFreed) {
        static final StepResult NONE = new StepResult(0, 0, false, 0);
    }

    /**
     * Runs the selected steps in a fixed order (messages, then media, then rooms) so media of messages deleted by
     * the retention step are freed in the same run. Message retention is skipped while it is set to keep forever.
     */
    public CleanupResultDTO runCleanup(CleanupRequest request) {
        ServerSettingsDTO settings = settingsService.getServerSettings();
        Instant now = clock.instant();

        StepResult messages = request.deleteOldMessages()
                ? deleteMessagesPastRetention(settings.getMessageRetentionDays(), now) : StepResult.NONE;
        StepResult media = request.deleteUnusedMedia() ? deleteUnreferencedMedia(now) : StepResult.NONE;
        StepResult rooms = request.archiveInactiveRooms()
                ? archiveInactiveRooms(settings.getInactiveThresholdDays(), now) : StepResult.NONE;

        CleanupResultDTO result = new CleanupResultDTO(messages.processed(), media.processed(), media.bytesFreed(),
                rooms.processed(), messages.failures() + media.failures() + rooms.failures(),
                messages.incomplete() || media.incomplete() || rooms.incomplete(), now);
        log.info("[Maintenance] Cleanup finished: {}", result);
        return result;
    }

    /** Daily job: retention when a retention period is set, auto-archive when enabled. */
    public CleanupResultDTO runScheduledMaintenance() {
        ServerSettingsDTO settings = settingsService.getServerSettings();
        boolean retention = settings.getMessageRetentionDays() != null && settings.getMessageRetentionDays() > 0;
        boolean archive = Boolean.TRUE.equals(settings.getAutoArchiveInactiveRooms());
        // Media of messages removed by retention is freed in the same run
        return runCleanup(new CleanupRequest(retention, retention, archive));
    }

    // ==================== Message retention ====================

    /** Marks every message sent more than {@code retentionDays} ago as deleted; 0 or null keeps everything. */
    StepResult deleteMessagesPastRetention(Integer retentionDays, Instant now) {
        if (retentionDays == null || retentionDays <= 0) {
            log.info("[Maintenance] Message retention is off (keep forever); no messages deleted");
            return StepResult.NONE;
        }
        Instant cutoff = now.minus(Duration.ofDays(retentionDays));
        int deleted = 0;
        int failures = 0;
        long afterId = 0;
        for (int chunk = 0; chunk < MAX_CHUNKS; chunk++) {
            List<Long> ids = messageRepository.findUndeletedIdsSentBefore(cutoff, afterId, PageRequest.of(0, CHUNK_SIZE));
            if (ids.isEmpty()) {
                return new StepResult(deleted, failures, false, 0);
            }
            Map<Long, List<Long>> deletedByRoom = new LinkedHashMap<>();
            for (Long id : ids) {
                try {
                    Long roomId = transactionTemplate.execute(status -> retireMessage(id, cutoff));
                    if (roomId != null) {
                        deletedByRoom.computeIfAbsent(roomId, k -> new ArrayList<>()).add(id);
                        deleted++;
                    }
                } catch (RuntimeException e) {
                    failures++;
                    log.warn("[Maintenance] Could not delete message {}: {}", id, e.getMessage());
                }
            }
            broadcastDeletions(deletedByRoom, now);
            afterId = ids.getLast();
            if (ids.size() < CHUNK_SIZE) {
                return new StepResult(deleted, failures, false, 0);
            }
        }
        log.warn("[Maintenance] Message retention stopped after {} chunks; the rest follows in the next run", MAX_CHUNKS);
        return new StepResult(deleted, failures, true, 0);
    }

    /**
     * Same representation as "delete for everyone" (isDeleted, which the search outbox listener turns into an index
     * removal), and additionally drops the content, reactions and pin: retention means the data is gone.
     * Returns the room id, or null when the message no longer qualifies.
     */
    private Long retireMessage(Long messageId, Instant cutoff) {
        Message message = messageRepository.findById(messageId).orElse(null);
        if (message == null || Boolean.TRUE.equals(message.getIsDeleted()) || !message.getTimestamp().isBefore(cutoff)) {
            return null;
        }
        message.setIsDeleted(true);
        message.setContent(new HashMap<>());
        message.getReactions().clear();
        message.setIsPinned(false);
        message.setPinnedAt(null);
        message.setPinnedBy(null);
        messageRepository.save(message);
        return message.getRoom().getId();
    }

    /** Tells open clients, room by room, which messages are gone and what the room's latest message now is. */
    private void broadcastDeletions(Map<Long, List<Long>> deletedByRoom, Instant now) {
        deletedByRoom.forEach((roomId, messageIds) -> {
            try {
                MessageService.LastMessageInfo last =
                        MessageService.LastMessageInfo.fromMessage(messageRepository.findLatestMessageByRoomId(roomId));
                for (Long messageId : messageIds) {
                    messagingTemplate.convertAndSend("/topic/room." + roomId, WebSocketMessage.builder()
                            .type(WebSocketMessage.MessageType.MESSAGE_DELETED)
                            .timestamp(now)
                            .data(new MessageService.MessageDeleted(messageId, last))
                            .build());
                }
            } catch (RuntimeException e) {
                log.warn("[Maintenance] Could not notify room {} about deleted messages: {}", roomId, e.getMessage());
            }
        });
    }

    // ==================== Unused media ====================

    /** Deletes media rows (and their stored objects) that no remaining message uses. */
    StepResult deleteUnreferencedMedia(Instant now) {
        Instant uploadedBefore = now.minus(UNSENT_UPLOAD_GRACE);
        int deleted = 0;
        int failures = 0;
        long bytes = 0;
        long afterId = 0;
        for (int chunk = 0; chunk < MAX_CHUNKS; chunk++) {
            List<Long> ids = mediaRepository.findUnreferencedIds(uploadedBefore, afterId, CHUNK_SIZE);
            if (ids.isEmpty()) {
                return new StepResult(deleted, failures, false, bytes);
            }
            for (Long id : ids) {
                try {
                    Media removed = transactionTemplate.execute(status -> removeMediaRow(id));
                    if (removed != null) {
                        deleted++;
                        bytes += removed.getSize() != null ? removed.getSize() : 0;
                        // The row is gone first: a failed object delete leaves an orphaned object, never a
                        // media row pointing at nothing
                        deleteObject(removed.getStorageKey());
                        deleteObject(removed.getThumbnailKey());
                    }
                } catch (RuntimeException e) {
                    failures++;
                    log.warn("[Maintenance] Could not delete media {}: {}", id, e.getMessage());
                }
            }
            afterId = ids.getLast();
            if (ids.size() < CHUNK_SIZE) {
                return new StepResult(deleted, failures, false, bytes);
            }
        }
        log.warn("[Maintenance] Media cleanup stopped after {} chunks; the rest follows in the next run", MAX_CHUNKS);
        return new StepResult(deleted, failures, true, bytes);
    }

    private Media removeMediaRow(Long mediaId) {
        Media media = mediaRepository.findById(mediaId).orElse(null);
        if (media == null) {
            return null;
        }
        // The owning (deleted) message is left as an uninitialised proxy, so its cascade never sees this row again
        mediaRepository.delete(media);
        return media;
    }

    private void deleteObject(String key) {
        if (key == null || key.isBlank()) {
            return;
        }
        try {
            s3Client.deleteObject(DeleteObjectRequest.builder().bucket(bucketName).key(key).build());
        } catch (RuntimeException e) {
            log.warn("[Maintenance] Could not delete storage object {}: {}", key, e.getMessage());
        }
    }

    // ==================== Inactive rooms ====================

    /** Archives groups and channels without any message in the last {@code thresholdDays} days. */
    StepResult archiveInactiveRooms(Integer thresholdDays, Instant now) {
        if (thresholdDays == null || thresholdDays <= 0) {
            return StepResult.NONE;
        }
        Instant cutoff = now.minus(Duration.ofDays(thresholdDays));
        int archived = 0;
        int failures = 0;
        long afterId = 0;
        for (int chunk = 0; chunk < MAX_CHUNKS; chunk++) {
            List<Long> ids = inactiveRoomRepository.findInactiveRoomIds(cutoff, afterId, CHUNK_SIZE);
            if (ids.isEmpty()) {
                return new StepResult(archived, failures, false, 0);
            }
            for (Long id : ids) {
                try {
                    Boolean done = transactionTemplate.execute(status -> archiveRoom(id, cutoff, now));
                    if (Boolean.TRUE.equals(done)) {
                        archived++;
                    }
                } catch (RuntimeException e) {
                    failures++;
                    log.warn("[Maintenance] Could not archive room {}: {}", id, e.getMessage());
                }
            }
            afterId = ids.getLast();
            if (ids.size() < CHUNK_SIZE) {
                return new StepResult(archived, failures, false, 0);
            }
        }
        log.warn("[Maintenance] Room archiving stopped after {} chunks; the rest follows in the next run", MAX_CHUNKS);
        return new StepResult(archived, failures, true, 0);
    }

    private boolean archiveRoom(Long roomId, Instant cutoff, Instant now) {
        if (inactiveRoomRepository.archiveIfInactive(roomId, cutoff, now) != 1) {
            return false;
        }
        roomMembershipCache.invalidateAfterCommit(roomId);
        // Same client notification as an admin archive (clients drop the room from their lists)
        roomRepository.findById(roomId).ifPresent(roomArchiveNotifier::notifyArchiveChange);
        log.info("[Maintenance] Archived inactive room {}", roomId);
        return true;
    }

    // ==================== Caches ====================

    /** Deletes the rebuildable Redis caches with SCAN + DEL in batches (never KEYS). */
    public CacheClearResultDTO clearCaches() {
        Map<String, Long> removedByPattern = new LinkedHashMap<>();
        long total = 0;
        for (String pattern : CACHE_KEY_PATTERNS) {
            long removed = deleteKeysMatching(pattern);
            removedByPattern.put(pattern, removed);
            total += removed;
        }
        log.info("[Maintenance] Cleared {} cache keys: {}", total, removedByPattern);
        return new CacheClearResultDTO(total, removedByPattern);
    }

    private long deleteKeysMatching(String pattern) {
        long removed = 0;
        List<String> batch = new ArrayList<>(SCAN_BATCH_SIZE);
        ScanOptions options = ScanOptions.scanOptions().match(pattern).count(SCAN_BATCH_SIZE).build();
        try (Cursor<String> cursor = redisTemplate.scan(options)) {
            while (cursor.hasNext()) {
                batch.add(cursor.next());
                if (batch.size() >= SCAN_BATCH_SIZE) {
                    removed += deleteBatch(batch);
                }
            }
        }
        return removed + deleteBatch(batch);
    }

    private long deleteBatch(List<String> keys) {
        if (keys.isEmpty()) {
            return 0;
        }
        Long removed = redisTemplate.delete(keys);
        keys.clear();
        return removed != null ? removed : 0;
    }
}
