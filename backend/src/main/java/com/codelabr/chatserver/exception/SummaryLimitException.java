package com.codelabr.chatserver.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

import java.time.Duration;

/**
 * A room summary request that cannot run now: 429 for a quota or room cooldown, 503 when the LLM is unavailable
 * or busy. Rendered with a {@code Retry-After} header and {@code details.retryAfterSeconds}.
 */
@Getter
public class SummaryLimitException extends ChatException {

    public static final String UNAVAILABLE = "SUMMARY_UNAVAILABLE";
    public static final String BUSY = "SUMMARY_BUSY";
    public static final String ROOM_COOLDOWN = "SUMMARY_ROOM_COOLDOWN";
    public static final String QUOTA = "SUMMARY_QUOTA";

    private final Duration retryAfter;

    public SummaryLimitException(HttpStatus status, String errorCode, String message, Duration retryAfter) {
        super(status, errorCode, message);
        this.retryAfter = retryAfter;
    }

    /** Whole seconds, at least 1. */
    public long retryAfterSeconds() {
        return Math.max(1, (retryAfter.toMillis() + 999) / 1000);
    }
}
