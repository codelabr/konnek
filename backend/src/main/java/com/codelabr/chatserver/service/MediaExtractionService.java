package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.ExtractionStatus;
import com.codelabr.chatserver.domain.Media;
import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;

@Slf4j
@Service
@RequiredArgsConstructor
public class MediaExtractionService {

    private final MediaRepository mediaRepository;
    private final MediaMetadataExtractor mediaMetadataExtractor;
    private final VideoThumbnailService videoThumbnailService;
    private final S3Client s3Client;
    private final SimpMessagingTemplate messagingTemplate;
    private final TransactionTemplate transactionTemplate;

    @Value("${storage.s3.bucket-name:chat-media}")
    private String bucketName;

    @Value("${storage.temp-dir:}")
    private String tempDir;

    /**
     * Async entry point: extract metadata from a temp file, save to DB, and broadcast update if message exists.
     * Ownership of tempFile transfers here — it will be deleted in the finally block.
     */
    @Async("mediaExtractionExecutor")
    public void extractAndUpdateAsync(Long mediaId, File tempFile, String contentType, String originalFilename, String storageKey) {
        extract(mediaId, tempFile, contentType, originalFilename, storageKey);
    }

    /** Local mode without a temp file (e.g. presigned uploads): download the object, then extract. */
    @Async("mediaExtractionExecutor")
    public void extractFromStorageAsync(Long mediaId) {
        extractFromStorage(mediaId);
    }

