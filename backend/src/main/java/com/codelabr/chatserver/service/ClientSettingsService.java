package com.codelabr.chatserver.service;

import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.summary.SummaryProperties;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import com.codelabr.chatserver.websocket.web.WebSocketAuthInterceptor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The server settings the web apps apply in the browser ({@code GET /api/settings/client}), and the
 * {@code SETTINGS_UPDATED} broadcast on {@code /topic/settings} that carries the same object to open clients after
 * an admin saves the server settings. Fallbacks match the defaults seeded by {@link SettingsService}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ClientSettingsService {

    static final String DEFAULT_SERVER_NAME = "Konnek";
    static final int DEFAULT_MAX_MESSAGE_LENGTH = 5000;
    static final int DEFAULT_MAX_ROOM_MEMBERS = 1000;
    static final int DEFAULT_MAX_ROOMS_PER_USER = 100;
    private static final double BYTES_PER_MB = 1024.0 * 1024.0;

    private final SettingsService settingsService;
    private final MediaService mediaService;
    private final SimpMessagingTemplate messagingTemplate;
    private final SummaryProperties summaryProperties;

    public Map<String, Object> getClientSettings() {
        ServerSettingsDTO settings = settingsService.getServerSettings();
        long maxUploadBytes = mediaService.maxUploadBytes();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("serverName", settings.getServerName() != null && !settings.getServerName().isBlank()
                ? settings.getServerName() : DEFAULT_SERVER_NAME);
        result.put("messageEditTimeLimitMinutes", positiveOr(settings.getMessageEditTimeLimitMinutes(),
                SettingsService.DEFAULT_TIME_LIMIT_MINUTES));
        result.put("messageWithdrawTimeLimitMinutes", positiveOr(settings.getMessageWithdrawTimeLimitMinutes(),
                SettingsService.DEFAULT_TIME_LIMIT_MINUTES));
        result.put("maxMessageLength", positiveOr(settings.getMaxMessageLength(), DEFAULT_MAX_MESSAGE_LENGTH));
        // Effective per-file limit (stricter of the admin value and the multipart limit), used for every upload
        result.put("maxFileUploadSizeBytes", maxUploadBytes);
        result.put("maxFileUploadSizeMB", maxUploadBytes / BYTES_PER_MB);
        result.put("maxRoomMembers", positiveOr(settings.getMaxRoomMembers(), DEFAULT_MAX_ROOM_MEMBERS));
        result.put("maxRoomsPerUser", positiveOr(settings.getMaxRoomsPerUser(), DEFAULT_MAX_ROOMS_PER_USER));
        // Room summaries need both the admin switch and a configured LLM
        result.put("summariesAvailable", Boolean.TRUE.equals(settings.getSummaryEnabled())
                && summaryProperties.isLlmConfigured());
        return result;
    }

    /** Pushes the current client settings to every connected client; failures are logged, the save stands. */
    public void broadcastUpdate() {
        try {
            messagingTemplate.convertAndSend(WebSocketAuthInterceptor.SETTINGS_TOPIC, WebSocketMessage.builder()
                    .type(WebSocketMessage.MessageType.SETTINGS_UPDATED)
                    .timestamp(Instant.now())
                    .data(getClientSettings())
                    .build());
        } catch (RuntimeException e) {
            log.warn("[Settings] Could not broadcast the settings update: {}", e.getMessage());
        }
    }

    private static int positiveOr(Integer value, int fallback) {
        return value != null && value > 0 ? value : fallback;
    }
}
