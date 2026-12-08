package com.codelabr.chatserver.repository;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.Instant;
import java.util.List;

/**
 * Time series for analytics as fixed 15-minute UTC buckets, so the service can regroup them into days and
 * hours of any IANA time zone (every real-world UTC offset is a multiple of 15 minutes, DST included). The
 * bucket index is computed arithmetically from the stored UTC {@code DATETIME}, independent of the MySQL
 * session time zone and of the server's time zone tables.
 */
@Repository
@RequiredArgsConstructor
public class AnalyticsBucketRepository {

    public static final long BUCKET_MINUTES = 15;

    /** A bucket: index = minutes since 1970-01-01T00:00Z divided by {@link #BUCKET_MINUTES}. */
    public record Bucket(long index, long value) {
        public Instant start() {
            return Instant.ofEpochSecond(index * BUCKET_MINUTES * 60);
        }
    }

    /** The series that can be bucketed; table and aggregate are fixed here, never taken from input. */
    public enum Series {
        MESSAGES("messages", "COUNT(*)"),
        USERS("users", "COUNT(*)"),
        ROOMS("rooms", "COUNT(*)"),
        MEDIA_BYTES("media", "COALESCE(SUM(t.size), 0)");

        private final String table;
        private final String aggregate;

        Series(String table, String aggregate) {
            this.table = table;
            this.aggregate = aggregate;
        }
    }

    private final NamedParameterJdbcTemplate jdbc;

    /** Buckets with at least one row in (from, to), same bounds as the other analytics queries. */
    public List<Bucket> buckets(Series series, Instant from, Instant to) {
        String sql = "SELECT TIMESTAMPDIFF(MINUTE, '1970-01-01 00:00:00', t.created_at) DIV " + BUCKET_MINUTES
                + " AS bucket, " + series.aggregate + " AS total FROM " + series.table + " t"
                + " WHERE t.created_at > :fromDate AND t.created_at < :toDate GROUP BY bucket ORDER BY bucket";
        var params = new MapSqlParameterSource()
                .addValue("fromDate", LocalDateTime.ofInstant(from, ZoneOffset.UTC))
                .addValue("toDate", LocalDateTime.ofInstant(to, ZoneOffset.UTC));
        return jdbc.query(sql, params, (rs, i) -> new Bucket(rs.getLong("bucket"), rs.getLong("total")));
    }
}
