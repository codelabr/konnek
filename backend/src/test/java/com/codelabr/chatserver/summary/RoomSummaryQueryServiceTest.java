package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.domain.UserSettings;
import com.codelabr.chatserver.dto.RoomSummaryCatchUpDTO;
import com.codelabr.chatserver.dto.RoomSummaryPageDTO;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.repository.UserRoomSettingsRepository;
import com.codelabr.chatserver.service.SettingsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RoomSummaryQueryServiceTest {

    private static final long ROOM = 7L;

    private final RoomSummaryAccess access = mock(RoomSummaryAccess.class);
    private final SummaryEligibility eligibility = mock(SummaryEligibility.class);
    private final SettingsService settingsService = mock(SettingsService.class);
    private final RoomSummarySegmentRepository segments = mock(RoomSummarySegmentRepository.class);
    private final RoomSummaryStateRepository states = mock(RoomSummaryStateRepository.class);
    private final MessageRepository messages = mock(MessageRepository.class);
    private final UserRoomSettingsRepository roomSettings = mock(UserRoomSettingsRepository.class);
    private final RoomSummaryQueryService service = new RoomSummaryQueryService(access, eligibility,
            mock(SummaryJobPublisher.class), settingsService, segments, states, messages, roomSettings);

    private UserSettings userSettings;

    private static RoomSummarySegment segment(long to) {
        RoomSummarySegment segment = RoomSummarySegment.builder().roomId(ROOM).fromMessageId(to - 10)
                .toMessageId(to).build();
        segment.setId(to);
        return segment;
    }

    @BeforeEach
    void setUp() {
        User alice = User.builder().username("alice").build();
        alice.setId(1L);
        Room room = Room.builder().type(Room.RoomType.GROUP).build();
        room.setId(ROOM);
        userSettings = UserSettings.builder().summaryEnabled(true).build();
        when(access.resolve("kc", ROOM, false)).thenAnswer(i ->
                new RoomSummaryAccess.Context(alice, room, userSettings, true));
        when(eligibility.isFeatureAvailable()).thenReturn(true);
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder().summaryIntervalMinutes(30)
                .summaryMinNewMessages(10).summaryRoomCooldownMinutes(5).build());
        when(states.findByRoomId(ROOM)).thenReturn(Optional.empty());
        when(roomSettings.getHistoryDeletedAtMessageId(1L, ROOM)).thenReturn(15L);
    }

    @Test
    void pagesFromTheClearedHistoryWithACursor() {
        when(messages.findFirstSummarizableId(ROOM, 40L, 50L)).thenReturn(41L);
        when(segments.findVisible(ROOM, 15L, Long.MAX_VALUE, PageRequest.of(0, 3)))
                .thenReturn(List.of(segment(50), segment(40), segment(30)));

        RoomSummaryPageDTO page = service.list("kc", ROOM, null, 2);

        assertThat(page.getSegments()).hasSize(2);
        assertThat(page.getNextCursor()).isEqualTo(40L);
        assertThat(page.getSegments().getFirst().getFirstMessageId()).isEqualTo(41L);
        assertThat(page.getState().isEnabledForUser()).isTrue();
    }

    @Test
    void nothingIsShownToAMemberWithSummariesOff() {
        userSettings.setSummaryEnabled(false);

        RoomSummaryPageDTO page = service.list("kc", ROOM, null, null);

        assertThat(page.getSegments()).isEmpty();
        assertThat(page.getState().isEnabledForUser()).isFalse();
        verify(segments, never()).findVisible(anyLong(), anyLong(), anyLong(), any());
    }

    @Test
    void catchUpNeedsEnoughUnreadMessages() {
        when(roomSettings.getLastReadMessageId(1L, ROOM)).thenReturn(20L);
        when(messages.countUnreadByRoomIdAndUserId(ROOM, 1L, 20L)).thenReturn(5L);

        RoomSummaryCatchUpDTO few = service.catchUp("kc", ROOM);
        assertThat(few.getUnreadCount()).isEqualTo(5);
        assertThat(few.getSegments()).isEmpty();

        when(messages.countUnreadByRoomIdAndUserId(ROOM, 1L, 20L)).thenReturn(25L);
        when(segments.findVisibleAfter(ROOM, 15L, 20L, PageRequest.of(0, RoomSummaryQueryService.CATCH_UP_SEGMENTS)))
                .thenReturn(List.of(segment(30)));

        RoomSummaryCatchUpDTO many = service.catchUp("kc", ROOM);
        assertThat(many.getSegments()).hasSize(1);
        assertThat(many.getLastReadMessageId()).isEqualTo(20L);
    }
}
