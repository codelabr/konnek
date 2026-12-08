package com.codelabr.chatserver.util;

/**
 * Utility methods for safe database query construction.
 */
public final class QueryUtils {

    private QueryUtils() {}

    /**
     * Escapes SQL LIKE wildcard characters (%, _) in user input.
     * Prevents users from injecting wildcards into LIKE clauses.
     *
     * @param input the raw user search input
     * @return the escaped string safe for use in LIKE patterns, or null if input is null
     */
    public static String escapeLike(String input) {
        if (input == null) return null;
        return input
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }
}