    /**
     * Worker entry point (queue mode, and presigned uploads in local mode): loads the media row, downloads the
     * object from storage into a temp file and extracts from it.
     */
    public void extractFromStorage(Long mediaId) {
        Media media = transactionTemplate.execute(status -> mediaRepository.findById(mediaId).orElse(null));
        if (media == null) {
            log.warn("[MediaExtraction] Media {} no longer exists, skipping", mediaId);
            return;
        }
        File tempFile;
        try {
            tempFile = (tempDir == null || tempDir.isBlank())
                    ? Files.createTempFile("media_", ".tmp").toFile()
                    : Files.createTempFile(Path.of(tempDir), "media_", ".tmp").toFile();
            try (var in = s3Client.getObject(GetObjectRequest.builder()
                    .bucket(bucketName).key(media.getStorageKey()).build())) {
                Files.copy(in, tempFile.toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (Exception e) {
            log.error("[MediaExtraction] Could not download media {} for extraction: {}", mediaId, e.getMessage());
            markFailed(mediaId);
            return;
        }
        extract(mediaId, tempFile, media.getMimeType(), media.getFilename(), media.getStorageKey());
    }

    /** Extracts metadata from {@code tempFile}, saves it and broadcasts the update. Deletes the temp file. */
    public void extract(Long mediaId, File tempFile, String contentType, String originalFilename, String storageKey) {
        log.info("[MediaExtraction] Starting extraction for media {} ({})", mediaId, originalFilename);

        try {
            String thumbnailKey = null;
            Integer pageCount = null;
            Double durationSeconds = null;
            Integer imageWidth = null;
            Integer imageHeight = null;
            String textPreview = null;

            // Generate thumbnail for videos
            if (contentType != null && contentType.startsWith("video/")) {
                try {
                    byte[] thumbnailData = videoThumbnailService.generateThumbnail(tempFile);
                    if (thumbnailData != null) {
                        thumbnailKey = storageKey + "_thumb.jpg";
                        PutObjectRequest thumbnailRequest = PutObjectRequest.builder()
                                .bucket(bucketName)
                                .key(thumbnailKey)
                                .contentType("image/jpeg")
                                .build();
                        s3Client.putObject(thumbnailRequest, RequestBody.fromBytes(thumbnailData));
                        log.info("[MediaExtraction] Generated video thumbnail: {}", thumbnailKey);
                    }
                } catch (Exception e) {
                    log.warn("[MediaExtraction] Failed to generate video thumbnail: {}", e.getMessage());
                }
            }

            // Extract metadata for all file types
            try {
                var metadata = mediaMetadataExtractor.extractMetadata(tempFile, contentType, originalFilename);
                pageCount = metadata.pageCount();
                durationSeconds = metadata.durationSeconds();
                imageWidth = metadata.imageWidth();
                imageHeight = metadata.imageHeight();
                textPreview = metadata.textPreview();

                // Upload PDF thumbnail if generated and no existing thumbnail
                if (metadata.thumbnailData() != null && thumbnailKey == null) {
                    thumbnailKey = storageKey + "_thumb.jpg";
                    PutObjectRequest thumbnailRequest = PutObjectRequest.builder()
                            .bucket(bucketName)
                            .key(thumbnailKey)
                            .contentType("image/jpeg")
                            .build();
                    s3Client.putObject(thumbnailRequest, RequestBody.fromBytes(metadata.thumbnailData()));
                    log.info("[MediaExtraction] Generated PDF thumbnail: {}", thumbnailKey);
                }
            } catch (Exception e) {
                log.warn("[MediaExtraction] Failed to extract metadata: {}", e.getMessage());
            }

            // Save metadata to DB via JPQL update (bypasses @Version).
            // Uses TransactionTemplate for programmatic transaction management because
            // @Transactional on internal (self-invoked) methods is NOT intercepted by Spring AOP.
            // Capture effectively-final copies for the lambda.
            final String finalThumbnailKey = thumbnailKey;
            final Integer finalPageCount = pageCount;
            final Double finalDurationSeconds = durationSeconds;
            final Integer finalImageWidth = imageWidth;
            final Integer finalImageHeight = imageHeight;
            final String finalTextPreview = textPreview;

            transactionTemplate.executeWithoutResult(status -> {
                mediaRepository.updateExtractionMetadata(
                        mediaId, finalThumbnailKey, finalPageCount, finalDurationSeconds,
                        finalImageWidth, finalImageHeight, finalTextPreview, ExtractionStatus.COMPLETED
                );
            });

            log.info("[MediaExtraction] Completed extraction for media {}", mediaId);

            // Broadcast update if media is already linked to a message.
            // Runs in a separate read-only transaction to ensure it sees the committed metadata.
            broadcastIfMessageLinked(mediaId);

        } catch (Exception e) {
            log.error("[MediaExtraction] Failed extraction for media {}: {}", mediaId, e.getMessage(), e);
            markFailed(mediaId);
        } finally {
            if (tempFile != null && tempFile.exists()) {
                if (!tempFile.delete()) {
                    log.warn("[MediaExtraction] Failed to delete temp file: {}", tempFile.getAbsolutePath());
                }
            }
        }
    }

    private void markFailed(Long mediaId) {
        try {
            transactionTemplate.executeWithoutResult(status -> mediaRepository.updateExtractionMetadata(
                    mediaId, null, null, null, null, null, null, ExtractionStatus.FAILED));
        } catch (Exception saveError) {
            log.error("[MediaExtraction] Failed to save FAILED status for media {}: {}", mediaId, saveError.getMessage());
        }
    }

    /**
     * If the media is already linked to a message, build a full MessageDTO and broadcast
     * MESSAGE_UPDATED over STOMP (/topic/room.{id}) so clients get the extracted metadata.
     *
     * Uses TransactionTemplate to ensure a proper read transaction that sees committed data.
     */
    private void broadcastIfMessageLinked(Long mediaId) {
        // Run the DB read in a transaction to get a consistent snapshot
        MessageDTO messageDTO = transactionTemplate.execute(status -> {
            Media media = mediaRepository.findById(mediaId).orElse(null);
            if (media == null || media.getMessage() == null) {
                log.debug("[MediaExtraction] Media {} not yet linked to a message, skipping broadcast", mediaId);
                return null;
            }
            return MessageDTO.fromEntity(media.getMessage());
        });

        if (messageDTO == null) {
            return;
        }

        try {
            Long roomId = messageDTO.getRoomId();
            WebSocketMessage wsMessage = WebSocketMessage.builder()
                    .type(WebSocketMessage.MessageType.MESSAGE_UPDATED)
                    .timestamp(Instant.now())
                    .data(messageDTO)
                    .build();
            messagingTemplate.convertAndSend("/topic/room." + roomId, wsMessage);
            log.info("[MediaExtraction] Broadcast MESSAGE_UPDATED for media {} in room {}", mediaId, roomId);
        } catch (Exception e) {
            log.warn("[MediaExtraction] Failed to broadcast update for media {}: {}", mediaId, e.getMessage());
        }
    }
}
