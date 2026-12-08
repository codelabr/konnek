package com.codelabr.chatserver.dto;

import java.time.Instant;

/**
 * One row of the admin room table. {@code displayName} is the stored name for groups and channels and
 * "First ↔ Second" (participants' display names) for direct rooms, whose stored name is not meaningful.
 */
public record AdminRoomDTO(
        Long id,
        String type,
        String name,
        String displayName,
        String description,
        String avatarUrl,
        long memberCount,
        long messageCount,
        Instant lastMessageAt,
        Instant createdAt,
        AdminRoomUserDTO createdBy,
        boolean isArchived,
        boolean isPublic) {
}
