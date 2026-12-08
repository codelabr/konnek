package com.codelabr.chatserver.dto;

/** A user as shown in the admin room table and detail: a room's creator or participant. */
public record AdminRoomUserDTO(Long id, String username, String displayName, String avatarUrl, String status,
                               boolean isCreator) {
}
