package com.codelabr.chatserver.summary;

/** The model's answer is not a usable summary (not JSON, or no overview). */
public class InvalidSummaryException extends RuntimeException {

    public InvalidSummaryException(String message) {
        super(message);
    }

    public InvalidSummaryException(String message, Throwable cause) {
        super(message, cause);
    }
}
