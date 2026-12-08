package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.repository.AnalyticsBucketRepository.Bucket;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.entry;

/** Analytics range parsing and regrouping of 15-minute UTC buckets into the viewer's local days and hours. */
class AnalyticsRangeAndBucketingTest {

    private static final Instant NOW = Instant.parse("2026-11-24T10:00:00Z");

    private static Bucket at(String isoInstant, long value) {
        long minutes = Instant.parse(isoInstant).getEpochSecond() / 60;
        return new Bucket(minutes / 15, value);
    }

    @Test
    void defaultsToTheLast30DaysInUtc() {
        var range = AnalyticsService.Range.of(null, null, null, NOW);
        assertThat(range.to()).isEqualTo(NOW);
        assertThat(range.from()).isEqualTo(NOW.minus(Duration.ofDays(30)));
        assertThat(range.zone()).isEqualTo(ZoneOffset.UTC);
    }

    @Test
    void rejectsInvertedTooLongRangesAndUnknownZones() {
        assertThatThrownBy(() -> AnalyticsService.Range.of(NOW, NOW.minusSeconds(1), "UTC", NOW))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> AnalyticsService.Range.of(NOW.minus(Duration.ofDays(400)), NOW, "UTC", NOW))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> AnalyticsService.Range.of(null, null, "Mars/Olympus", NOW))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void bucketsAreCountedOnTheLocalDayNotTheUtcDay() {
        ZoneId saigon = ZoneId.of("Asia/Ho_Chi_Minh"); // UTC+7
        // Local range: 2026-11-20 00:00 to 2026-11-22 00:00 (two whole local days)
        Instant from = Instant.parse("2026-11-19T17:00:00Z");
        Instant to = Instant.parse("2026-11-21T17:00:00Z");
        List<Bucket> buckets = List.of(
                at("2026-11-19T17:00:00Z", 2),  // 00:00 local on the 20th (UTC day is the 19th)
                at("2026-11-20T16:45:00Z", 3),  // 23:45 local on the 20th
                at("2026-11-20T17:00:00Z", 5)); // 00:00 local on the 21st (UTC day is the 20th)

        Map<String, Long> days = AnalyticsTimeSeries.perLocalDay(buckets, saigon, from, to);

        assertThat(days).containsExactly(entry("2026-11-20", 5L), entry("2026-11-21", 5L));
    }

    @Test
    void halfHourOffsetsAndEmptyDaysAreHandled() {
        ZoneId kolkata = ZoneId.of("Asia/Kolkata"); // UTC+5:30
        Instant from = Instant.parse("2026-11-19T18:30:00Z"); // 2026-11-20 00:00 local
        Instant to = Instant.parse("2026-11-22T18:30:00Z");   // 2026-11-23 00:00 local (exclusive)
        List<Bucket> buckets = List.of(
                at("2026-11-20T18:15:00Z", 1),  // 23:45 local on the 20th
                at("2026-11-20T18:30:00Z", 4)); // 00:00 local on the 21st

        Map<String, Long> days = AnalyticsTimeSeries.perLocalDay(buckets, kolkata, from, to);

        assertThat(days).containsExactly(
                entry("2026-11-20", 1L), entry("2026-11-21", 4L), entry("2026-11-22", 0L));
    }

    @Test
    void hourOfDayUsesLocalHoursAndListsAll24() {
        ZoneId saigon = ZoneId.of("Asia/Ho_Chi_Minh");
        List<Bucket> buckets = List.of(
                at("2026-11-20T02:00:00Z", 3),  // 09:00 local
                at("2026-11-20T02:45:00Z", 1),  // 09:45 local
                at("2026-11-21T02:15:00Z", 2)); // 09:15 local, another day

        Map<Integer, Long> hours = AnalyticsTimeSeries.perLocalHourOfDay(buckets, saigon);

        assertThat(hours).hasSize(24);
        assertThat(hours.get(9)).isEqualTo(6L);
        assertThat(hours.get(2)).isZero();
    }

    @Test
    void dstChangeKeepsBucketsOnTheRightLocalDay() {
        ZoneId berlin = ZoneId.of("Europe/Berlin"); // CEST (+2) until 2026-10-25 01:00Z, then CET (+1)
        Instant from = Instant.parse("2026-10-24T22:00:00Z"); // 2026-10-25 00:00 local (CEST)
        Instant to = Instant.parse("2026-10-25T23:00:00Z");   // 2026-10-26 00:00 local (CET)
        List<Bucket> buckets = List.of(at("2026-10-25T22:45:00Z", 1)); // 23:45 local on the 25th

        assertThat(AnalyticsTimeSeries.perLocalDay(buckets, berlin, from, to))
                .containsExactly(entry("2026-10-25", 1L));
    }

    @Test
    void directRoomsAreNamedAfterTheirParticipants() {
        Room direct = Room.builder().name("Konnek Admin").type(Room.RoomType.DIRECT).build();
        Room group = Room.builder().name("Sales").type(Room.RoomType.GROUP).build();

        assertThat(AnalyticsService.displayName(direct, List.of("Konnek Admin", "Alice Nguyen")))
                .isEqualTo("Alice Nguyen ↔ Konnek Admin");
        assertThat(AnalyticsService.displayName(group, null)).isEqualTo("Sales");
    }
}
