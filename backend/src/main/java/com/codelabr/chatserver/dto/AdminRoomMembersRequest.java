package com.codelabr.chatserver.dto;

import java.util.Set;

/** Users an admin adds to a group or channel. */
public record AdminRoomMembersRequest(Set<Long> userIds) {
}
