package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.service.MediaService;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

/**
 * File bytes for the admin media library. Unlike {@code /api/media/{id}/download} these routes do not require
 * membership of the file's room, so they are ADMIN only and every opened file is audited.
 *
 * <p>Audit granularity: {@code /download} records {@code MEDIA_VIEWED} with {@code purpose} {@code preview}
 * (detail panel) or {@code download}, once per admin, file and purpose per minute (a preview element may fetch
 * the same file several times while it is open). {@code /thumbnail} is not audited: the grid loads one
 * small, low-resolution thumbnail per listed file, and auditing each tile would bury the deliberate opens
 * in noise; opening a file in full is what is recorded.
 */
@RestController
@RequestMapping("/api/admin/media")
@RequiredArgsConstructor
public class AdminMediaController {

    static final String PURPOSE_PREVIEW = "preview";
    static final String PURPOSE_DOWNLOAD = "download";

    private final MediaService mediaService;
    private final AuditService auditService;

    @GetMapping("/{mediaId}/download")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> download(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long mediaId,
            @RequestParam(defaultValue = PURPOSE_DOWNLOAD) String purpose) {
        boolean preview = PURPOSE_PREVIEW.equals(purpose);
        var presigned = mediaService.presignedDownloadForAdmin(mediaId, preview);
        if (presigned.isPresent()) {
            auditView(jwt, mediaId, preview);
            return redirect(presigned.get());
        }
        var mediaData = mediaService.getMediaForAdmin(mediaId);
        auditView(jwt, mediaId, preview);

        ContentDisposition disposition = (preview ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(mediaData.filename(), StandardCharsets.UTF_8)
                .build();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(mediaData.mimeType()))
                .body(new InputStreamResource(mediaData.inputStream()));
    }

    @GetMapping("/{mediaId}/thumbnail")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> thumbnail(@PathVariable Long mediaId) {
        var presigned = mediaService.presignedThumbnailForAdmin(mediaId);
        if (presigned.isPresent()) {
            // Not audited, so the redirect may be cached a bit less than the presigned URL's lifetime
            long maxAge = Math.max(0, mediaService.presignTtl().minusSeconds(60).toSeconds());
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(presigned.get())
                    .cacheControl(CacheControl.maxAge(Duration.ofSeconds(maxAge)).cachePrivate())
                    .build();
        }
        MediaService.MediaData tile = mediaService.getThumbnailForAdmin(mediaId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(tile.mimeType()))
                .body(new InputStreamResource(tile.inputStream()));
    }

    private void auditView(Jwt jwt, Long mediaId, boolean preview) {
        String purpose = preview ? PURPOSE_PREVIEW : PURPOSE_DOWNLOAD;
        if (mediaService.shouldAuditMediaView(jwt.getSubject(), mediaId, purpose)) {
            auditService.record(AuditService.MEDIA_VIEWED, "MEDIA", mediaId, Map.of("purpose", purpose));
        }
    }

    // Not cacheable by the browser: every open must reach the server so it can be audited
    private static ResponseEntity<Void> redirect(URI location) {
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(location)
                .cacheControl(CacheControl.noStore())
                .build();
    }
}
