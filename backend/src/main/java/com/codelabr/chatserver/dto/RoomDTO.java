package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Room;
import lombok.*;

import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoomDTO {
    private Long id;
    private String name;
    private Room.RoomType type;
    private String avatarUrl;
    private Integer avatarPositionX;
    private Integer avatarPositionY;
    private Double avatarZoom;
    private String description;
    private Boolean isEncrypted;
    private Boolean isArchived;
    private Boolean isPublic;
    /** Room summaries are turned off for this room (per-room switch). */
    private Boolean summariesDisabled;
    private String fontStyle;
    private UserDTO createdBy;
    private List<UserDTO> participants;
    private Instant createdAt;
    private Instant updatedAt;
    private LastMessageDTO lastMessage;
    private Integer unreadCount;

    // User-specific settings (populated when fetching rooms)
    private Boolean isPinned;
    private Instant pinnedAt;
    private Boolean isMuted;
    private Instant mutedAt;
    private UserClassificationDTO classification;
    private Boolean isManuallyUnread;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LastMessageDTO {
        private Long id;
        private String content;
        private String sender;
        private Long senderId;
        private String type;
        private Instant timestamp;
    }

    public static RoomDTO fromEntity(Room room) {
        return RoomDTO.builder()
                .id(room.getId())
                .name(room.getName())
                .type(room.getType())
                .avatarUrl(room.getAvatarUrl())
                .avatarPositionX(room.getAvatarPositionX())
                .avatarPositionY(room.getAvatarPositionY())
                .avatarZoom(room.getAvatarZoom())
                .description(room.getDescription())
                .isEncrypted(room.getIsEncrypted())
                .isArchived(room.getIsArchived())
                .isPublic(room.getIsPublic())
                .summariesDisabled(Boolean.TRUE.equals(room.getSummariesDisabled()))
                .fontStyle(room.getFontStyle())
                .createdBy(UserDTO.fromEntity(room.getCreatedBy()))
                .participants(room.getParticipants().stream()
                        .map(UserDTO::fromEntity)
                        .collect(Collectors.toList()))
                .createdAt(room.getCreatedAt())
                .updatedAt(room.getUpdatedAt())
                .build();
    }

}
