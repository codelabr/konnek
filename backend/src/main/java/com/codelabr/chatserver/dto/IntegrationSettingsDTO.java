package com.codelabr.chatserver.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Read-only view of the external services this backend uses. Values come from the environment configuration;
 * each {@code status} is the result of a live connection test made while building the response.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class IntegrationSettingsDTO {

    public static final String STATUS_CONNECTED = "Connected";
    public static final String STATUS_UNREACHABLE = "Unreachable";
    public static final String STATUS_NOT_CONFIGURED = "Not configured";
    /** The LLM answers but does not serve the configured model (not pulled yet). */
    public static final String STATUS_MODEL_MISSING = "Model missing";

    private KeycloakSettings keycloak;
    private LiveKitSettings livekit;
    private StorageSettings storage;
    private RedisSettings redis;
    private LlmSettings llm;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class KeycloakSettings {
        private String realm;
        private String clientId;
        private String issuerUri;
        private String jwkSetUri;
        private String status;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LiveKitSettings {
        private String apiKey;
        private String wsUrl;
        private String status;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StorageSettings {
        private String endpoint;
        private String bucketName;
        private String region;
        private Long globalLimitBytes;
        private Integer warningThresholdPercent;
        private Integer criticalThresholdPercent;
        private Long currentUsageBytes;
        private String status;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RedisSettings {
        private String host;
        private Integer port;
        private String status;
    }

    /** The room summary LLM (OpenAI-compatible endpoint); the API key is never returned. */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LlmSettings {
        private String baseUrl;
        private String model;
        private String status;
    }
}
