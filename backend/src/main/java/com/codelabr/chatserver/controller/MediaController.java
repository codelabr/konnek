package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.AuditService;
import java.util.Set;
import com.codelabr.chatserver.dto.PageResponseDTO;
import com.codelabr.chatserver.dto.GroupedMediaResponse;
import com.codelabr.chatserver.security.RateLimit;
import com.codelabr.chatserver.security.SecurityUtils;
import com.codelabr.chatserver.service.MediaService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import java.nio.charset.StandardCharsets;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import com.codelabr.chatserver.dto.CompleteUploadRequest;
import com.codelabr.chatserver.dto.PresignedUploadRequest;
import jakarta.validation.Valid;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/media")
@RequiredArgsConstructor
public class MediaController {

    private final MediaService mediaService;

    private final AuditService auditService;

    @PostMapping("/upload")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(maxRequests = 30, windowSeconds = 60, key = "media:upload", failClosed = true)
    public ResponseEntity<Map<String, Object>> uploadMedia(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam("file") MultipartFile file,
            @RequestParam("roomId") Long roomId,
            @RequestParam(value = "messageId", required = false) Long messageId) {
        Map<String, Object> result = mediaService.uploadMedia(jwt.getSubject(), file, roomId, messageId);
        return ResponseEntity.status(HttpStatus.CREATED).body(result);
    }

    /**
     * Presigned upload, step 1: reserve a storage key and get a PUT URL (404 when presigning is disabled; the
     * client then uses /upload).
     */
    @PostMapping("/upload-url")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(maxRequests = 30, windowSeconds = 60, key = "media:upload", failClosed = true)
    public ResponseEntity<Map<String, Object>> createUploadUrl(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody PresignedUploadRequest request) {
        return mediaService.createPresignedUpload(jwt.getSubject(), request.roomId(), request.filename(),
                        request.size(), request.contentType())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /** Presigned upload, step 2: register the uploaded object as media (size and quota re-checked). */
    @PostMapping("/upload/complete")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(maxRequests = 30, windowSeconds = 60, key = "media:upload-complete", failClosed = true)
    public ResponseEntity<Map<String, Object>> completeUpload(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CompleteUploadRequest request) {
        Map<String, Object> result = mediaService.completePresignedUpload(
                jwt.getSubject(), request.storageKey(), request.messageId());
        return ResponseEntity.status(HttpStatus.CREATED).body(result);
    }

    @GetMapping("/{mediaId}/download")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> downloadMedia(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long mediaId) {
        // Storage serves the bytes when presigning is enabled; the redirect is cacheable a bit less than its TTL
        var presigned = mediaService.presignedDownload(jwt.getSubject(), mediaId);
        if (presigned.isPresent()) {
            return redirect(presigned.get());
        }
        var mediaData = mediaService.getMedia(jwt.getSubject(), mediaId);

        ContentDisposition contentDisposition = ContentDisposition.attachment()
                .filename(mediaData.filename(), StandardCharsets.UTF_8)
                .build();

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, contentDisposition.toString())
                .contentType(MediaType.parseMediaType(mediaData.mimeType()))
                .body(new InputStreamResource(mediaData.inputStream()));
    }

    @GetMapping("/{mediaId}/thumbnail")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> downloadThumbnail(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long mediaId) {
        var presigned = mediaService.presignedThumbnail(jwt.getSubject(), mediaId);
        if (presigned.isPresent()) {
            return redirect(presigned.get());
        }
        var thumbnailData = mediaService.getThumbnail(jwt.getSubject(), mediaId);
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .body(new InputStreamResource(thumbnailData));
    }

