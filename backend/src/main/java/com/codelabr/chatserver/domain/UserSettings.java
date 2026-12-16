package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "user_settings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserSettings extends BaseEntity {

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    // ===== Notifications =====
    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean desktopNotifications = true;

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean notificationSounds = true;

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean showMessagePreview = true;

    @Column(columnDefinition = "INTEGER DEFAULT 3")
    @Builder.Default
    private Integer notificationDelaySeconds = 3; // 0 (instant), 1, 2, 3, 5

    @Column(columnDefinition = "INTEGER DEFAULT 5")
    @Builder.Default
    private Integer notificationDisplaySeconds = 5; // 3, 5, 10, 15, 30

    // ===== Chat =====
    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean emoticonConversion = true; // Convert :) to emoji

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean enterKeySends = true; // Enter sends message (false = Shift+Enter)

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean showLinkPreviews = true;

    // ===== Privacy =====
    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean showOnlineStatus = true;

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean sendReadReceipts = true;

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean showTypingIndicator = true;

    // ===== Media =====
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    @Builder.Default
    private ImageQuality imageSendQuality = ImageQuality.STANDARD;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    @Builder.Default
    private AutoDownload autoDownloadMedia = AutoDownload.ALWAYS;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    @Builder.Default
    private AudioQuality audioRecordingQuality = AudioQuality.STANDARD;

    @Column(columnDefinition = "INTEGER DEFAULT 5")
    @Builder.Default
    private Integer maxAudioDurationMinutes = 5; // 1, 3, 5, or 10

    // ===== Appearance (synced) =====
    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean emojiAnimations = true;

    // ===== Calls =====
    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean allowStrangersToCall = true; // Allow non-friends to call this user

    @Column(columnDefinition = "INTEGER DEFAULT 30")
    @Builder.Default
    private Integer callTimeoutSeconds = 30; // How long to wait before a call is considered missed

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    @Builder.Default
    private VideoResolution videoResolution = VideoResolution.HD_720P;

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean bandwidthAdaptation = true; // Automatically adjust quality based on network

    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean dataSaverMode = false; // Reduce data usage during calls

    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean shareAudioOnScreenShare = false; // Include system audio when sharing screen

    @Column(columnDefinition = "INTEGER DEFAULT 30")
    @Builder.Default
    private Integer reconnectTimeoutSeconds = 30; // How long to wait for reconnection

    // ===== Summaries =====
    /** Room summaries by the local LLM; off until the user turns them on. */
    @Column(columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean summaryEnabled = false;

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean summaryDirect = true; // Direct messages

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean summaryGroup = true; // Private groups

    @Column(columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean summaryChannel = true; // Joined public channels

    // ===== Enums =====
    public enum ImageQuality {
        ORIGINAL, STANDARD
    }

    public enum AutoDownload {
        ALWAYS, WIFI_ONLY, NEVER
    }

    public enum AudioQuality {
        STANDARD, HIGH
    }

    public enum VideoResolution {
        SD_360P, HD_720P, FHD_1080P
    }
}
