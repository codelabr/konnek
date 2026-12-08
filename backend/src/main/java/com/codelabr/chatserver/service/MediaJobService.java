package com.codelabr.chatserver.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.File;

/**
 * Dispatches media metadata extraction (thumbnails, dimensions, page counts) once the Media row is committed.
 *
 * <ul>
 *   <li>{@code local} mode: runs in this JVM on the bounded extraction executor, using the upload's temp file
 *       when there is one, otherwise downloading the object from storage.</li>
 *   <li>{@code queue} mode: publishes the media id to RabbitMQ; a worker node downloads the object from storage
 *       and runs the extraction, so CPU-heavy FFmpeg/PDF work never runs on API nodes.</li>
 * </ul>
 * Dispatching after commit matters: before, the async job could start before the row existed for other
 * transactions and silently update nothing.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MediaJobService {

    public static final String EXTRACTION_QUEUE = "konnek.media.extract";

    private final MediaExtractionService mediaExtractionService;
    private final RabbitTemplate rabbitTemplate;

    @Value("${app.media.extraction-mode:local}")
    private String extractionMode;

    public boolean isQueued() {
        return "queue".equalsIgnoreCase(extractionMode);
    }

    /**
     * Schedules extraction for a just-saved media row. Takes ownership of {@code tempFile} (may be null): it is
     * handed to the local job or deleted.
     */
    public void submitAfterCommit(Long mediaId, String contentType, String filename, String storageKey, File tempFile) {
        Runnable dispatch = () -> dispatch(mediaId, contentType, filename, storageKey, tempFile);
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            dispatch.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                dispatch.run();
            }

            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    deleteQuietly(tempFile);
                }
            }
        });
    }

    private void dispatch(Long mediaId, String contentType, String filename, String storageKey, File tempFile) {
        if (isQueued()) {
            deleteQuietly(tempFile);
            try {
                rabbitTemplate.convertAndSend(EXTRACTION_QUEUE, mediaId.toString());
            } catch (RuntimeException e) {
                // The file is stored and usable; only thumbnails/metadata are missing
                log.warn("[MediaJobs] Could not queue extraction for media {}: {}", mediaId, e.getMessage());
            }
            return;
        }
        try {
            if (tempFile != null && tempFile.exists()) {
                mediaExtractionService.extractAndUpdateAsync(mediaId, tempFile, contentType, filename, storageKey);
            } else {
                mediaExtractionService.extractFromStorageAsync(mediaId);
            }
        } catch (TaskRejectedException e) {
            // Extraction queue is full: skip metadata rather than running FFmpeg on a request thread
            log.warn("[MediaJobs] Extraction executor full, skipping metadata for media {}", mediaId);
            deleteQuietly(tempFile);
        }
    }

    private static void deleteQuietly(File file) {
        if (file != null && file.exists() && !file.delete()) {
            log.warn("[MediaJobs] Failed to delete temp file {}", file.getAbsolutePath());
        }
    }
}
