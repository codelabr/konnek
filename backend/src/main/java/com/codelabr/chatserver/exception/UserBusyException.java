package com.codelabr.chatserver.exception;

import org.springframework.http.HttpStatus;

public class UserBusyException extends ChatException {

    public UserBusyException(String message) {
        super(HttpStatus.CONFLICT, "USER_BUSY", message);
    }
}
