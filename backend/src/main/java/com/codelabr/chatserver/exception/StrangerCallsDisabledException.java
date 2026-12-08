package com.codelabr.chatserver.exception;

import org.springframework.http.HttpStatus;

public class StrangerCallsDisabledException extends ChatException {

    public StrangerCallsDisabledException(String message) {
        super(HttpStatus.FORBIDDEN, "STRANGER_CALLS_DISABLED", message);
    }
}
