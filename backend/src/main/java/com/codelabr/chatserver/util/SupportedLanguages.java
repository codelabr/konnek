package com.codelabr.chatserver.util;

import java.util.List;

/**
 * UI languages a user can pick (kept in step with {@code LANGUAGES} in the chat client's {@code i18n/index.ts}).
 * English is the default for new users and for users without a language.
 */
public final class SupportedLanguages {

    public static final String DEFAULT = "en";

    public static final List<String> CODES = List.of("en", "es", "vi");

    private SupportedLanguages() {
    }

    public static boolean isSupported(String code) {
        return code != null && CODES.contains(code);
    }

    /** The given code when supported, otherwise {@link #DEFAULT}. */
    public static String orDefault(String code) {
        return isSupported(code) ? code : DEFAULT;
    }
}
