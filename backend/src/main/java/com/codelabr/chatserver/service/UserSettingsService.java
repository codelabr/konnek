package com.codelabr.chatserver.service;

import com.codelabr.chatserver.util.SupportedLanguages;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.domain.UserSettings;
import com.codelabr.chatserver.dto.UserSettingsDTO;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserSettingsService {

    private final UserSettingsRepository userSettingsRepository;
    private final UserService userService;
    private final PresenceService presenceService;
    private final RoomRepository roomRepository;

    // Use setter injection with @Lazy to break potential circular dependency
    private SimpMessagingTemplate messagingTemplate;

    @Lazy
    @org.springframework.beans.factory.annotation.Autowired
    public void setMessagingTemplate(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    /**
     * Get user settings by keycloakId.
     * Returns default settings if none exist.
     */
    @Transactional(readOnly = true)
    public UserSettingsDTO getSettings(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        UserSettings settings = userSettingsRepository.findByUserId(user.getId()).orElse(null);
        return UserSettingsDTO.fromEntity(settings, user.getLanguage());
    }

    /**
     * Update user settings.
     * Creates settings entity if it doesn't exist.
     * If showOnlineStatus changes, broadcasts presence update to all contacts.
     */
    @Transactional
    public UserSettingsDTO updateSettings(String keycloakId, UserSettingsDTO dto) {
        User user = userService.findByKeycloakId(keycloakId);

        // Get or create settings
        UserSettings settings = userSettingsRepository.findByUserId(user.getId())
                .orElseGet(() -> {
                    UserSettings newSettings = UserSettings.builder()
                            .user(user)
                            .build();
                    return userSettingsRepository.save(newSettings);
                });

        // Track if showOnlineStatus is changing
        Boolean oldShowOnlineStatus = settings.getShowOnlineStatus();
        Boolean newShowOnlineStatus = dto.getShowOnlineStatus();
        boolean showOnlineStatusChanged = newShowOnlineStatus != null &&
                !newShowOnlineStatus.equals(oldShowOnlineStatus);

        // Track if allowStrangersToCall is changing
        Boolean oldAllowStrangersToCall = settings.getAllowStrangersToCall();
        Boolean newAllowStrangersToCall = dto.getAllowStrangersToCall();
        boolean allowStrangersToCallChanged = newAllowStrangersToCall != null &&
                !newAllowStrangersToCall.equals(oldAllowStrangersToCall);

        // Apply DTO values to entity
        dto.applyToEntity(settings);

        // Handle language separately (stored in User entity)
        if (SupportedLanguages.isSupported(dto.getLanguage())) {
            user.setLanguage(dto.getLanguage());
        }

        UserSettings saved = userSettingsRepository.save(settings);
        log.info("Updated settings for user: {}", user.getUsername());

        // If showOnlineStatus changed, broadcast presence update to all contacts
        if (showOnlineStatusChanged) {
            log.info("showOnlineStatus changed from {} to {} for user {}, broadcasting presence update",
                    oldShowOnlineStatus, newShowOnlineStatus, user.getUsername());
            presenceService.onShowOnlineStatusChanged(keycloakId, newShowOnlineStatus);
        }

        // If allowStrangersToCall changed, broadcast to all DIRECT room partners
        if (allowStrangersToCallChanged) {
            log.info("allowStrangersToCall changed from {} to {} for user {}, broadcasting to contacts",
                    oldAllowStrangersToCall, newAllowStrangersToCall, user.getUsername());
            broadcastCallSettingsChange(user);
        }

        return UserSettingsDTO.fromEntity(saved, user.getLanguage());
    }

    /**
     * Reset user settings to defaults.
     * If showOnlineStatus was false before reset, broadcasts presence update.
     */
    @Transactional
    public UserSettingsDTO resetSettings(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);

        // Check if showOnlineStatus was false before reset
        Boolean wasShowOnlineStatusHidden = userSettingsRepository.findByUserId(user.getId())
                .map(settings -> !Boolean.TRUE.equals(settings.getShowOnlineStatus()))
                .orElse(false);

        // Delete existing settings if any
        userSettingsRepository.findByUserId(user.getId())
                .ifPresent(userSettingsRepository::delete);

        // Reset language to default
        user.setLanguage(SupportedLanguages.DEFAULT);

        log.info("Reset settings to defaults for user: {}", user.getUsername());

        // If showOnlineStatus was hidden, now it's back to default (true), broadcast real status
        if (wasShowOnlineStatusHidden) {
            log.info("showOnlineStatus was hidden, now reset to true, broadcasting real status for user {}",
                    user.getUsername());
            presenceService.onShowOnlineStatusChanged(keycloakId, true);
        }

        // Return defaults
        return UserSettingsDTO.getDefaults(user.getLanguage());
    }

    /**
     * Broadcast call settings change to all users in DIRECT rooms with this user.
     * This allows the frontend to re-check call eligibility.
     */
    private void broadcastCallSettingsChange(User user) {
        // Get all rooms where this user is a participant
        List<Room> rooms = roomRepository.findActiveRoomsByUserId(user.getId());

        // Filter DIRECT rooms and collect other participants' keycloak IDs
        Set<String> partnerKeycloakIds = rooms.stream()
                .filter(r -> r.getType() == Room.RoomType.DIRECT)
                .flatMap(r -> r.getParticipants().stream())
                .filter(p -> !p.getId().equals(user.getId()))
                .map(User::getKeycloakId)
                .filter(keycloakId -> keycloakId != null)
                .collect(Collectors.toSet());

        if (partnerKeycloakIds.isEmpty()) {
            log.debug("No DIRECT room partners to notify for user {}", user.getUsername());
            return;
        }

        // Prepare the message
        Map<String, Object> data = new HashMap<>();
        data.put("userId", user.getId());
        data.put("settingChanged", "allowStrangersToCall");

        WebSocketMessage message = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.USER_SETTINGS_UPDATED)
                .timestamp(Instant.now())
                .data(data)
                .build();

        // Send to each partner
        for (String partnerKeycloakId : partnerKeycloakIds) {
            messagingTemplate.convertAndSendToUser(
                    partnerKeycloakId,
                    "/queue/notifications",
                    message
            );
            log.debug("Sent USER_SETTINGS_UPDATED to user with keycloakId: {}", partnerKeycloakId);
        }

        log.info("Broadcast USER_SETTINGS_UPDATED to {} users", partnerKeycloakIds.size());
    }
}
