package com.codelabr.chatserver.exception;

import org.springframework.http.HttpStatus;

public class ConflictException extends ChatException {

    public ConflictException(String message) {
        super(HttpStatus.CONFLICT, "CONFLICT", message);
    }

    public ConflictException(String errorCode, String message) {
        super(HttpStatus.CONFLICT, errorCode, message);
    }
}
