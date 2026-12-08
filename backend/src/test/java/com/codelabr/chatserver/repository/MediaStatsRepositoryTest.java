package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class MediaStatsRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private MediaRepository mediaRepository;

    @Test
    void aggregatesSizeAndCountsUploadsSinceAnInstant() {
        long uploader = insertUser("stats-uploader");
        long before = mediaRepository.sumSize();
        Instant cutoff = Instant.parse("2026-11-01T00:00:00Z");
        long sinceBefore = mediaRepository.countByCreatedAtGreaterThanEqual(cutoff);

        insertMedia(uploader, 100, "2026-10-31 23:59:59.000000");
        insertMedia(uploader, 250, "2026-11-01 00:00:00.000000");
        insertMedia(uploader, 50, "2026-11-15 12:00:00.000000");

        assertThat(mediaRepository.sumSize()).isEqualTo(before + 400);
        assertThat(mediaRepository.countByCreatedAtGreaterThanEqual(cutoff)).isEqualTo(sinceBefore + 2);
    }

    private void insertMedia(long uploaderId, long size, String createdAtUtc) {
        jdbc.update("""
                INSERT INTO media (created_at, updated_at, extraction_status, filename, is_encrypted, mime_type, size,
                                   storage_key, uploader_id, version)
                VALUES (?, ?, 'COMPLETED', 'f.bin', b'0', 'application/octet-stream', ?, UUID(), ?, 0)
                """, createdAtUtc, createdAtUtc, size, uploaderId);
    }
}