    @GetMapping("/room-avatars/{filename:.+}")
    public ResponseEntity<InputStreamResource> serveRoomAvatar(
            @PathVariable String filename) {
        if (!SecurityUtils.isValidFilename(filename)) {
            log.warn("Invalid room avatar filename rejected: {}", filename);
            return ResponseEntity.badRequest().build();
        }

        String storageKey = "room-avatars/" + filename;
        var stream = mediaService.getFileByKey(storageKey);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(detectContentType(filename)))
                .cacheControl(org.springframework.http.CacheControl.maxAge(java.time.Duration.ofDays(7)))
                .body(new InputStreamResource(stream));
    }

    @RateLimit(maxRequests = 10, windowSeconds = 60, key = "media:avatar", failClosed = true)
    @PostMapping("/avatar")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> uploadAvatar(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam("file") MultipartFile file) {
        String url = mediaService.uploadUserAvatar(jwt.getSubject(), file);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("url", url));
    }

    @GetMapping("/user-avatars/{filename:.+}")
    public ResponseEntity<InputStreamResource> serveUserAvatar(
            @PathVariable String filename) {
        if (!SecurityUtils.isValidFilename(filename)) {
            log.warn("Invalid user avatar filename rejected: {}", filename);
            return ResponseEntity.badRequest().build();
        }

        String storageKey = "user-avatars/" + filename;
        var stream = mediaService.getFileByKey(storageKey);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(detectContentType(filename)))
                .cacheControl(org.springframework.http.CacheControl.maxAge(java.time.Duration.ofDays(7)))
                .body(new InputStreamResource(stream));
    }

    @RateLimit(maxRequests = 10, windowSeconds = 60, key = "media:cover", failClosed = true)
    @PostMapping("/cover")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> uploadCoverPhoto(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam("file") MultipartFile file) {
        String url = mediaService.uploadCoverPhoto(jwt.getSubject(), file);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("url", url));
    }

    @GetMapping("/user-covers/{filename:.+}")
    public ResponseEntity<InputStreamResource> serveUserCover(
            @PathVariable String filename) {
        if (!SecurityUtils.isValidFilename(filename)) {
            log.warn("Invalid user cover filename rejected: {}", filename);
            return ResponseEntity.badRequest().build();
        }

        String storageKey = "user-covers/" + filename;
        var stream = mediaService.getFileByKey(storageKey);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(detectContentType(filename)))
                .cacheControl(org.springframework.http.CacheControl.maxAge(java.time.Duration.ofDays(7)))
                .body(new InputStreamResource(stream));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<PageResponseDTO<Map<String, Object>>> getAllMedia(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Set<String> types,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return ResponseEntity.ok(mediaService.searchMediaForAdmin(search, types, page, size));
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<Map<String, Object>> getMediaStats() {
        Map<String, Object> stats = mediaService.getMediaStats();
        return ResponseEntity.ok(stats);
    }

    @DeleteMapping("/{mediaId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<Void> deleteMedia(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long mediaId) {
        mediaService.deleteMedia(jwt.getSubject(), mediaId);
        auditService.record(AuditService.MEDIA_DELETED, "MEDIA", mediaId, null);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/bulk-delete")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<Void> bulkDeleteMedia(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody List<Long> mediaIds) {
        mediaService.bulkDeleteMedia(jwt.getSubject(), mediaIds);
        auditService.record(AuditService.MEDIA_DELETED, "MEDIA", null, Map.of("mediaIds", mediaIds));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/room/{roomId}/photos")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<GroupedMediaResponse> getRoomPhotos(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "9") int size) {
        GroupedMediaResponse photos = mediaService.getRoomPhotos(jwt.getSubject(), roomId, page, size);
        return ResponseEntity.ok(photos);
    }

    @GetMapping("/room/{roomId}/files")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<GroupedMediaResponse> getRoomFiles(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "5") int size) {
        GroupedMediaResponse files = mediaService.getRoomFiles(jwt.getSubject(), roomId, page, size);
        return ResponseEntity.ok(files);
    }

    @GetMapping("/room/{roomId}/counts")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Long>> getRoomMediaCounts(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId) {
        Map<String, Long> counts = mediaService.getRoomMediaCounts(jwt.getSubject(), roomId);
        counts.put("links", mediaService.countRoomLinks(jwt.getSubject(), roomId));
        return ResponseEntity.ok(counts);
    }

    @GetMapping("/room/{roomId}/links")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> getRoomLinks(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long roomId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        Map<String, Object> links = mediaService.getRoomLinks(jwt.getSubject(), roomId, page, size);
        return ResponseEntity.ok(links);
    }

    private String detectContentType(String filename) {
        if (filename.endsWith(".jpg") || filename.endsWith(".jpeg")) {
            return MediaType.IMAGE_JPEG_VALUE;
        } else if (filename.endsWith(".webp")) {
            return "image/webp";
        }
        return MediaType.IMAGE_PNG_VALUE;
    }

    private ResponseEntity<Void> redirect(java.net.URI location) {
        long maxAge = Math.max(0, mediaService.presignTtl().minusSeconds(60).toSeconds());
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(location)
                .cacheControl(org.springframework.http.CacheControl.maxAge(java.time.Duration.ofSeconds(maxAge)).cachePrivate())
                .build();
    }
}
