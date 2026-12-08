package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.UserRoomSettings;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserRoomSettingsDTO {
    private Long id;
    private Long roomId;
    private Boolean isPinned;
    private Instant pinnedAt;
    private UserClassificationDTO classification;
    private Boolean isManuallyUnread;
    private Boolean isMuted;
    private Instant mutedAt;
    private Boolean isDeleted;
    private Instant deletedAt;
    private Long historyDeletedAtMessageId;
    private Instant historyDeletedAt;
    private Instant createdAt;
    private Instant updatedAt;

    public static UserRoomSettingsDTO fromEntity(UserRoomSettings settings) {
        if (settings == null) return null;
        return UserRoomSettingsDTO.builder()
                .id(settings.getId())
                .roomId(settings.getRoom().getId())
                .isPinned(settings.getIsPinned())
                .pinnedAt(settings.getPinnedAt())
                .classification(settings.getClassification() != null
                    ? UserClassificationDTO.fromEntity(settings.getClassification())
                    : null)
                .isManuallyUnread(settings.getIsManuallyUnread())
                .isMuted(settings.getIsMuted())
                .mutedAt(settings.getMutedAt())
                .isDeleted(settings.getIsDeleted())
                .deletedAt(settings.getDeletedAt())
                .historyDeletedAtMessageId(settings.getHistoryDeletedAtMessageId())
                .historyDeletedAt(settings.getHistoryDeletedAt())
                .createdAt(settings.getCreatedAt())
                .updatedAt(settings.getUpdatedAt())
                .build();
    }
}
