package com.codelabr.chatserver.exception;

import org.springframework.http.HttpStatus;

public class AccessDeniedException extends ChatException {

    public AccessDeniedException(String message) {
        super(HttpStatus.FORBIDDEN, "ACCESS_DENIED", message);
    }

    public AccessDeniedException(String errorCode, String message) {
        super(HttpStatus.FORBIDDEN, errorCode, message);
    }
}
