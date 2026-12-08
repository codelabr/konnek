package com.codelabr.chatserver.exception;

import org.springframework.http.HttpStatus;

public class BadRequestException extends ChatException {

    public BadRequestException(String message) {
        super(HttpStatus.BAD_REQUEST, "BAD_REQUEST", message);
    }

    public BadRequestException(String errorCode, String message) {
        super(HttpStatus.BAD_REQUEST, errorCode, message);
    }
}
