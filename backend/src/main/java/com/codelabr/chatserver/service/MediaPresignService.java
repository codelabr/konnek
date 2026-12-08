package com.codelabr.chatserver.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ContentDisposition;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;

/**
 * Short-lived presigned S3 URLs, so media bytes go between the browser and storage directly instead of through
 * the backend JVM. Only issued after the caller passed the normal access checks; enabled when
 * {@code storage.s3.public-endpoint} is set (otherwise media is streamed through the backend as before).
 */
@Service
public class MediaPresignService {

    private final Optional<S3Presigner> presigner;
    private final String bucketName;
    private final Duration ttl;

    public MediaPresignService(Optional<S3Presigner> presigner,
                               @Value("${storage.s3.bucket-name:chat-media}") String bucketName,
                               @Value("${storage.s3.presign-ttl-seconds:300}") long ttlSeconds) {
        this.presigner = presigner;
        this.bucketName = bucketName;
        this.ttl = Duration.ofSeconds(ttlSeconds);
    }

    public boolean isEnabled() {
        return presigner.isPresent();
    }

    public Duration ttl() {
        return ttl;
    }

    /** GET URL that makes the browser save the file under its original name with the right type. */
    public Optional<URI> presignDownload(String storageKey, String filename, String mimeType) {
        return presigner.map(p -> {
            GetObjectRequest.Builder request = GetObjectRequest.builder().bucket(bucketName).key(storageKey);
            if (filename != null) {
                request.responseContentDisposition(ContentDisposition.attachment()
                        .filename(filename, StandardCharsets.UTF_8).build().toString());
            }
            if (mimeType != null) {
                request.responseContentType(mimeType);
            }
            return toUri(p.presignGetObject(r -> r.signatureDuration(ttl).getObjectRequest(request.build()))
                    .url().toString());
        });
    }

    /** GET URL for inline display (thumbnails). */
    public Optional<URI> presignInline(String storageKey, String mimeType) {
        return presigner.map(p -> toUri(p.presignGetObject(r -> r.signatureDuration(ttl)
                .getObjectRequest(GetObjectRequest.builder().bucket(bucketName).key(storageKey)
                        .responseContentType(mimeType).build())).url().toString()));
    }

    /** PUT URL; the client must send exactly this Content-Type, which is part of the signature. */
    public Optional<String> presignUpload(String storageKey, String contentType) {
        return presigner.map(p -> p.presignPutObject(r -> r.signatureDuration(ttl)
                .putObjectRequest(PutObjectRequest.builder().bucket(bucketName).key(storageKey)
                        .contentType(contentType).build())).url().toString());
    }

    private static URI toUri(String url) {
        return URI.create(url);
    }
}
