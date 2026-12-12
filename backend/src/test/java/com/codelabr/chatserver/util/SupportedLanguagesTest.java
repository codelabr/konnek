package com.codelabr.chatserver.util;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SupportedLanguagesTest {

    @Test
    void acceptsEnglishSpanishAndVietnamese() {
        assertThat(SupportedLanguages.isSupported("en")).isTrue();
        assertThat(SupportedLanguages.isSupported("es")).isTrue();
        assertThat(SupportedLanguages.isSupported("vi")).isTrue();
    }

    @Test
    void rejectsUnknownOrMissingCodes() {
        assertThat(SupportedLanguages.isSupported("fr")).isFalse();
        assertThat(SupportedLanguages.isSupported("ES")).isFalse();
        assertThat(SupportedLanguages.isSupported(null)).isFalse();
    }

    @Test
    void fallsBackToEnglish() {
        assertThat(SupportedLanguages.orDefault(null)).isEqualTo("en");
        assertThat(SupportedLanguages.orDefault("fr")).isEqualTo("en");
        assertThat(SupportedLanguages.orDefault("es")).isEqualTo("es");
    }
}
