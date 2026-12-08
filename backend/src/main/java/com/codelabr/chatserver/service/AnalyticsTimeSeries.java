package com.codelabr.chatserver.service;

import com.codelabr.chatserver.repository.AnalyticsBucketRepository.Bucket;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Regroups 15-minute UTC buckets into calendar days and hours of the viewer's time zone. Every day of the
 * range is present (0 when nothing happened), so charts and exports show gaps as zeros.
 */
final class AnalyticsTimeSeries {

    private AnalyticsTimeSeries() {
    }

    /** Totals per local day ({@code yyyy-MM-dd}) from the day containing {@code from} to the one containing {@code to}. */
    static Map<String, Long> perLocalDay(List<Bucket> buckets, ZoneId zone, Instant from, Instant to) {
        Map<String, Long> days = new LinkedHashMap<>();
        LocalDate first = LocalDate.ofInstant(from, zone);
        // The range end is exclusive: a range ending exactly at local midnight does not include that day
        LocalDate last = LocalDate.ofInstant(to.minusNanos(1), zone);
        for (LocalDate day = first; !day.isAfter(last); day = day.plusDays(1)) {
            days.put(day.toString(), 0L);
        }
        for (Bucket bucket : buckets) {
            String day = LocalDate.ofInstant(bucket.start(), zone).toString();
            days.merge(day, bucket.value(), Long::sum);
        }
        return days;
    }

    /** Totals per local hour of day, 0..23 (all present). */
    static Map<Integer, Long> perLocalHourOfDay(List<Bucket> buckets, ZoneId zone) {
        Map<Integer, Long> hours = new LinkedHashMap<>();
        for (int hour = 0; hour < 24; hour++) {
            hours.put(hour, 0L);
        }
        for (Bucket bucket : buckets) {
            hours.merge(bucket.start().atZone(zone).getHour(), bucket.value(), Long::sum);
        }
        return hours;
    }
}
