package com.codelabr.chatserver.service;

import com.codelabr.chatserver.util.SupportedLanguages;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

@Service
public class DateFormatterService {

    private static final ZoneId DEFAULT_ZONE = ZoneId.systemDefault();

    private static final DateTimeFormatter ENGLISH_DATE = DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.ENGLISH);
    private static final DateTimeFormatter SPANISH_DATE =
            DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy", Locale.forLanguageTag("es"));

    /**
     * Format a date label in the user's language ({@link SupportedLanguages}; anything else is English).
     * Returns "Today", "Yesterday", or a full date string.
     */
    public String formatDateLabel(Instant instant, String language) {
        if (instant == null) {
            return "";
        }

        LocalDate date = instant.atZone(DEFAULT_ZONE).toLocalDate();
        LocalDate today = LocalDate.now(DEFAULT_ZONE);
        String lang = SupportedLanguages.orDefault(language);

        if (date.equals(today)) {
            return switch (lang) {
                case "vi" -> "Hôm nay";
                case "es" -> "Hoy";
                default -> "Today";
            };
        }
        if (date.equals(today.minusDays(1))) {
            return switch (lang) {
                case "vi" -> "Hôm qua";
                case "es" -> "Ayer";
                default -> "Yesterday";
            };
        }
        return formatFullDate(date, lang);
    }

    /**
     * Full date: "January 15, 2025", "15 de enero de 2025", "15 tháng 1, 2025".
     */
    private String formatFullDate(LocalDate date, String language) {
        return switch (language) {
            case "vi" -> String.format("%d tháng %d, %d", date.getDayOfMonth(), date.getMonthValue(), date.getYear());
            case "es" -> date.format(SPANISH_DATE);
            default -> date.format(ENGLISH_DATE);
        };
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
