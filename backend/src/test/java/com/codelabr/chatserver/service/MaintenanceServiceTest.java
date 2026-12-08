package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Media;
import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.CleanupRequest;
import com.codelabr.chatserver.dto.CleanupResultDTO;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.InactiveRoomRepository;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Cleanup logic with mocked repositories: cutoffs, per-item handling, failure isolation and the chunk guard. */
class MaintenanceServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-24T03:30:00Z");

    private MessageRepository messages;
    private MediaRepository media;
    private InactiveRoomRepository inactiveRooms;
    private RoomRepository rooms;
    private RoomMembershipCache membershipCache;
    private RoomArchiveNotifier archiveNotifier;
    private SettingsService settingsService;
    private SimpMessagingTemplate messaging;
    private S3Client s3;
    private MaintenanceService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        messages = mock(MessageRepository.class);
        media = mock(MediaRepository.class);
        inactiveRooms = mock(InactiveRoomRepository.class);
        rooms = mock(RoomRepository.class);
        membershipCache = mock(RoomMembershipCache.class);
        archiveNotifier = mock(RoomArchiveNotifier.class);
        settingsService = mock(SettingsService.class);
        messaging = mock(SimpMessagingTemplate.class);
        s3 = mock(S3Client.class);
        PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
        when(txManager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());

        service = new MaintenanceService(messages, media, inactiveRooms, rooms, membershipCache, archiveNotifier,
                settingsService,
                messaging, mock(RedisTemplate.class), s3, "bucket", new TransactionTemplate(txManager),
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private void settings(Integer retentionDays, boolean autoArchive, int thresholdDays) {
        when(settingsService.getServerSettings()).thenReturn(ServerSettingsDTO.builder()
                .messageRetentionDays(retentionDays)
                .autoArchiveInactiveRooms(autoArchive)
                .inactiveThresholdDays(thresholdDays)
                .build());
    }

    private static Message message(long id, long roomId, Instant timestamp) {
        Room room = new Room();
        room.setId(roomId);
        User sender = new User();
        sender.setId(1L);
        sender.setDisplayName("Alice");
        Message message = Message.builder()
                .room(room)
                .sender(sender)
                .type(Message.MessageType.TEXT)
                .content(new HashMap<>(Map.of("text", "secret")))
                .timestamp(timestamp)
                .isPinned(true)
                .pinnedAt(timestamp)
                .build();
        message.setId(id);
        return message;
    }

    @Test
    void retentionOffKeepsEveryMessage() {
        settings(0, false, 90);

        CleanupResultDTO result = service.runCleanup(new CleanupRequest(true, false, false));

        assertThat(result.messagesDeleted()).isZero();
        verifyNoInteractions(messages);
    }

    @Test
    void retentionDeletesMessagesOlderThanTheRetentionPeriodAndNotifiesTheRoom() {
        settings(30, false, 90);
        Instant cutoff = NOW.minus(Duration.ofDays(30));
        Message old = message(7L, 3L, NOW.minus(Duration.ofDays(31)));
        when(messages.findUndeletedIdsSentBefore(eq(cutoff), eq(0L), any(Pageable.class))).thenReturn(List.of(7L));
        when(messages.findById(7L)).thenReturn(Optional.of(old));

        CleanupResultDTO result = service.runCleanup(new CleanupRequest(true, false, false));

        assertThat(result.messagesDeleted()).isEqualTo(1);
        assertThat(result.incomplete()).isFalse();
        assertThat(old.getIsDeleted()).isTrue();
        assertThat(old.getContent()).isEmpty();
        assertThat(old.getIsPinned()).isFalse();
        verify(messages).save(old);
        ArgumentCaptor<WebSocketMessage> sent = ArgumentCaptor.forClass(WebSocketMessage.class);
        verify(messaging).convertAndSend(eq("/topic/room.3"), sent.capture());
        assertThat(sent.getValue().getType()).isEqualTo(WebSocketMessage.MessageType.MESSAGE_DELETED);
        assertThat(((MessageService.MessageDeleted) sent.getValue().getData()).messageId()).isEqualTo(7L);
    }

    @Test
    void retentionSkipsAMessageThatIsNoLongerPastTheCutoff() {
        settings(30, false, 90);
        Message edited = message(8L, 3L, NOW.minus(Duration.ofDays(1)));
        when(messages.findUndeletedIdsSentBefore(any(), eq(0L), any(Pageable.class))).thenReturn(List.of(8L));
        when(messages.findById(8L)).thenReturn(Optional.of(edited));

        CleanupResultDTO result = service.runCleanup(new CleanupRequest(true, false, false));

        assertThat(result.messagesDeleted()).isZero();
        assertThat(edited.getIsDeleted()).isFalse();
        verify(messages, never()).save(any());
    }

    @Test
    void unusedMediaIsRemovedFromTheDatabaseAndStorage() {
        settings(0, false, 90);
        Media orphan = Media.builder().storageKey("file-key").thumbnailKey("thumb-key").size(1024L).build();
        orphan.setId(5L);
        when(media.findUnreferencedIds(eq(NOW.minus(MaintenanceService.UNSENT_UPLOAD_GRACE)), eq(0L), anyInt()))
                .thenReturn(List.of(5L));
        when(media.findById(5L)).thenReturn(Optional.of(orphan));

        CleanupResultDTO result = service.runCleanup(new CleanupRequest(false, true, false));

        assertThat(result.mediaDeleted()).isEqualTo(1);
        assertThat(result.mediaBytesFreed()).isEqualTo(1024L);
        verify(media).delete(orphan);
        verify(s3, times(2)).deleteObject(any(DeleteObjectRequest.class));
    }

    @Test
    void inactiveRoomsAreArchivedWithTheThresholdCutoffAndOneFailureDoesNotStopTheRest() {
        settings(0, false, 90);
        Instant cutoff = NOW.minus(Duration.ofDays(90));
        when(inactiveRooms.findInactiveRoomIds(eq(cutoff), eq(0L), anyInt())).thenReturn(List.of(1L, 2L, 3L));
        when(inactiveRooms.archiveIfInactive(eq(1L), eq(cutoff), eq(NOW))).thenReturn(1);
        when(inactiveRooms.archiveIfInactive(eq(2L), eq(cutoff), eq(NOW))).thenThrow(new IllegalStateException("boom"));
        when(inactiveRooms.archiveIfInactive(eq(3L), eq(cutoff), eq(NOW))).thenReturn(1);
        when(rooms.findById(anyLong())).thenReturn(Optional.empty());

        CleanupResultDTO result = service.runCleanup(new CleanupRequest(false, false, true));

        assertThat(result.roomsArchived()).isEqualTo(2);
        assertThat(result.failures()).isEqualTo(1);
        verify(membershipCache).invalidateAfterCommit(1L);
        verify(membershipCache).invalidateAfterCommit(3L);
    }

    @Test
    void autoArchiveSendsTheSameNotificationAsAManualArchive() {
        settings(0, true, 30);
        Instant cutoff = NOW.minus(Duration.ofDays(30));
        Room room = Room.builder().name("idle").type(Room.RoomType.GROUP).isArchived(true).build();
        room.setId(7L);
        when(inactiveRooms.findInactiveRoomIds(eq(cutoff), eq(0L), anyInt())).thenReturn(List.of(7L));
        when(inactiveRooms.archiveIfInactive(eq(7L), eq(cutoff), eq(NOW))).thenReturn(1);
        when(rooms.findById(7L)).thenReturn(Optional.of(room));

        CleanupResultDTO result = service.runScheduledMaintenance();

        assertThat(result.roomsArchived()).isEqualTo(1);
        verify(archiveNotifier).notifyArchiveChange(room);
    }

    @Test
    void chunkGuardStopsARunawayStepAndPagesByLastId() {
        settings(0, false, 90);
        AtomicLong nextId = new AtomicLong(1);
        when(inactiveRooms.findInactiveRoomIds(any(), anyLong(), anyInt())).thenAnswer(invocation ->
                LongStream.range(0, MaintenanceService.CHUNK_SIZE).map(i -> nextId.getAndIncrement()).boxed().toList());
        when(inactiveRooms.archiveIfInactive(anyLong(), any(), any())).thenReturn(1);
        when(rooms.findById(anyLong())).thenReturn(Optional.empty());

        CleanupResultDTO result = service.runCleanup(new CleanupRequest(false, false, true));

        assertThat(result.incomplete()).isTrue();
        assertThat(result.roomsArchived()).isEqualTo(MaintenanceService.CHUNK_SIZE * MaintenanceService.MAX_CHUNKS);
        verify(inactiveRooms, times(MaintenanceService.MAX_CHUNKS)).findInactiveRoomIds(any(), anyLong(), anyInt());
        verify(inactiveRooms).findInactiveRoomIds(any(), eq((long) MaintenanceService.CHUNK_SIZE), anyInt());
    }

    @Test
    void scheduledRunDoesNothingWhileRetentionAndAutoArchiveAreOff() {
        settings(0, false, 90);

        CleanupResultDTO result = service.runScheduledMaintenance();

        assertThat(result.messagesDeleted() + result.mediaDeleted() + result.roomsArchived()).isZero();
        verifyNoInteractions(messages, media, inactiveRooms);
    }

    @Test
    void scheduledRunAppliesRetentionAndAutoArchiveWhenEnabled() {
        settings(365, true, 30);
        when(messages.findUndeletedIdsSentBefore(any(), anyLong(), any(Pageable.class))).thenReturn(List.of());
        when(media.findUnreferencedIds(any(), anyLong(), anyInt())).thenReturn(List.of());
        when(inactiveRooms.findInactiveRoomIds(any(), anyLong(), anyInt())).thenReturn(List.of());

        service.runScheduledMaintenance();

        verify(messages).findUndeletedIdsSentBefore(eq(NOW.minus(Duration.ofDays(365))), eq(0L), any(Pageable.class));
        verify(media).findUnreferencedIds(any(), eq(0L), anyInt());
        verify(inactiveRooms).findInactiveRoomIds(eq(NOW.minus(Duration.ofDays(30))), eq(0L), anyInt());
    }
}
