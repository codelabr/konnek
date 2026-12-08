package com.codelabr.chatserver.service;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

@Service
public class DateFormatterService {

    private static final ZoneId DEFAULT_ZONE = ZoneId.systemDefault();

    /**
     * Format a date label based on the user's language preference.
     * Returns "Today", "Yesterday", or a full date string.
     *
     * @param instant  The instant to format
     * @param language The user's language ("vi" or "en")
     * @return Formatted date label
     */
    public String formatDateLabel(Instant instant, String language) {
        if (instant == null) {
            return "";
        }

        LocalDate date = instant.atZone(DEFAULT_ZONE).toLocalDate();
        LocalDate today = LocalDate.now(DEFAULT_ZONE);
        LocalDate yesterday = today.minusDays(1);

        boolean isVietnamese = "vi".equalsIgnoreCase(language);

        if (date.equals(today)) {
            return isVietnamese ? "Hôm nay" : "Today";
        } else if (date.equals(yesterday)) {
            return isVietnamese ? "Hôm qua" : "Yesterday";
        } else {
            return formatFullDate(date, language);
        }
    }

    /**
     * Format a full date string based on language.
     * Vietnamese: "15 tháng 1, 2025"
     * English: "January 15, 2025"
     */
    private String formatFullDate(LocalDate date, String language) {
        if ("vi".equalsIgnoreCase(language)) {
            // Vietnamese format: "15 tháng 1, 2025"
            return String.format("%d tháng %d, %d",
                    date.getDayOfMonth(),
                    date.getMonthValue(),
                    date.getYear());
        } else {
            // English format: "January 15, 2025"
            DateTimeFormatter formatter = DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.ENGLISH);
            return date.format(formatter);
        }
    }

    /**
     * Get the LocalDate from an Instant for grouping purposes.
     */
    public LocalDate toLocalDate(Instant instant) {
        if (instant == null) {
            return null;
        }
        return instant.atZone(DEFAULT_ZONE).toLocalDate();
    }
}
