package com.codelabr.chatserver.service;

import com.codelabr.chatserver.util.SupportedLanguages;
import java.util.Set;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.PageRequest;
import com.codelabr.chatserver.util.QueryUtils;
import com.codelabr.chatserver.dto.PageResponseDTO;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.exception.ChatException;
import com.codelabr.chatserver.exception.BusinessRuleException;
import com.codelabr.chatserver.exception.ResourceNotFoundException;
import com.codelabr.chatserver.domain.ExtractionStatus;
import com.codelabr.chatserver.domain.Media;
import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.GroupedMediaResponse;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.ServerConfigurationRepository;
import com.codelabr.chatserver.domain.ServerConfiguration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.util.unit.DataSize;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.web.multipart.MultipartFile;
import jakarta.annotation.PostConstruct;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.io.InputStream;
import java.util.Optional;
import java.time.Duration;
import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class MediaService {

    private final MediaRepository mediaRepository;
    private final MessageRepository messageRepository;
    private final RoomRepository roomRepository;
    private final RoomMembershipService roomMembershipService;
    private final UserService userService;
    private final S3Client s3Client;
    private final com.codelabr.chatserver.config.StorageProperties storageProperties;
    private final MediaJobService mediaJobService;
    private final MediaPresignService mediaPresignService;
    private final RedisTemplate<String, String> redisTemplate;
    private final DateFormatterService dateFormatterService;
    private final ServerConfigurationRepository serverConfigurationRepository;
    private String bucketName = "chat-media";

    private static final long BYTES_PER_MB = 1024L * 1024L;

    /** Servlet multipart limit; also applied to presigned uploads so both paths share one effective limit. */
    @Value("${spring.servlet.multipart.max-file-size:100MB}")
    private DataSize multipartMaxFileSize = DataSize.ofMegabytes(100);

    /** Admin media views are audited at most once per admin, file and purpose within this window. */
    private static final Duration MEDIA_VIEW_AUDIT_WINDOW = Duration.ofMinutes(1);
    private static final String MEDIA_VIEW_AUDIT_PREFIX = "audit:media-viewed:";

    @PostConstruct
    public void init() {
        try {
            s3Client.headBucket(HeadBucketRequest.builder().bucket(bucketName).build());
            log.info("Bucket '{}' exists", bucketName);
        } catch (NoSuchBucketException e) {
            log.info("Creating bucket '{}'", bucketName);
            s3Client.createBucket(CreateBucketRequest.builder().bucket(bucketName).build());
            log.info("Bucket '{}' created successfully", bucketName);
        } catch (Exception e) {
            log.warn("Could not verify bucket '{}': {}", bucketName, e.getMessage());
        }
    }

    @Transactional
    public Map<String, Object> uploadMedia(String keycloakId, MultipartFile file, Long roomId, Long messageId) {
        try {
            User user = userService.findByKeycloakId(keycloakId);
            checkUploadAllowed(user, roomId, file.getSize());

            // The original name is kept in the DB; the object key only gets a sanitized, bounded version
            String storageKey = java.util.UUID.randomUUID() + "-" + sanitizeForStorageKey(file.getOriginalFilename());

            // Get the room for access control
            Room room = roomRepository.findById(roomId)
                    .orElseThrow(() -> new ResourceNotFoundException("Room", roomId));

            // Write multipart content to a temp file ONCE — used for both the S3 upload and metadata
            // extraction. fromFile() lets the SDK use file-channel I/O and avoids writing the bytes twice.
            java.io.File tempFile = null;
            boolean asyncDispatched = false;

            try {
                String configuredTempDir = storageProperties.getTempDir();
                if (configuredTempDir != null && !configuredTempDir.isBlank()) {
                    java.io.File tempDir = new java.io.File(configuredTempDir);
                    if (!tempDir.exists()) {
                        tempDir.mkdirs();
                    }
                    tempFile = java.io.File.createTempFile("media_", ".tmp", tempDir);
                } else {
                    tempFile = java.io.File.createTempFile("media_", ".tmp");
                }
                file.transferTo(tempFile);
            } catch (Exception e) {
                log.warn("Failed to create temp file for upload: {}", e.getMessage());
                // Clean up the empty temp file if createTempFile succeeded but transferTo failed
                if (tempFile != null && tempFile.exists()) {
                    tempFile.delete();
                }
                tempFile = null;
            }

            // Upload to S3 — use file-based upload when temp file is available (optimized I/O),
            // fall back to stream-based upload otherwise
            PutObjectRequest putRequest = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(storageKey)
                    .contentType(file.getContentType())
                    .build();

            try {
                if (tempFile != null && tempFile.exists()) {
                    s3Client.putObject(putRequest, RequestBody.fromFile(tempFile));
                } else {
                    s3Client.putObject(putRequest, RequestBody.fromInputStream(file.getInputStream(), file.getSize()));
                }
            } catch (RuntimeException e) {
                // Don't leave the uploaded copy behind on disk when storage rejects it
                if (tempFile != null && tempFile.exists() && !tempFile.delete()) {
                    log.warn("Failed to delete temp file {} after S3 error", tempFile.getAbsolutePath());
                }
                throw e;
            }

            // Only video and image files need async extraction (thumbnail generation, dimension reading)
            // Other file types (PDF, doc, audio, etc.) skip extraction to save server resources
            String contentType = file.getContentType();
            boolean needsExtraction = tempFile != null && contentType != null
                    && (contentType.startsWith("video/") || contentType.startsWith("image/"));

            Media media = Media.builder()
                    .uploader(user)
                    .room(room)
                    .filename(file.getOriginalFilename())
                    .mimeType(contentType)
                    .size(file.getSize())
                    .storageKey(storageKey)
                    .isEncrypted(false)
                    .extractionStatus(needsExtraction ? ExtractionStatus.PENDING : ExtractionStatus.COMPLETED)
                    .build();

            if (messageId != null) {
                Message message = messageRepository.findById(messageId)
                        .orElseThrow(() -> new ResourceNotFoundException("Message", messageId));
                // Media can only be attached to a message of the room it was uploaded to
                if (!message.getRoom().getId().equals(roomId)) {
                    throw new BadRequestException("MESSAGE_ROOM_MISMATCH", "Message does not belong to this room");
                }
                media.setMessage(message);
            }

            Media saved = mediaRepository.save(media);

            log.info("Uploaded media: {} for user: {} (extractionStatus={})",
                    saved.getFilename(), user.getUsername(), saved.getExtractionStatus());

            // Metadata extraction only for video/image, after commit (local executor or worker queue).
            // The temp file is handed over to the job.
            if (needsExtraction) {
                mediaJobService.submitAfterCommit(saved.getId(), contentType, file.getOriginalFilename(),
                        storageKey, tempFile);
                asyncDispatched = true;
            }

            // Clean up temp file if async was not dispatched
            if (!asyncDispatched && tempFile != null && tempFile.exists()) {
                tempFile.delete();
            }

            return Map.of(
                    "mediaId", saved.getId(),
                    "filename", saved.getFilename(),
                    "size", saved.getSize(),
                    "url", saved.getStorageUrl()
            );
        } catch (ChatException e) {
            // Business errors (quota, size, membership) keep their status and message
            throw e;
        } catch (Exception e) {
            log.error("Error uploading media", e);
            throw new RuntimeException("Failed to upload media", e);
        }
    }

    @Transactional
    public MediaData getMedia(String keycloakId, Long mediaId) {
        return openMedia(authorizeMedia(keycloakId, mediaId));
    }

    /**
     * Presigned download URL (storage serves the bytes) after the same access checks as {@link #getMedia};
     * empty when presigning is disabled and the caller must stream instead.
     */
    @Transactional
    public Optional<URI> presignedDownload(String keycloakId, Long mediaId) {
        if (!mediaPresignService.isEnabled()) {
            return Optional.empty();
        }
        Media media = authorizeMedia(keycloakId, mediaId);
        return mediaPresignService.presignDownload(media.getStorageKey(), media.getFilename(), media.getMimeType());
    }

    /** Presigned thumbnail URL after the same checks as {@link #getThumbnail}; empty when presigning is off. */
    @Transactional(readOnly = true)
    public Optional<URI> presignedThumbnail(String keycloakId, Long mediaId) {
        if (!mediaPresignService.isEnabled()) {
            return Optional.empty();
        }
        Media media = authorizeThumbnail(keycloakId, mediaId);
        return mediaPresignService.presignInline(media.getThumbnailKey(), "image/jpeg");
    }

    public Duration presignTtl() {
        return mediaPresignService.ttl();
    }

    // ===== Admin media library: no room membership check (the controller restricts these to ADMIN) =====

    /** File bytes for the admin media library; 404 when the media or its object does not exist. */
    @Transactional(readOnly = true)
    public MediaData getMediaForAdmin(Long mediaId) {
        return openMedia(findMedia(mediaId));
    }

    /**
     * Presigned URL for the admin media library; {@code inline} serves the file for an in-page preview,
     * otherwise as an attachment. Empty when presigning is disabled.
     */
    @Transactional(readOnly = true)
    public Optional<URI> presignedDownloadForAdmin(Long mediaId, boolean inline) {
        if (!mediaPresignService.isEnabled()) {
            return Optional.empty();
        }
        Media media = findMedia(mediaId);
        return inline
                ? mediaPresignService.presignInline(media.getStorageKey(), media.getMimeType())
                : mediaPresignService.presignDownload(media.getStorageKey(), media.getFilename(), media.getMimeType());
    }

    /**
     * Grid tile for the admin media library: the generated thumbnail, or the image itself for images (images
     * get no generated thumbnail). 404 for other files without a thumbnail.
     */
    @Transactional(readOnly = true)
    public MediaData getThumbnailForAdmin(Long mediaId) {
        Media media = findMedia(mediaId);
        if (media.getThumbnailKey() != null) {
            return new MediaData(media.getFilename(), "image/jpeg", openThumbnail(media, mediaId));
        }
        if (isImage(media)) {
            return openMedia(media);
        }
        throw new ResourceNotFoundException("Thumbnail not available");
    }

    @Transactional(readOnly = true)
    public Optional<URI> presignedThumbnailForAdmin(Long mediaId) {
        if (!mediaPresignService.isEnabled()) {
            return Optional.empty();
        }
        Media media = findMedia(mediaId);
        if (media.getThumbnailKey() != null) {
            return mediaPresignService.presignInline(media.getThumbnailKey(), "image/jpeg");
        }
        if (isImage(media)) {
            return mediaPresignService.presignInline(media.getStorageKey(), media.getMimeType());
        }
        throw new ResourceNotFoundException("Thumbnail not available");
    }

    private static boolean isImage(Media media) {
        return media.getMimeType() != null && media.getMimeType().startsWith("image/");
    }

    /**
     * Whether an admin's view of a file should be written to the audit trail now. A preview element (image,
     * video) can request the same file several times while it is open (range requests, re-renders), so one
     * entry per admin, file and purpose is recorded within {@link #MEDIA_VIEW_AUDIT_WINDOW}. Records when
     * Redis is unavailable (a duplicate entry is better than a missing one).
     */
    public boolean shouldAuditMediaView(String keycloakId, Long mediaId, String purpose) {
        try {
            Boolean first = redisTemplate.opsForValue().setIfAbsent(
                    MEDIA_VIEW_AUDIT_PREFIX + keycloakId + ":" + mediaId + ":" + purpose, "1",
                    MEDIA_VIEW_AUDIT_WINDOW);
            return !Boolean.FALSE.equals(first);
        } catch (RuntimeException e) {
            log.warn("[Media] Audit de-duplication unavailable, recording view: {}", e.getMessage());
            return true;
        }
    }

    private Media findMedia(Long mediaId) {
        return mediaRepository.findById(mediaId)
                .orElseThrow(() -> new ResourceNotFoundException("Media", mediaId));
    }

    private MediaData openMedia(Media media) {
        try {
            GetObjectRequest getRequest = GetObjectRequest.builder()
                    .bucket(bucketName)
                    .key(media.getStorageKey())
                    .build();

            InputStream stream = s3Client.getObject(getRequest);
            return new MediaData(media.getFilename(), media.getMimeType(), stream);
        } catch (NoSuchKeyException e) {
            throw new ResourceNotFoundException("Media file", media.getId());
        } catch (Exception e) {
            log.error("Error downloading media", e);
            throw new RuntimeException("Failed to download media", e);
        }
    }

    private InputStream openThumbnail(Media media, Long mediaId) {
        try {
            GetObjectRequest getRequest = GetObjectRequest.builder()
                    .bucket(bucketName)
                    .key(media.getThumbnailKey())
                    .build();

            return s3Client.getObject(getRequest);
        } catch (NoSuchKeyException e) {
            throw new ResourceNotFoundException("Thumbnail", mediaId);
        } catch (Exception e) {
            log.error("Error downloading thumbnail", e);
            throw new RuntimeException("Failed to download thumbnail", e);
        }
    }

    /** Access rule for media bytes: room membership, or the uploader for media not linked to any room. */
    private Media authorizeMedia(String keycloakId, Long mediaId) {
        User user = userService.findByKeycloakId(keycloakId);
        Media media = mediaRepository.findById(mediaId)
                .orElseThrow(() -> new ResourceNotFoundException("Media", mediaId));

        // Verify user has access
        // Check room membership via message link or direct room reference
        if (media.getMessage() != null) {
            // Media linked to message - check room from message
            if (!roomMembershipService.isMember(media.getMessage().getRoom().getId(), user.getId())) {
                throw new AccessDeniedException("Access denied");
            }
        } else if (media.getRoom() != null) {
            // Media has direct room reference (e.g., gallery images) - check room membership
            if (!roomMembershipService.isMember(media.getRoom().getId(), user.getId())) {
                throw new AccessDeniedException("Access denied");
            }
        } else {
            // Media linked to neither a message nor a room: find the room through the message content that
            // references this mediaId, then store that room on the media
            Long roomId = messageRepository.findRoomIdByMediaIdInContent(String.valueOf(mediaId));
            if (roomId != null) {
                if (!roomMembershipService.isMember(roomId, user.getId())) {
                    throw new AccessDeniedException("Access denied");
                }
                // Update media with room for future lookups
                roomRepository.findById(roomId).ifPresent(room -> {
                    media.setRoom(room);
                    mediaRepository.save(media);
                });
            } else {
                // Media not linked to any room - only uploader can access
                if (!media.getUploader().getId().equals(user.getId())) {
                    throw new AccessDeniedException("Access denied");
                }
            }
        }
        return media;
    }

    @Transactional
    public InputStream getThumbnail(String keycloakId, Long mediaId) {
        return openThumbnail(authorizeThumbnail(keycloakId, mediaId), mediaId);
    }

    /** Access rule for thumbnails: the media has one and the caller is a member of its room. */
    private Media authorizeThumbnail(String keycloakId, Long mediaId) {
        User user = userService.findByKeycloakId(keycloakId);
        Media media = mediaRepository.findById(mediaId)
                .orElseThrow(() -> new ResourceNotFoundException("Media", mediaId));

        if (media.getThumbnailKey() == null) {
            throw new ResourceNotFoundException("Thumbnail not available");
        }

        // Check room access - media can have direct room reference or via message
        Long roomId = null;
        if (media.getRoom() != null) {
            roomId = media.getRoom().getId();
        } else if (media.getMessage() != null && media.getMessage().getRoom() != null) {
            roomId = media.getMessage().getRoom().getId();
        }

        if (roomId == null || !roomMembershipService.isMember(roomId, user.getId())) {
            throw new AccessDeniedException("Access denied");
        }
        return media;
    }

    /** Membership, per-file size limit and storage quotas; shared by multipart and presigned uploads. */
    private void checkUploadAllowed(User user, Long roomId, long size) {
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new AccessDeniedException("User not in room");
        }
        requireWithinUploadLimit(size);
        // Storage quotas (global and per user) are enforced before anything is written
        if (mediaRepository.totalStorageUsed() + size > storageProperties.getMaxStorageBytes()) {
            throw new BusinessRuleException("STORAGE_FULL", "Server storage is full. Please contact an administrator.");
        }
        if (mediaRepository.storageUsedByUploader(user.getId()) + size > storageProperties.getMaxUserStorageBytes()) {
            throw new BusinessRuleException("USER_STORAGE_QUOTA_EXCEEDED",
                    "You have reached your storage limit. Delete some files and try again.");
        }
    }

    /**
     * Rejects a file larger than {@link #maxUploadBytes()} with 413 FILE_TOO_LARGE. Applies to every upload: chat
     * media, user avatars and cover photos, room avatars (also those sent with group/channel creation).
     */
    public void requireWithinUploadLimit(long size) {
        long maxUploadBytes = maxUploadBytes();
        if (size > maxUploadBytes) {
            // Same status and code as the servlet's own multipart limit (GlobalExceptionHandler)
            throw new ChatException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE",
                    "File size exceeds maximum limit of " + formatMegabytes(maxUploadBytes) + " MB");
        }
    }

    /** Servlet multipart limit in bytes, or {@code Long.MAX_VALUE} when it is unlimited. */
    public long multipartLimitBytes() {
        long multipartLimit = multipartMaxFileSize == null ? -1 : multipartMaxFileSize.toBytes();
        return multipartLimit > 0 ? multipartLimit : Long.MAX_VALUE;
    }

    /**
     * Effective per-file upload limit: the stricter of the admin setting {@code maxFileUploadSizeMB} and the
     * servlet multipart limit. The setting is read from the database on every check (one row by primary key)
     * rather than from a per-node cache, so a change made on one node applies to uploads on every node.
     */
    public long maxUploadBytes() {
        long limit = multipartLimitBytes();
        Long configuredMb = serverConfigurationRepository.findFirstByOrderByIdAsc()
                .map(ServerConfiguration::getMaxFileUploadSizeMB)
                .orElse(null);
        if (configuredMb != null && configuredMb > 0 && configuredMb <= Long.MAX_VALUE / BYTES_PER_MB) {
            limit = Math.min(limit, configuredMb * BYTES_PER_MB);
        }
        return limit;
    }

    private static String formatMegabytes(long bytes) {
        return bytes % BYTES_PER_MB == 0
                ? String.valueOf(bytes / BYTES_PER_MB)
                : String.format(java.util.Locale.ROOT, "%.1f", bytes / (double) BYTES_PER_MB);
    }

    // ===== Presigned uploads: the browser PUTs the bytes straight to storage =====

    private static final String PENDING_UPLOAD_PREFIX = "upload:pending:";
    private static final Duration PENDING_UPLOAD_TTL = Duration.ofMinutes(15);

    /**
     * Step 1: checks membership, size and quota for the declared size, reserves a storage key for this user and
     * room, and returns a presigned PUT URL. Empty when presigning is disabled (the client uses /upload).
     */
    @Transactional(readOnly = true)
    public Optional<Map<String, Object>> createPresignedUpload(String keycloakId, Long roomId, String filename,
                                                               long size, String contentType) {
        if (!mediaPresignService.isEnabled()) {
            return Optional.empty();
        }
        User user = userService.findByKeycloakId(keycloakId);
        checkUploadAllowed(user, roomId, size);
        String type = contentType == null || contentType.isBlank() ? "application/octet-stream" : contentType;
        String storageKey = java.util.UUID.randomUUID() + "-" + sanitizeForStorageKey(filename);

        String pendingKey = PENDING_UPLOAD_PREFIX + storageKey;
        redisTemplate.opsForHash().putAll(pendingKey, Map.of(
                "userId", user.getId().toString(),
                "roomId", roomId.toString(),
                "filename", filename == null ? "file" : filename,
                "contentType", type));
        redisTemplate.expire(pendingKey, PENDING_UPLOAD_TTL);

        String uploadUrl = mediaPresignService.presignUpload(storageKey, type).orElseThrow();
        return Optional.of(Map.of(
                "uploadUrl", uploadUrl,
                "storageKey", storageKey,
                "method", "PUT",
                "headers", Map.of("Content-Type", type)));
    }

    /**
     * Step 2: after the browser uploaded the bytes. Only the user the key was issued to can complete it; the real
     * object size is re-checked against the limits (the presigned PUT cannot enforce a size) and an oversized or
     * over-quota object is deleted. Returns the same shape as {@link #uploadMedia}.
     */
    @Transactional
    public Map<String, Object> completePresignedUpload(String keycloakId, String storageKey, Long messageId) {
        User user = userService.findByKeycloakId(keycloakId);
        String pendingKey = PENDING_UPLOAD_PREFIX + storageKey;
        Map<Object, Object> pending = redisTemplate.opsForHash().entries(pendingKey);
        if (pending.isEmpty() || !user.getId().toString().equals(pending.get("userId"))) {
            throw new ResourceNotFoundException("Upload not found or expired");
        }
        Long roomId = Long.valueOf((String) pending.get("roomId"));
        String filename = (String) pending.get("filename");
        String contentType = (String) pending.get("contentType");

        long size;
        try {
            size = s3Client.headObject(HeadObjectRequest.builder().bucket(bucketName).key(storageKey).build())
                    .contentLength();
        } catch (NoSuchKeyException e) {
            throw new BadRequestException("UPLOAD_MISSING", "The file was not uploaded");
        }
        try {
            checkUploadAllowed(user, roomId, size);
        } catch (ChatException e) {
            s3Client.deleteObject(DeleteObjectRequest.builder().bucket(bucketName).key(storageKey).build());
            redisTemplate.delete(pendingKey);
            throw e;
        }

        Room room = roomRepository.findById(roomId).orElseThrow(() -> new ResourceNotFoundException("Room", roomId));
        boolean needsExtraction = contentType.startsWith("video/") || contentType.startsWith("image/");
        Media media = Media.builder()
                .uploader(user)
                .room(room)
                .filename(filename)
                .mimeType(contentType)
                .size(size)
                .storageKey(storageKey)
                .isEncrypted(false)
                .extractionStatus(needsExtraction ? ExtractionStatus.PENDING : ExtractionStatus.COMPLETED)
                .build();
        if (messageId != null) {
            Message message = messageRepository.findById(messageId)
                    .orElseThrow(() -> new ResourceNotFoundException("Message", messageId));
            if (!message.getRoom().getId().equals(roomId)) {
                throw new BadRequestException("MESSAGE_ROOM_MISMATCH", "Message does not belong to this room");
            }
            media.setMessage(message);
        }
        Media saved = mediaRepository.save(media);
        redisTemplate.delete(pendingKey);
        if (needsExtraction) {
            mediaJobService.submitAfterCommit(saved.getId(), contentType, filename, storageKey, null);
        }
        log.info("Uploaded media (presigned): {} for user: {}", saved.getFilename(), user.getUsername());
        return Map.of(
                "mediaId", saved.getId(),
                "filename", saved.getFilename(),
                "size", saved.getSize(),
                "url", saved.getStorageUrl());
    }

    public InputStream getFileByKey(String storageKey) {
        try {
            GetObjectRequest getRequest = GetObjectRequest.builder()
                    .bucket(bucketName)
                    .key(storageKey)
                    .build();

            return s3Client.getObject(getRequest);
        } catch (NoSuchKeyException e) {
            throw new ResourceNotFoundException("File not found");
        } catch (Exception e) {
            log.error("Error downloading file by key: {}", storageKey, e);
            throw new RuntimeException("Failed to download file", e);
        }
    }

    @Transactional(readOnly = true)
    public PageResponseDTO<Map<String, Object>> searchMediaForAdmin(String search, Set<String> types,
                                                                   int page, int size) {
        String pattern = search == null || search.isBlank()
                ? null
                : "%" + QueryUtils.escapeLike(search.trim().toLowerCase()) + "%";
        Set<String> wanted = types == null ? Set.of() : types;
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100),
                Sort.by("createdAt").descending());
        var result = mediaRepository.searchForAdmin(pattern, !wanted.isEmpty(),
                wanted.contains("image"), wanted.contains("video"), wanted.contains("audio"),
                wanted.contains("document"), pageRequest);
        return PageResponseDTO.of(result, media -> {
            Map<String, Object> mediaMap = new HashMap<>();
            mediaMap.put("id", media.getId());
            mediaMap.put("filename", media.getFilename());
            mediaMap.put("mimeType", media.getMimeType());
            mediaMap.put("size", media.getSize());
            mediaMap.put("storageUrl", media.getStorageUrl());
            mediaMap.put("hasThumbnail", media.getThumbnailKey() != null);
            mediaMap.put("uploadedAt", media.getCreatedAt());

            Map<String, Object> uploaderMap = new HashMap<>();
            uploaderMap.put("id", media.getUploader().getId());
            uploaderMap.put("displayName", media.getUploader().getDisplayName());
            uploaderMap.put("username", media.getUploader().getUsername());
            mediaMap.put("uploader", uploaderMap);

            if (media.getMessage() != null && media.getMessage().getRoom() != null) {
                Map<String, Object> roomMap = new HashMap<>();
                roomMap.put("id", media.getMessage().getRoom().getId());
                roomMap.put("name", media.getMessage().getRoom().getName());
                mediaMap.put("room", roomMap);
                mediaMap.put("messageId", media.getMessage().getId());
            }

            return mediaMap;
        });
    }

    @Transactional
    public Map<String, Object> getMediaStats() {
        // Aggregates in the database: loading the media table into memory does not survive real data volumes
        long totalFiles = mediaRepository.count();
        long totalStorage = mediaRepository.sumSize();

        // "This month" is the current calendar month in UTC
        Instant startOfMonth = YearMonth.now(ZoneOffset.UTC).atDay(1).atStartOfDay(ZoneOffset.UTC).toInstant();
        long filesThisMonth = mediaRepository.countByCreatedAtGreaterThanEqual(startOfMonth);

        Map<String, Object> stats = new HashMap<>();
        stats.put("totalFiles", totalFiles);
        stats.put("totalStorage", totalStorage);
        stats.put("storageLimit", storageProperties.getMaxStorageBytes());
        stats.put("filesThisMonth", filesThisMonth);

        return stats;
    }

    @Transactional
    public void deleteMedia(String keycloakId, Long mediaId) {
        User user = userService.findByKeycloakId(keycloakId);
        Media media = mediaRepository.findById(mediaId)
                .orElseThrow(() -> new ResourceNotFoundException("Media", mediaId));

        try {
            // Delete from S3
            DeleteObjectRequest deleteRequest = DeleteObjectRequest.builder()
                    .bucket(bucketName)
                    .key(media.getStorageKey())
                    .build();
            s3Client.deleteObject(deleteRequest);

            // Delete thumbnail if exists
            if (media.getThumbnailKey() != null) {
                DeleteObjectRequest deleteThumbnailRequest = DeleteObjectRequest.builder()
                        .bucket(bucketName)
                        .key(media.getThumbnailKey())
                        .build();
                s3Client.deleteObject(deleteThumbnailRequest);
            }

            // Delete from database
            mediaRepository.delete(media);

            log.info("Deleted media: {} by user: {}", media.getFilename(), user.getUsername());
        } catch (Exception e) {
            log.error("Error deleting media", e);
            throw new RuntimeException("Failed to delete media", e);
        }
    }

    @Transactional
    public void bulkDeleteMedia(String keycloakId, List<Long> mediaIds) {
        User user = userService.findByKeycloakId(keycloakId);

        for (Long mediaId : mediaIds) {
            try {
                deleteMedia(keycloakId, mediaId);
            } catch (Exception e) {
                log.error("Error deleting media {}: {}", mediaId, e.getMessage());
            }
        }

        log.info("Bulk deleted {} media files by user: {}", mediaIds.size(), user.getUsername());
    }

    @Transactional
    public String uploadUserAvatar(String keycloakId, MultipartFile file) {
        try {
            User user = userService.findByKeycloakId(keycloakId);

            // Validate file is an image
            String contentType = file.getContentType();
            if (contentType == null || !contentType.startsWith("image/")) {
                throw new BadRequestException("INVALID_FILE_TYPE", "Only image files are allowed for avatars");
            }
            requireWithinUploadLimit(file.getSize());

            // Get file extension
            String originalFilename = file.getOriginalFilename();
            String extension = "";
            if (originalFilename != null && originalFilename.contains(".")) {
                extension = originalFilename.substring(originalFilename.lastIndexOf("."));
            }

            // Delete old avatar if exists
            if (user.getAvatarUrl() != null && user.getAvatarUrl().contains("user-avatars/")) {
                String oldKey = user.getAvatarUrl().substring(user.getAvatarUrl().lastIndexOf("user-avatars/"));
                try {
                    s3Client.deleteObject(DeleteObjectRequest.builder()
                            .bucket(bucketName)
                            .key(oldKey)
                            .build());
                    log.info("Deleted old avatar: {}", oldKey);
                } catch (Exception e) {
                    log.warn("Failed to delete old avatar: {}", oldKey, e);
                }
            }

            String storageKey = "user-avatars/" + user.getId() + "-" + java.util.UUID.randomUUID() + extension;

            // Upload to S3
            PutObjectRequest putRequest = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(storageKey)
                    .contentType(contentType)
                    .build();

            s3Client.putObject(putRequest, RequestBody.fromInputStream(file.getInputStream(), file.getSize()));

            String avatarUrl = "/api/media/" + storageKey;
            log.info("Uploaded user avatar: {} for user: {}", storageKey, user.getUsername());

            return avatarUrl;
        } catch (ChatException e) {
            throw e;
        } catch (Exception e) {
            log.error("Error uploading user avatar", e);
            throw new RuntimeException("Failed to upload avatar", e);
        }
    }

    @Transactional
    public String uploadCoverPhoto(String keycloakId, MultipartFile file) {
        try {
            User user = userService.findByKeycloakId(keycloakId);

            // Validate file is an image
            String contentType = file.getContentType();
            if (contentType == null || !contentType.startsWith("image/")) {
                throw new BadRequestException("INVALID_FILE_TYPE", "Only image files are allowed for cover photos");
            }
            requireWithinUploadLimit(file.getSize());

            // Get file extension
            String originalFilename = file.getOriginalFilename();
            String extension = "";
            if (originalFilename != null && originalFilename.contains(".")) {
                extension = originalFilename.substring(originalFilename.lastIndexOf("."));
            }

            // Delete old cover photo if exists
            if (user.getCoverPhotoUrl() != null && user.getCoverPhotoUrl().contains("user-covers/")) {
                String oldKey = user.getCoverPhotoUrl().substring(user.getCoverPhotoUrl().lastIndexOf("user-covers/"));
                try {
                    s3Client.deleteObject(DeleteObjectRequest.builder()
                            .bucket(bucketName)
                            .key(oldKey)
                            .build());
                    log.info("Deleted old cover photo: {}", oldKey);
                } catch (Exception e) {
                    log.warn("Failed to delete old cover photo: {}", oldKey, e);
                }
            }

            String storageKey = "user-covers/" + user.getId() + "-" + java.util.UUID.randomUUID() + extension;

            // Upload to S3
            PutObjectRequest putRequest = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(storageKey)
                    .contentType(contentType)
                    .build();

            s3Client.putObject(putRequest, RequestBody.fromInputStream(file.getInputStream(), file.getSize()));

            String coverUrl = "/api/media/" + storageKey;
            log.info("Uploaded user cover photo: {} for user: {}", storageKey, user.getUsername());

            return coverUrl;
        } catch (ChatException e) {
            throw e;
        } catch (Exception e) {
            log.error("Error uploading user cover photo", e);
            throw new RuntimeException("Failed to upload cover photo", e);
        }
    }

    @Transactional
    public record MediaData(String filename, String mimeType, InputStream inputStream) {}

    /**
     * Get photos from a room with pagination, grouped by date
     */
    @Transactional
    public GroupedMediaResponse getRoomPhotos(String keycloakId, Long roomId, int page, int size) {
        User user = userService.findByKeycloakId(keycloakId);

        log.info("getRoomPhotos: keycloakId={}, userId={}, roomId={}", keycloakId, user.getId(), roomId);

        // Verify user is in room
        boolean isInRoom = roomMembershipService.isMember(roomId, user.getId());
        log.info("getRoomPhotos: isUserInRoom check result = {} for userId={} in roomId={}", isInRoom, user.getId(), roomId);

        if (!isInRoom) {
            log.warn("getRoomPhotos: Access denied for userId={} (keycloakId={}) to roomId={}", user.getId(), keycloakId, roomId);
            throw new AccessDeniedException("Access denied - user not in room");
        }

        org.springframework.data.domain.Pageable pageable =
            org.springframework.data.domain.PageRequest.of(page, size);
        org.springframework.data.domain.Page<Media> mediaPage =
            mediaRepository.findPhotosByRoomId(roomId, pageable);

        // Get user's language preference for date formatting
        String language = SupportedLanguages.orDefault(user.getLanguage());

        // Group media by date (preserving order since results are already sorted DESC)
        Map<LocalDate, List<GroupedMediaResponse.MediaItem>> groupedByDate = new LinkedHashMap<>();

        for (Media media : mediaPage.getContent()) {
            LocalDate date = dateFormatterService.toLocalDate(media.getCreatedAt());

            GroupedMediaResponse.MediaItem item = GroupedMediaResponse.MediaItem.builder()
                    .id(media.getId())
                    .filename(media.getFilename())
                    .mimeType(media.getMimeType())
                    .size(media.getSize())
                    .url(media.getStorageUrl())
                    .thumbnailUrl(media.getThumbnailUrl())
                    .uploadedAt(media.getCreatedAt() != null ? media.getCreatedAt().toString() : null)
                    .uploaderId(media.getUploader().getId())
                    .uploaderName(media.getUploader().getDisplayName())
                    .pageCount(media.getPageCount())
                    .durationSeconds(media.getDurationSeconds())
                    .imageWidth(media.getImageWidth())
                    .imageHeight(media.getImageHeight())
                    .textPreview(media.getTextPreview())
                    .build();

            groupedByDate.computeIfAbsent(date, k -> new ArrayList<>()).add(item);
        }

        // Convert to list of MediaGroups
        List<GroupedMediaResponse.MediaGroup> groups = groupedByDate.entrySet().stream()
                .map(entry -> GroupedMediaResponse.MediaGroup.builder()
                        .dateLabel(dateFormatterService.formatDateLabel(
                                entry.getKey().atStartOfDay(java.time.ZoneId.systemDefault()).toInstant(), language))
                        .date(entry.getKey().toString())
                        .items(entry.getValue())
                        .build())
                .collect(Collectors.toList());

        return GroupedMediaResponse.builder()
                .groups(groups)
                .totalElements(mediaPage.getTotalElements())
                .totalPages(mediaPage.getTotalPages())
                .currentPage(page)
                .hasMore(mediaPage.hasNext())
                .build();
    }

    /**
     * Get files (non-images) from a room with pagination, grouped by date
     */
    @Transactional
    public GroupedMediaResponse getRoomFiles(String keycloakId, Long roomId, int page, int size) {
        User user = userService.findByKeycloakId(keycloakId);

        // Verify user is in room
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new AccessDeniedException("Access denied - user not in room");
        }

        org.springframework.data.domain.Pageable pageable =
            org.springframework.data.domain.PageRequest.of(page, size);
        org.springframework.data.domain.Page<Media> mediaPage =
            mediaRepository.findFilesByRoomId(roomId, pageable);

        // Get user's language preference for date formatting
        String language = SupportedLanguages.orDefault(user.getLanguage());

        // Group media by date (preserving order since results are already sorted DESC)
        Map<LocalDate, List<GroupedMediaResponse.MediaItem>> groupedByDate = new LinkedHashMap<>();

        for (Media media : mediaPage.getContent()) {
            LocalDate date = dateFormatterService.toLocalDate(media.getCreatedAt());

            GroupedMediaResponse.MediaItem item = GroupedMediaResponse.MediaItem.builder()
                    .id(media.getId())
                    .filename(media.getFilename())
                    .mimeType(media.getMimeType())
                    .size(media.getSize())
                    .url(media.getStorageUrl())
                    .thumbnailUrl(media.getThumbnailUrl())
                    .uploadedAt(media.getCreatedAt() != null ? media.getCreatedAt().toString() : null)
                    .uploaderId(media.getUploader().getId())
                    .uploaderName(media.getUploader().getDisplayName())
                    .pageCount(media.getPageCount())
                    .durationSeconds(media.getDurationSeconds())
                    .imageWidth(media.getImageWidth())
                    .imageHeight(media.getImageHeight())
                    .textPreview(media.getTextPreview())
                    .build();

            groupedByDate.computeIfAbsent(date, k -> new ArrayList<>()).add(item);
        }

        // Convert to list of MediaGroups
        List<GroupedMediaResponse.MediaGroup> groups = groupedByDate.entrySet().stream()
                .map(entry -> GroupedMediaResponse.MediaGroup.builder()
                        .dateLabel(dateFormatterService.formatDateLabel(
                                entry.getKey().atStartOfDay(java.time.ZoneId.systemDefault()).toInstant(), language))
                        .date(entry.getKey().toString())
                        .items(entry.getValue())
                        .build())
                .collect(Collectors.toList());

        return GroupedMediaResponse.builder()
                .groups(groups)
                .totalElements(mediaPage.getTotalElements())
                .totalPages(mediaPage.getTotalPages())
                .currentPage(page)
                .hasMore(mediaPage.hasNext())
                .build();
    }

    /**
     * Get media counts for a room
     */
    @Transactional
    public Map<String, Long> getRoomMediaCounts(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);

        log.info("getRoomMediaCounts: keycloakId={}, userId={}, roomId={}", keycloakId, user.getId(), roomId);

        // Verify user is in room
        boolean isInRoom = roomMembershipService.isMember(roomId, user.getId());
        log.info("getRoomMediaCounts: isUserInRoom check result = {} for userId={} in roomId={}", isInRoom, user.getId(), roomId);

        if (!isInRoom) {
            // Additional debug: check what rooms this user actually has
            var userRooms = roomRepository.findActiveRoomsByUserId(user.getId());
            log.warn("getRoomMediaCounts: Access denied for userId={} (keycloakId={}) to roomId={}. User has {} rooms: {}",
                user.getId(), keycloakId, roomId, userRooms.size(),
                userRooms.stream().map(r -> r.getId().toString()).collect(java.util.stream.Collectors.joining(", ")));
            throw new AccessDeniedException("Access denied - user not in room");
        }

        Map<String, Long> counts = new HashMap<>();
        counts.put("photos", mediaRepository.countPhotosByRoomId(roomId));
        counts.put("files", mediaRepository.countFilesByRoomId(roomId));

        return counts;
    }

    // URL pattern for extracting links from text
    private static final Pattern URL_PATTERN = Pattern.compile(
            "(https?://[\\w\\-._~:/?#\\[\\]@!$&'()*+,;=%]+)",
            Pattern.CASE_INSENSITIVE
    );

    /**
     * Get shared links from a room with pagination
     */
    @Transactional
    public Map<String, Object> getRoomLinks(String keycloakId, Long roomId, int page, int size) {
        User user = userService.findByKeycloakId(keycloakId);

        // Verify user is in room
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new AccessDeniedException("Access denied - user not in room");
        }

        int offset = page * size;
        List<Message> messages = messageRepository.findMessagesWithLinks(roomId, user.getId(), size, offset);
        long totalCount = messageRepository.countMessagesWithLinks(roomId, user.getId());

        // Extract URLs from messages
        List<Map<String, Object>> links = new ArrayList<>();
        for (Message message : messages) {
            Object contentObj = message.getContent();
            if (contentObj instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> content = (Map<String, Object>) contentObj;
                String text = (String) content.get("text");
                if (text != null) {
                    Matcher matcher = URL_PATTERN.matcher(text);
                    while (matcher.find()) {
                        String url = matcher.group(1);
                        Map<String, Object> linkMap = new HashMap<>();
                        linkMap.put("url", url);
                        linkMap.put("messageId", message.getId());
                        linkMap.put("sharedAt", message.getTimestamp());
                        linkMap.put("sharedById", message.getSender().getId());
                        linkMap.put("sharedByName", message.getSender().getDisplayName());
                        links.add(linkMap);
                    }
                }
            }
        }

        int totalPages = (int) Math.ceil((double) totalCount / size);
        boolean hasMore = page < totalPages - 1;

        Map<String, Object> result = new HashMap<>();
        result.put("content", links);
        result.put("totalElements", totalCount);
        result.put("totalPages", totalPages);
        result.put("currentPage", page);
        result.put("hasMore", hasMore);

        return result;
    }

    /**
     * Count shared links in a room
     */
    @Transactional
    public long countRoomLinks(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);

        // Verify user is in room
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new AccessDeniedException("Access denied - user not in room");
        }

        return messageRepository.countMessagesWithLinks(roomId, user.getId());
    }

    private static final int MAX_STORAGE_KEY_NAME_LENGTH = 100;

    /** Keeps object keys predictable: no slashes, control or exotic characters, bounded length. */
    private static String sanitizeForStorageKey(String originalFilename) {
        if (originalFilename == null || originalFilename.isBlank()) {
            return "file";
        }
        String name = originalFilename.replaceAll("[^A-Za-z0-9._-]", "_").replaceAll("\\.{2,}", ".");
        if (name.length() > MAX_STORAGE_KEY_NAME_LENGTH) {
            name = name.substring(name.length() - MAX_STORAGE_KEY_NAME_LENGTH);
        }
        return name;
    }
}
