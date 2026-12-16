package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.domain.UserSettings;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.dto.SummaryRefreshResultDTO;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.exception.SummaryLimitException;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.security.RateLimiter;
import com.codelabr.chatserver.service.SettingsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class RoomSummaryRefreshServiceTest {

    private static final long ROOM = 7L;
    private static final String KC = "kc-alice";
    private static final Instant NOW = Instant.parse("2026-12-16T10:00:00Z");

    private final RoomSummaryAccess access = mock(RoomSummaryAccess.class);
    private final SummaryEligibility eligibility = mock(SummaryEligibility.class);
    private final SummaryCircuitBreaker circuitBreaker = mock(SummaryCircuitBreaker.class);
    private final SummaryJobPublisher publisher = mock(SummaryJobPublisher.class);
    private final SettingsService settingsService = mock(SettingsService.class);
    private final RoomSummaryStateRepository states = mock(RoomSummaryStateRepository.class);
    private final MessageRepository messages = mock(MessageRepository.class);
    private final RateLimiter rateLimiter = mock(RateLimiter.class);
    private final RoomSummaryRefreshService service = new RoomSummaryRefreshService(access, eligibility,
            circuitBreaker, publisher, settingsService, states, messages, rateLimiter,
            Clock.fixed(NOW, ZoneOffset.UTC));

    private Room room;
    private UserSettings userSettings;
    private ServerSettingsDTO.ServerSettingsDTOBuilder settings;

    @BeforeEach
    void setUp() {
        when(eligibility.isFeatureAvailable()).thenReturn(true);
        User alice = User.builder().username("alice").build();
        alice.setId(1L);
        room = Room.builder().type(Room.RoomType.GROUP).createdBy(alice).build();
        room.setId(ROOM);
        userSettings = UserSettings.builder().summaryEnabled(true).build();
        when(access.resolve(KC, ROOM, false)).thenAnswer(invocation ->
                new RoomSummaryAccess.Context(alice, room, userSettings, true));
        settings = ServerSettingsDTO.builder().summaryManualPerHour(5).summaryManualPerDay(20)
                .summaryManualMinNewMessages(3).summaryRoomCooldownMinutes(5).summaryMaxQueuedManual(20);
        when(settingsService.getServerSettings()).thenAnswer(invocation -> settings.build());
        when(states.findByRoomId(ROOM)).thenReturn(Optional.of(RoomSummaryState.builder().roomId(ROOM)
                .lastSummarizedMessageId(100L).lastRunAt(NOW.minus(Duration.ofHours(1))).build()));
        when(messages.countSummarizableAfter(ROOM, 100L)).thenReturn(12L);
        when(rateLimiter.check(anyString(), anyInt(), any(), anyBoolean()))
                .thenReturn(new RateLimiter.Decision(true, 4, Duration.ZERO, false));
    }

    private void assertLimit(HttpStatus status, String code) {
        assertThatThrownBy(() -> service.refresh(KC, ROOM)).isInstanceOfSatisfying(SummaryLimitException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(status);
            assertThat(e.getErrorCode()).isEqualTo(code);
        });
        verify(publisher, never()).publish(any());
    }

    @Test
    void queuesAManualJobAndReportsTheRemainingQuota() {
        SummaryRefreshResultDTO result = service.refresh(KC, ROOM);

        assertThat(result.getStatus()).isEqualTo(SummaryRefreshResultDTO.QUEUED);
        assertThat(result.getRemainingThisHour()).isEqualTo(4L);
        verify(publisher).publish(SummaryJob.manual(ROOM));
        verify(rateLimiter).check("summary:manual:hour:" + KC, 5, Duration.ofHours(1), true);
        verify(rateLimiter).check("summary:manual:day:" + KC, 20, Duration.ofDays(1), true);
    }

    @Test
    void unavailableWhenTheFeatureIsOffOrTheCircuitIsOpen() {
        when(circuitBreaker.isOpen()).thenReturn(true);
        assertLimit(HttpStatus.SERVICE_UNAVAILABLE, SummaryLimitException.UNAVAILABLE);

        when(circuitBreaker.isOpen()).thenReturn(false);
        when(eligibility.isFeatureAvailable()).thenReturn(false);
        assertLimit(HttpStatus.SERVICE_UNAVAILABLE, SummaryLimitException.UNAVAILABLE);
    }

    @Test
    void forbiddenWhenTheCallerOrTheRoomHasSummariesOff() {
        userSettings.setSummaryGroup(false);
        assertThatThrownBy(() -> service.refresh(KC, ROOM)).isInstanceOf(AccessDeniedException.class);

        userSettings.setSummaryGroup(true);
        room.setSummariesDisabled(true);
        assertThatThrownBy(() -> service.refresh(KC, ROOM)).isInstanceOf(AccessDeniedException.class);

        room.setSummariesDisabled(false);
        settings.summaryManualPerHour(0);
        assertThatThrownBy(() -> service.refresh(KC, ROOM)).isInstanceOf(AccessDeniedException.class);
        verify(publisher, never()).publish(any());
    }

    @Test
    void upToDateWithoutEnoughNewMessagesAndNoQuotaUsed() {
        when(messages.countSummarizableAfter(ROOM, 100L)).thenReturn(2L);

        assertThat(service.refresh(KC, ROOM).getStatus()).isEqualTo(SummaryRefreshResultDTO.UP_TO_DATE);
        verifyNoInteractions(rateLimiter);
        verify(publisher, never()).publish(any());
    }

    @Test
    void joinsAJobAlreadyQueuedWithoutUsingQuota() {
        when(publisher.isQueued(ROOM)).thenReturn(true);

        SummaryRefreshResultDTO result = service.refresh(KC, ROOM);

        assertThat(result.getStatus()).isEqualTo(SummaryRefreshResultDTO.QUEUED);
        assertThat(result.getRemainingThisHour()).isNull();
        verifyNoInteractions(rateLimiter);
        verify(publisher, never()).publish(any());
    }

    @Test
    void theRoomCoolsDownAfterASummary() {
        when(states.findByRoomId(ROOM)).thenReturn(Optional.of(RoomSummaryState.builder().roomId(ROOM)
                .lastSummarizedMessageId(100L).lastRunAt(NOW.minus(Duration.ofMinutes(2))).build()));

        assertThatThrownBy(() -> service.refresh(KC, ROOM)).isInstanceOfSatisfying(SummaryLimitException.class, e -> {
            assertThat(e.getErrorCode()).isEqualTo(SummaryLimitException.ROOM_COOLDOWN);
            assertThat(e.getRetryAfter()).isEqualTo(Duration.ofMinutes(3));
        });
        verifyNoInteractions(rateLimiter);
    }

    @Test
    void busyWhenTooManyManualJobsWait() {
        when(publisher.manualQueuedCount()).thenReturn(20L);

        assertLimit(HttpStatus.SERVICE_UNAVAILABLE, SummaryLimitException.BUSY);
        verifyNoInteractions(rateLimiter);
    }

    @Test
    void theQuotaStopsFurtherRequests() {
        when(rateLimiter.check(eq("summary:manual:hour:" + KC), anyInt(), any(), anyBoolean()))
                .thenReturn(new RateLimiter.Decision(false, 0, Duration.ofMinutes(12), false));

        assertThatThrownBy(() -> service.refresh(KC, ROOM)).isInstanceOfSatisfying(SummaryLimitException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
            assertThat(e.getErrorCode()).isEqualTo(SummaryLimitException.QUOTA);
            assertThat(e.getRetryAfter()).isEqualTo(Duration.ofMinutes(12));
        });
        verify(publisher, never()).publish(any());
    }
}
