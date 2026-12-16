package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.ServerConfiguration;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SettingsServiceSummaryTest {

    @Test
    void newConfigurationStartsWithSummariesOffAndTheDocumentedDefaults() {
        ServerConfiguration config = ServerConfiguration.builder().build();

        assertThat(config.getSummaryEnabled()).isFalse();
        assertThat(config.getSummaryIntervalMinutes()).isEqualTo(30);
        assertThat(config.getSummaryMinNewMessages()).isEqualTo(10);
        assertThat(config.getSummaryManualMinNewMessages()).isEqualTo(3);
        assertThat(config.getSummaryMaxMessagesPerSegment()).isEqualTo(300);
        assertThat(config.getSummaryMaxRoomsPerRun()).isEqualTo(50);
        assertThat(config.getSummaryLanguage()).isEqualTo("en");
        assertThat(config.getSummaryManualPerHour()).isEqualTo(5);
        assertThat(config.getSummaryManualPerDay()).isEqualTo(20);
        assertThat(config.getSummaryRoomCooldownMinutes()).isEqualTo(5);
        assertThat(config.getSummaryMaxQueuedManual()).isEqualTo(20);
        assertThat(config.getSummaryRetentionDays()).isEqualTo(30);
    }

    @Test
    void updateAppliesGivenSummaryFieldsAndKeepsTheOthers() {
        ServerConfiguration config = ServerConfiguration.builder().build();
        ServerSettingsDTO update = ServerSettingsDTO.builder()
                .summaryEnabled(true)
                .summaryIntervalMinutes(60)
                .summaryLanguage("vi")
                .build();

        SettingsService.applySummarySettings(config, update);

        assertThat(config.getSummaryEnabled()).isTrue();
        assertThat(config.getSummaryIntervalMinutes()).isEqualTo(60);
        assertThat(config.getSummaryLanguage()).isEqualTo("vi");
        assertThat(config.getSummaryMinNewMessages()).isEqualTo(10);
        assertThat(config.getSummaryManualPerHour()).isEqualTo(5);
    }

    @Test
    void settingsDtoCarriesEverySummaryField() {
        ServerConfiguration config = ServerConfiguration.builder()
                .summaryEnabled(true)
                .summaryRetentionDays(7)
                .summaryMaxQueuedManual(9)
                .build();
        ServerSettingsDTO.ServerSettingsDTOBuilder builder = ServerSettingsDTO.builder();

        ServerSettingsDTO dto = SettingsService.withSummarySettings(builder, config).build();

        assertThat(dto.getSummaryEnabled()).isTrue();
        assertThat(dto.getSummaryIntervalMinutes()).isEqualTo(30);
        assertThat(dto.getSummaryRetentionDays()).isEqualTo(7);
        assertThat(dto.getSummaryMaxQueuedManual()).isEqualTo(9);
        assertThat(dto.getSummaryLanguage()).isEqualTo("en");
    }
}
