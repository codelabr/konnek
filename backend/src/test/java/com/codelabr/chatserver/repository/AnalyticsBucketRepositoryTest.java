package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.repository.AnalyticsBucketRepository.Bucket;
import com.codelabr.chatserver.repository.AnalyticsBucketRepository.Series;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

/** 15-minute UTC buckets come from the stored UTC timestamps, with the same exclusive bounds as other analytics. */
@Import(AnalyticsBucketRepository.class)
class AnalyticsBucketRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private AnalyticsBucketRepository buckets;

    private void messageAt(long roomId, long senderId, String utc) {
        long id = insertTextMessage(roomId, senderId, "m");
        // Written as a UTC wall-clock value, as the application stores it (connectionTimeZone=UTC)
        jdbc.update("UPDATE messages SET created_at = ? WHERE id = ?",
                LocalDateTime.ofInstant(Instant.parse(utc), ZoneOffset.UTC), id);
    }

    @Test
    void groupsMessagesInto15MinuteUtcBuckets() {
        long alice = insertUser("bucket-alice");
        long room = insertGroupRoom(alice, alice);
        messageAt(room, alice, "2026-11-20T16:50:00Z");
        messageAt(room, alice, "2026-11-20T16:59:59Z");
        messageAt(room, alice, "2026-11-20T17:00:00Z");
        messageAt(room, alice, "2026-11-22T00:00:00Z"); // outside the range

        List<Bucket> result = buckets.buckets(Series.MESSAGES,
                Instant.parse("2026-11-20T00:00:00Z"), Instant.parse("2026-11-21T00:00:00Z"));

        assertThat(result).extracting(Bucket::start, Bucket::value).containsExactly(
                tuple(Instant.parse("2026-11-20T16:45:00Z"), 2L),
                tuple(Instant.parse("2026-11-20T17:00:00Z"), 1L));
    }
}
