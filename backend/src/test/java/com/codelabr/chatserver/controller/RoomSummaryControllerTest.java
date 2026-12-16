package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.dto.SummaryRefreshResultDTO;
import com.codelabr.chatserver.summary.RoomSummaryQueryService;
import com.codelabr.chatserver.summary.RoomSummaryRefreshService;
import com.codelabr.chatserver.summary.RoomSummarySettingsService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class RoomSummaryControllerTest {

    private final RoomSummaryRefreshService refresh = mock(RoomSummaryRefreshService.class);
    private final RoomSummarySettingsService settings = mock(RoomSummarySettingsService.class);
    private final RoomSummaryController controller = new RoomSummaryController(
            mock(RoomSummaryQueryService.class), refresh, settings);
    private final Jwt jwt = Jwt.withTokenValue("t").header("alg", "none").subject("kc").build();

    @Test
    void refreshAnswers202WhenQueuedAnd200WhenUpToDate() {
        when(refresh.refresh("kc", 7L)).thenReturn(SummaryRefreshResultDTO.builder()
                .status(SummaryRefreshResultDTO.QUEUED).build());
        assertThat(controller.refresh(jwt, 7L).getStatusCode()).isEqualTo(HttpStatus.ACCEPTED);

        when(refresh.refresh("kc", 7L)).thenReturn(SummaryRefreshResultDTO.builder()
                .status(SummaryRefreshResultDTO.UP_TO_DATE).build());
        assertThat(controller.refresh(jwt, 7L).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void theRoomSwitchReturnsTheNewState() {
        when(settings.setDisabled("kc", 7L, true)).thenReturn(true);

        assertThat(controller.updateSettings(jwt, 7L, new RoomSummaryController.UpdateSummarySettingsRequest(true)))
                .containsEntry("summariesDisabled", true);
    }
}
