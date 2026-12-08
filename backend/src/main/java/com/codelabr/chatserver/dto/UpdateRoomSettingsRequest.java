package com.codelabr.chatserver.dto;

import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateRoomSettingsRequest {
    private Boolean isPinned;
    private Long classificationId; // null to clear classification
    private Boolean isManuallyUnread;
    private Boolean isMuted;
    private Boolean isDeleted;
}
