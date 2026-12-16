package com.codelabr.chatserver.service;

import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.summary.SummaryProperties;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ClientSettingsServiceSummaryTest {

    private final SettingsService settingsService = mock(SettingsService.class);
    private final MediaService mediaService = mock(MediaService.class);
    private final SummaryProperties summaryProperties = mock(SummaryProperties.class);
    private final ClientSettingsService service = new ClientSettingsService(settingsService, mediaService,
            mock(SimpMessagingTemplate.class), summaryProperties);

    @Test
    void summariesAreUnavailableWhileTheAdminSwitchIsOff() {
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder().summaryEnabled(false).build());
        when(summaryProperties.isLlmConfigured()).thenReturn(true);

        assertThat(service.getClientSettings()).containsEntry("summariesAvailable", false);
    }

    @Test
    void summariesAreUnavailableWithoutAnLlm() {
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder().summaryEnabled(true).build());
        when(summaryProperties.isLlmConfigured()).thenReturn(false);

        assertThat(service.getClientSettings()).containsEntry("summariesAvailable", false);
    }

    @Test
    void summariesAreAvailableWhenSwitchedOnAndAnLlmIsConfigured() {
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder().summaryEnabled(true).build());
        when(summaryProperties.isLlmConfigured()).thenReturn(true);

        assertThat(service.getClientSettings()).containsEntry("summariesAvailable", true);
    }
}
