package com.codelabr.chatserver.service;

import com.codelabr.chatserver.dto.IntegrationSettingsDTO;
import com.codelabr.chatserver.summary.LlmClient;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SettingsServiceLlmStatusTest {

    @Test
    void reportsEveryLlmStatusInTheIntegrationVocabulary() {
        assertThat(SettingsService.llmStatus(LlmClient.Status.CONNECTED)).isEqualTo(IntegrationSettingsDTO.STATUS_CONNECTED);
        assertThat(SettingsService.llmStatus(LlmClient.Status.UNREACHABLE)).isEqualTo(IntegrationSettingsDTO.STATUS_UNREACHABLE);
        assertThat(SettingsService.llmStatus(LlmClient.Status.NOT_CONFIGURED))
                .isEqualTo(IntegrationSettingsDTO.STATUS_NOT_CONFIGURED);
        assertThat(SettingsService.llmStatus(LlmClient.Status.MODEL_MISSING))
                .isEqualTo(IntegrationSettingsDTO.STATUS_MODEL_MISSING);
    }
}
