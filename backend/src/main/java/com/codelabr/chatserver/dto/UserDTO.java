package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.User;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Set;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserDTO {
    private Long id;
    private String keycloakId;
    private String username;
    private String displayName;
    private String nickname; // Custom nickname set by the viewing user (only populated in context)
    private String phone;
    private String email;
    private String avatarUrl;
    private Integer avatarPositionX;
    private Integer avatarPositionY;
    private Double avatarZoom;
    private String coverPhotoUrl;
    private Integer coverPositionY;
    private LocalDate dateOfBirth;
    private User.Gender gender;
    private User.UserStatus status;
    private Boolean enabled;
    private Instant lastSeen;
    private Set<User.UserRole> roles;
    private String language;

    public static UserDTO fromEntity(User user) {
        return fromEntity(user, true); // Default: show real status
    }

    /**
     * Create UserDTO from User entity with optional status masking.
     *
     * @param user The user entity
     * @param showOnlineStatus If false, the status will be masked as OFFLINE
     */
    public static UserDTO fromEntity(User user, boolean showOnlineStatus) {
        User.UserStatus effectiveStatus = user.getStatus();
        Instant effectiveLastSeen = user.getLastSeen();

        // If user has hidden their online status, always show as OFFLINE
        if (!showOnlineStatus && effectiveStatus != User.UserStatus.OFFLINE) {
            effectiveStatus = User.UserStatus.OFFLINE;
            // Don't reveal accurate lastSeen when hiding online status
            effectiveLastSeen = null;
        }

        return UserDTO.builder()
                .id(user.getId())
                .keycloakId(user.getKeycloakId())
                .username(user.getUsername())
                .displayName(user.getDisplayName())
                .phone(user.getPhone())
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .avatarPositionX(user.getAvatarPositionX())
                .avatarPositionY(user.getAvatarPositionY())
                .avatarZoom(user.getAvatarZoom())
                .coverPhotoUrl(user.getCoverPhotoUrl())
                .coverPositionY(user.getCoverPositionY())
                .dateOfBirth(user.getDateOfBirth())
                .gender(user.getGender())
                .status(effectiveStatus)
                .enabled(user.getEnabled())
                .lastSeen(effectiveLastSeen)
                .roles(user.getRoles())
                .language(user.getLanguage())
                .build();
    }

    /**
     * Remove contact details and account internals before showing this user to someone who is not
     * themselves, a friend or a room-mate (see UserVisibilityService).
     */
    public UserDTO withoutPrivateFields() {
        this.phone = null;
        this.email = null;
        this.dateOfBirth = null;
        this.enabled = null;
        this.language = null;
        return this;
    }

}
