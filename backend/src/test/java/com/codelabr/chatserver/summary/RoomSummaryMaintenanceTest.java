package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.service.SettingsService;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RoomSummaryMaintenanceTest {

    private static final Instant NOW = Instant.parse("2026-12-16T10:00:00Z");

    private final RoomSummarySegmentRepository segments = mock(RoomSummarySegmentRepository.class);
    private final SettingsService settingsService = mock(SettingsService.class);
    private final RoomSummaryMaintenance maintenance = new RoomSummaryMaintenance(segments, settingsService,
            Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void usesBothRetentionPeriods() {
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder().summaryRetentionDays(30)
                .messageRetentionDays(90).build());
        when(segments.deleteExpired(NOW.minus(Duration.ofDays(30)), NOW.minus(Duration.ofDays(90)))).thenReturn(4);

        assertThat(maintenance.deleteExpired()).isEqualTo(4);
    }

    @Test
    void messagesKeptForeverDoNotLimitSummaries() {
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder().summaryRetentionDays(60)
                .messageRetentionDays(0).build());

        maintenance.deleteExpired();

        verify(segments).deleteExpired(NOW.minus(Duration.ofDays(60)), Instant.EPOCH);
    }

    @Test
    void deleteAllReportsTheCount() {
        when(segments.count()).thenReturn(12L);

        assertThat(maintenance.deleteAll()).isEqualTo(12L);
        verify(segments).deleteAllInBatch();
    }
}
