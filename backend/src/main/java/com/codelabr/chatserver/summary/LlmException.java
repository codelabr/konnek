package com.codelabr.chatserver.summary;

/** A call to the summary LLM failed; {@link #isRetryable()} tells transient failures from bad requests. */
public class LlmException extends RuntimeException {

    private final boolean retryable;

    public LlmException(String message, boolean retryable, Throwable cause) {
        super(message, cause);
        this.retryable = retryable;
    }

    public LlmException(String message, boolean retryable) {
        this(message, retryable, null);
    }

    /** Connection failures, timeouts, 5xx, 429 and malformed responses; a 4xx request error is not. */
    public boolean isRetryable() {
        return retryable;
    }
}
