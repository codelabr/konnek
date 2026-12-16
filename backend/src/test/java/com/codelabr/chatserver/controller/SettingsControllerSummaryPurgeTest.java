package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.service.ClientSettingsService;
import com.codelabr.chatserver.service.MaintenanceService;
import com.codelabr.chatserver.service.SettingsService;
import com.codelabr.chatserver.summary.RoomSummaryMaintenance;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SettingsControllerSummaryPurgeTest {

    @Test
    void deletesAllSummariesAndAuditsTheCount() {
        RoomSummaryMaintenance maintenance = mock(RoomSummaryMaintenance.class);
        AuditService audit = mock(AuditService.class);
        SettingsController controller = new SettingsController(mock(SettingsService.class),
                mock(MaintenanceService.class), audit, mock(ClientSettingsService.class), maintenance);
        when(maintenance.deleteAll()).thenReturn(12L);

        assertThat(controller.deleteAllSummaries().getBody()).containsEntry("segmentsDeleted", 12L);
        verify(audit).record(AuditService.ROOM_SUMMARIES_PURGED, "SYSTEM", null, Map.of("segmentsDeleted", 12L));
    }

    @Test
    void onlyAdminsMayCallIt() {
        assertThat(SettingsController.class.getAnnotation(PreAuthorize.class).value()).isEqualTo("hasRole('ADMIN')");
    }
}
