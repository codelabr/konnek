package com.codelabr.chatserver.dto;

/** Admin rename / description change of a group or channel; a null field is left unchanged. */
public record AdminRoomUpdateRequest(String name, String description) {
}
