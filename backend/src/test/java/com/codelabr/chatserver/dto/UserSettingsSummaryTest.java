package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.UserSettings;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class UserSettingsSummaryTest {

    @Test
    void summariesAreOffByDefaultWithEveryRoomTypeIncluded() {
        UserSettingsDTO defaults = UserSettingsDTO.getDefaults("en");
        assertThat(defaults.getSummaryEnabled()).isFalse();
        assertThat(defaults.getSummaryDirect()).isTrue();
        assertThat(defaults.getSummaryGroup()).isTrue();
        assertThat(defaults.getSummaryChannel()).isTrue();

        UserSettings entity = UserSettings.builder().build();
        assertThat(entity.getSummaryEnabled()).isFalse();
        assertThat(entity.getSummaryDirect()).isTrue();
        assertThat(entity.getSummaryGroup()).isTrue();
        assertThat(entity.getSummaryChannel()).isTrue();
    }

    @Test
    void aPartialUpdateChangesOnlyTheGivenSummaryFields() {
        UserSettings entity = UserSettings.builder().build();

        UserSettingsDTO.builder().summaryEnabled(true).summaryChannel(false).build().applyToEntity(entity);

        assertThat(entity.getSummaryEnabled()).isTrue();
        assertThat(entity.getSummaryDirect()).isTrue();
        assertThat(entity.getSummaryGroup()).isTrue();
        assertThat(entity.getSummaryChannel()).isFalse();
        assertThat(entity.getDesktopNotifications()).isTrue();
    }

    @Test
    void fromEntityCarriesTheSummaryFields() {
        UserSettings entity = UserSettings.builder().summaryEnabled(true).summaryDirect(false).build();

        UserSettingsDTO dto = UserSettingsDTO.fromEntity(entity, "vi");

        assertThat(dto.getSummaryEnabled()).isTrue();
        assertThat(dto.getSummaryDirect()).isFalse();
        assertThat(dto.getSummaryGroup()).isTrue();
        assertThat(dto.getSummaryChannel()).isTrue();
    }
}
