package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.util.SupportedLanguages;
import com.codelabr.chatserver.domain.UserSettings;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserSettingsDTO {

    // ===== Notifications =====
    private Boolean desktopNotifications;
    private Boolean notificationSounds;
    private Boolean showMessagePreview;
    private Integer notificationDelaySeconds;
    private Integer notificationDisplaySeconds;

    // ===== Chat =====
    private Boolean emoticonConversion;
    private Boolean enterKeySends;
    private Boolean showLinkPreviews;

    // ===== Privacy =====
    private Boolean showOnlineStatus;
    private Boolean sendReadReceipts;
    private Boolean showTypingIndicator;

    // ===== Media =====
    private UserSettings.ImageQuality imageSendQuality;
    private UserSettings.AutoDownload autoDownloadMedia;
    private UserSettings.AudioQuality audioRecordingQuality;
    private Integer maxAudioDurationMinutes;

    // ===== Appearance =====
    private Boolean emojiAnimations;

    // ===== Calls =====
    private Boolean allowStrangersToCall;
    private Integer callTimeoutSeconds;
    private UserSettings.VideoResolution videoResolution;
    private Boolean bandwidthAdaptation;
    private Boolean dataSaverMode;
    private Boolean shareAudioOnScreenShare;
    private Integer reconnectTimeoutSeconds;

    // ===== Summaries =====
    private Boolean summaryEnabled;
    private Boolean summaryDirect;
    private Boolean summaryGroup;
    private Boolean summaryChannel;

    // ===== Language (from User entity) =====
    private String language;

    public static UserSettingsDTO fromEntity(UserSettings settings, String language) {
        if (settings == null) {
            // Return defaults if no settings exist
            return getDefaults(language);
        }

        return UserSettingsDTO.builder()
                // Notifications
                .desktopNotifications(settings.getDesktopNotifications())
                .notificationSounds(settings.getNotificationSounds())
                .showMessagePreview(settings.getShowMessagePreview())
                .notificationDelaySeconds(settings.getNotificationDelaySeconds())
                .notificationDisplaySeconds(settings.getNotificationDisplaySeconds())
                // Chat
                .emoticonConversion(settings.getEmoticonConversion())
                .enterKeySends(settings.getEnterKeySends())
                .showLinkPreviews(settings.getShowLinkPreviews())
                // Privacy
                .showOnlineStatus(settings.getShowOnlineStatus())
                .sendReadReceipts(settings.getSendReadReceipts())
                .showTypingIndicator(settings.getShowTypingIndicator())
                // Media
                .imageSendQuality(settings.getImageSendQuality())
                .autoDownloadMedia(settings.getAutoDownloadMedia())
                .audioRecordingQuality(settings.getAudioRecordingQuality())
                .maxAudioDurationMinutes(settings.getMaxAudioDurationMinutes())
                // Appearance
                .emojiAnimations(settings.getEmojiAnimations())
                // Calls
                .allowStrangersToCall(settings.getAllowStrangersToCall())
                .callTimeoutSeconds(settings.getCallTimeoutSeconds())
                .videoResolution(settings.getVideoResolution())
                .bandwidthAdaptation(settings.getBandwidthAdaptation())
                .dataSaverMode(settings.getDataSaverMode())
                .shareAudioOnScreenShare(settings.getShareAudioOnScreenShare())
                .reconnectTimeoutSeconds(settings.getReconnectTimeoutSeconds())
                // Summaries
                .summaryEnabled(settings.getSummaryEnabled())
                .summaryDirect(settings.getSummaryDirect())
                .summaryGroup(settings.getSummaryGroup())
                .summaryChannel(settings.getSummaryChannel())
                // Language
                .language(language)
                .build();
    }

    public static UserSettingsDTO getDefaults(String language) {
        return UserSettingsDTO.builder()
                // Notifications
                .desktopNotifications(true)
                .notificationSounds(true)
                .showMessagePreview(true)
                .notificationDelaySeconds(3)
                .notificationDisplaySeconds(5)
                // Chat
                .emoticonConversion(true)
                .enterKeySends(true)
                .showLinkPreviews(true)
                // Privacy
                .showOnlineStatus(true)
                .sendReadReceipts(true)
                .showTypingIndicator(true)
                // Media
                .imageSendQuality(UserSettings.ImageQuality.STANDARD)
                .autoDownloadMedia(UserSettings.AutoDownload.ALWAYS)
                .audioRecordingQuality(UserSettings.AudioQuality.STANDARD)
                .maxAudioDurationMinutes(5)
                // Appearance
                .emojiAnimations(true)
                // Calls
                .allowStrangersToCall(true)
                .callTimeoutSeconds(30)
                .videoResolution(UserSettings.VideoResolution.HD_720P)
                .bandwidthAdaptation(true)
                .dataSaverMode(false)
                .shareAudioOnScreenShare(false)
                .reconnectTimeoutSeconds(30)
                // Summaries
                .summaryEnabled(false)
                .summaryDirect(true)
                .summaryGroup(true)
                .summaryChannel(true)
                // Language
                .language(SupportedLanguages.orDefault(language))
                .build();
    }

    public void applyToEntity(UserSettings settings) {
        if (desktopNotifications != null) settings.setDesktopNotifications(desktopNotifications);
        if (notificationSounds != null) settings.setNotificationSounds(notificationSounds);
        if (showMessagePreview != null) settings.setShowMessagePreview(showMessagePreview);
        if (notificationDelaySeconds != null) settings.setNotificationDelaySeconds(notificationDelaySeconds);
        if (notificationDisplaySeconds != null) settings.setNotificationDisplaySeconds(notificationDisplaySeconds);
        if (emoticonConversion != null) settings.setEmoticonConversion(emoticonConversion);
        if (enterKeySends != null) settings.setEnterKeySends(enterKeySends);
        if (showLinkPreviews != null) settings.setShowLinkPreviews(showLinkPreviews);
        if (showOnlineStatus != null) settings.setShowOnlineStatus(showOnlineStatus);
        if (sendReadReceipts != null) settings.setSendReadReceipts(sendReadReceipts);
        if (showTypingIndicator != null) settings.setShowTypingIndicator(showTypingIndicator);
        if (imageSendQuality != null) settings.setImageSendQuality(imageSendQuality);
        if (autoDownloadMedia != null) settings.setAutoDownloadMedia(autoDownloadMedia);
        if (audioRecordingQuality != null) settings.setAudioRecordingQuality(audioRecordingQuality);
        if (maxAudioDurationMinutes != null) settings.setMaxAudioDurationMinutes(maxAudioDurationMinutes);
        if (emojiAnimations != null) settings.setEmojiAnimations(emojiAnimations);
        // Calls
        if (allowStrangersToCall != null) settings.setAllowStrangersToCall(allowStrangersToCall);
        if (callTimeoutSeconds != null) settings.setCallTimeoutSeconds(callTimeoutSeconds);
        if (videoResolution != null) settings.setVideoResolution(videoResolution);
        if (bandwidthAdaptation != null) settings.setBandwidthAdaptation(bandwidthAdaptation);
        if (dataSaverMode != null) settings.setDataSaverMode(dataSaverMode);
        if (shareAudioOnScreenShare != null) settings.setShareAudioOnScreenShare(shareAudioOnScreenShare);
        if (reconnectTimeoutSeconds != null) settings.setReconnectTimeoutSeconds(reconnectTimeoutSeconds);
        // Summaries
        if (summaryEnabled != null) settings.setSummaryEnabled(summaryEnabled);
        if (summaryDirect != null) settings.setSummaryDirect(summaryDirect);
        if (summaryGroup != null) settings.setSummaryGroup(summaryGroup);
        if (summaryChannel != null) settings.setSummaryChannel(summaryChannel);
    }
}
