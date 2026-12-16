package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.service.SettingsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class SummaryPlannerTest {

    private static final Instant NOW = Instant.parse("2026-12-16T10:00:00Z");

    private final SummaryEligibility eligibility = mock(SummaryEligibility.class);
    private final SummaryCircuitBreaker circuitBreaker = mock(SummaryCircuitBreaker.class);
    private final SummaryJobPublisher publisher = mock(SummaryJobPublisher.class);
    private final SettingsService settingsService = mock(SettingsService.class);
    private final RoomSummaryStateRepository states = mock(RoomSummaryStateRepository.class);
    private final RoomSummarySegmentRepository segments = mock(RoomSummarySegmentRepository.class);
    private final SummaryPlanner planner = new SummaryPlanner(eligibility, circuitBreaker, publisher, settingsService,
            states, segments, Clock.fixed(NOW, ZoneOffset.UTC));

    private static RoomSummaryStateRepository.DueRoom due(long roomId) {
        return new RoomSummaryStateRepository.DueRoom() {
            @Override
            public Long getRoomId() {
                return roomId;
            }

            @Override
            public Long getPending() {
                return 12L;
            }
        };
    }

    @BeforeEach
    void setUp() {
        when(eligibility.isFeatureAvailable()).thenReturn(true);
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder().summaryIntervalMinutes(30)
                .summaryMinNewMessages(10).summaryMaxRoomsPerRun(50).build());
    }

    @Test
    void queuesDueRoomsAndStaleSegmentsThatAreNotAlreadyQueued() {
        when(states.findDueRooms(NOW.minus(Duration.ofMinutes(30)), NOW,
                NOW.minus(RoomSummaryGenerator.INITIAL_LOOKBACK), 10, 50)).thenReturn(List.of(due(1), due(2)));
        RoomSummarySegment stale = RoomSummarySegment.builder().roomId(3L).build();
        stale.setId(30L);
        when(segments.findByStatusOrderByUpdatedAtAsc(eq(RoomSummarySegment.Status.STALE), any()))
                .thenReturn(List.of(stale));
        when(publisher.isQueued(2L)).thenReturn(true);

        assertThat(planner.planOnce()).isEqualTo(2);

        verify(publisher).publish(SummaryJob.scheduled(1L));
        verify(publisher, never()).publish(SummaryJob.scheduled(2L));
        verify(publisher).publish(SummaryJob.regenerate(3L, 30L));
    }

    @Test
    void doesNothingWhileTheFeatureIsOff() {
        when(eligibility.isFeatureAvailable()).thenReturn(false);

        assertThat(planner.planOnce()).isZero();
        verifyNoInteractions(states, publisher);
    }

    @Test
    void doesNothingWhileTheCircuitIsOpen() {
        when(circuitBreaker.isOpen()).thenReturn(true);

        assertThat(planner.planOnce()).isZero();
        verifyNoInteractions(states);
    }

    @Test
    void doesNotAddToALongQueue() {
        when(publisher.queueDepth()).thenReturn(101L);

        assertThat(planner.planOnce()).isZero();
        verify(states, never()).findDueRooms(any(), any(), any(), anyInt(), anyInt());
        verify(publisher, never()).publish(any());
    }
}
