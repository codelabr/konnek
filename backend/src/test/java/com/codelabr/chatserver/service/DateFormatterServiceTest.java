package com.codelabr.chatserver.service;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.ZoneId;

import static org.assertj.core.api.Assertions.assertThat;

class DateFormatterServiceTest {

    private final DateFormatterService service = new DateFormatterService();
    private final ZoneId zone = ZoneId.systemDefault();

    private java.time.Instant at(LocalDate date) {
        return date.atTime(12, 0).atZone(zone).toInstant();
    }

    @Test
    void todayAndYesterdayInEachLanguage() {
        LocalDate today = LocalDate.now(zone);
        assertThat(service.formatDateLabel(at(today), "en")).isEqualTo("Today");
        assertThat(service.formatDateLabel(at(today), "es")).isEqualTo("Hoy");
        assertThat(service.formatDateLabel(at(today), "vi")).isEqualTo("Hôm nay");
        assertThat(service.formatDateLabel(at(today.minusDays(1)), "en")).isEqualTo("Yesterday");
        assertThat(service.formatDateLabel(at(today.minusDays(1)), "es")).isEqualTo("Ayer");
        assertThat(service.formatDateLabel(at(today.minusDays(1)), "vi")).isEqualTo("Hôm qua");
    }

    @Test
    void fullDateInEachLanguage() {
        LocalDate date = LocalDate.of(2025, 1, 15);
        assertThat(service.formatDateLabel(at(date), "en")).isEqualTo("January 15, 2025");
        assertThat(service.formatDateLabel(at(date), "es")).isEqualTo("15 de enero de 2025");
        assertThat(service.formatDateLabel(at(date), "vi")).isEqualTo("15 tháng 1, 2025");
    }

    @Test
    void unknownOrMissingLanguageUsesEnglish() {
        LocalDate date = LocalDate.of(2025, 1, 15);
        assertThat(service.formatDateLabel(at(date), null)).isEqualTo("January 15, 2025");
        assertThat(service.formatDateLabel(at(date), "fr")).isEqualTo("January 15, 2025");
    }
}
