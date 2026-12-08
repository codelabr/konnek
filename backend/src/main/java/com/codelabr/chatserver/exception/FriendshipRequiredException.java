package com.codelabr.chatserver.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class FriendshipRequiredException extends ChatException {

    private final Long targetUserId;

    public FriendshipRequiredException(String message, Long targetUserId) {
        super(HttpStatus.FORBIDDEN, "FRIENDSHIP_REQUIRED", message);
        this.targetUserId = targetUserId;
    }
}
