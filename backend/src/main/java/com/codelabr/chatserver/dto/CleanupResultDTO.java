package com.codelabr.chatserver.dto;

import java.time.Instant;

/**
 * Outcome of a maintenance cleanup. Counts are what was actually changed; {@code failures} counts items that
 * could not be processed (logged individually) and {@code incomplete} is true when a step stopped at its chunk
 * limit with work left, so running it again continues where it stopped.
 */
public record CleanupResultDTO(
        int messagesDeleted,
        int mediaDeleted,
        long mediaBytesFreed,
        int roomsArchived,
        int failures,
        boolean incomplete,
        Instant timestamp
) {
}
