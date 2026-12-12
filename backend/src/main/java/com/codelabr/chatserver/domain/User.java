package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "users", indexes = {
    @Index(name = "idx_user_keycloak_id", columnList = "keycloakId"),
    @Index(name = "idx_user_username", columnList = "username")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User extends BaseEntity {

    @Column(nullable = false, unique = true)
    private String keycloakId;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false)
    private String displayName;

    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean isDisplayNameCustom = false; // True if user has manually set their display name

    private String phone;

    private String email;

    private String avatarUrl;

    @Column(columnDefinition = "INTEGER DEFAULT 50")
    @Builder.Default
    private Integer avatarPositionX = 50; // Horizontal position percentage (0-100), 50 = center

    @Column(columnDefinition = "INTEGER DEFAULT 50")
    @Builder.Default
    private Integer avatarPositionY = 50; // Vertical position percentage (0-100), 50 = center

    @Column(columnDefinition = "DOUBLE DEFAULT 1.0")
    @Builder.Default
    private Double avatarZoom = 1.0; // Zoom level (1.0-3.0), 1.0 = no zoom

    private String coverPhotoUrl;

    @Column(columnDefinition = "INTEGER DEFAULT 50")
    @Builder.Default
    private Integer coverPositionY = 50; // Vertical position percentage (0-100), 50 = center

    private LocalDate dateOfBirth;

    @Enumerated(EnumType.STRING)
    private Gender gender;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private UserStatus status = UserStatus.OFFLINE;

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean enabled = true;

    private Instant lastSeen;

    @Column(length = 5)
    private String language; // SupportedLanguages.CODES

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "user_roles", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "role")
    @Enumerated(EnumType.STRING)
    @Builder.Default
    private Set<UserRole> roles = new HashSet<>();

    @ManyToMany(mappedBy = "participants")
    @Builder.Default
    private Set<Room> rooms = new HashSet<>();

    public enum UserStatus {
        ONLINE, OFFLINE, AWAY
    }

    public enum UserRole {
        KONNEK_USER, KONNEK_ADMIN, KONNEK_MODERATOR
    }

    public enum Gender {
        MALE, FEMALE, OTHER
    }
}
