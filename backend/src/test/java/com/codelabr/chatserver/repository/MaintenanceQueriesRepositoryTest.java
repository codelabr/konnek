package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.ServerConfiguration;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Queries of the maintenance cleanup (retention, unused media, inactive rooms) and the V3 server_configuration
 * migration. Ages are whole days apart, so the JVM/database time-zone handling of Instant parameters cannot
 * change any outcome.
 */
class MaintenanceQueriesRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private MediaRepository mediaRepository;

    @Autowired
    private InactiveRoomRepository inactiveRoomRepository;

    @Autowired
    private ServerConfigurationRepository serverConfigurationRepository;

    private static Instant daysAgo(int days) {
        return Instant.now().minus(Duration.ofDays(days));
    }

    private long insertMessage(long roomId, long senderId, int daysAgo, String contentJson, boolean deleted) {
        jdbc.update("""
                INSERT INTO messages (created_at, updated_at, content, is_deleted, is_edited, is_pinned, timestamp,
                                      type, room_id, sender_id, version)
                VALUES (UTC_TIMESTAMP(6) - INTERVAL ? DAY, UTC_TIMESTAMP(6) - INTERVAL ? DAY, CAST(? AS JSON), ?,
                        b'0', b'0', UTC_TIMESTAMP(6) - INTERVAL ? DAY, 'TEXT', ?, ?, 0)
                """, daysAgo, daysAgo, contentJson, deleted, daysAgo, roomId, senderId);
        return lastInsertId();
    }

    private long insertMedia(long uploaderId, Long messageId, int daysAgo) {
        jdbc.update("""
                INSERT INTO media (created_at, updated_at, version, extraction_status, filename, is_encrypted,
                                   mime_type, size, storage_key, message_id, uploader_id)
                VALUES (UTC_TIMESTAMP(6) - INTERVAL ? DAY, UTC_TIMESTAMP(6) - INTERVAL ? DAY, 0, 'COMPLETED',
                        'f.png', b'0', 'image/png', 10, UUID(), ?, ?)
                """, daysAgo, daysAgo, messageId, uploaderId);
        return lastInsertId();
    }

    private long insertRoom(long createdBy, String type, int createdDaysAgo, boolean archived) {
        jdbc.update("""
                INSERT INTO rooms (created_at, updated_at, is_archived, is_encrypted, is_public, name, type,
                                   created_by_id, version)
                VALUES (UTC_TIMESTAMP(6) - INTERVAL ? DAY, UTC_TIMESTAMP(6) - INTERVAL ? DAY, ?, b'0', b'0',
                        'maintenance room', ?, ?, 0)
                """, createdDaysAgo, createdDaysAgo, archived, type, createdBy);
        return lastInsertId();
    }

    private long lastInsertId() {
        Long id = jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
        return id != null ? id : 0L;
    }

    @Test
    void retentionSelectsOnlyUndeletedMessagesOlderThanTheCutoffInIdOrder() {
        long user = insertUser("retention-user");
        long room = insertGroupRoom(user, user);
        long old1 = insertMessage(room, user, 60, "{\"text\":\"a\"}", false);
        long oldDeleted = insertMessage(room, user, 60, "{\"text\":\"b\"}", true);
        long old2 = insertMessage(room, user, 45, "{\"text\":\"c\"}", false);
        long recent = insertMessage(room, user, 1, "{\"text\":\"d\"}", false);

        // Paging starts just before this test's rows, so rows of other test classes cannot interfere
        List<Long> firstPage = messageRepository.findUndeletedIdsSentBefore(daysAgo(30), old1 - 1,
                PageRequest.of(0, 1));
        List<Long> secondPage = messageRepository.findUndeletedIdsSentBefore(daysAgo(30), firstPage.getLast(),
                PageRequest.of(0, 10));

        assertThat(firstPage).containsExactly(old1);
        assertThat(secondPage).containsExactly(old2);
        assertThat(secondPage).doesNotContain(oldDeleted, recent);
    }

    @Test
    void unusedMediaExcludesEverythingAMessageStillUses() {
        long user = insertUser("media-user");
        long room = insertGroupRoom(user, user);

        long liveMessage = insertMessage(room, user, 10, "{\"text\":\"photo\"}", false);
        long attachedToLiveMessage = insertMedia(user, liveMessage, 10);

        long deletedMessage = insertMessage(room, user, 10, "{}", true);
        long attachedToDeletedMessage = insertMedia(user, deletedMessage, 10);

        long galleryImage = insertMedia(user, null, 10);
        long forwardedFile = insertMedia(user, null, 10);
        long orphan = insertMedia(user, null, 10);
        long onlyInDeletedMessage = insertMedia(user, null, 10);
        long freshUpload = insertMedia(user, null, 0);

        insertMessage(room, user, 1, "{\"images\":[{\"mediaId\":" + galleryImage + ",\"filename\":\"g.png\"}]}", false);
        insertMessage(room, user, 1, "{\"mediaId\":\"" + forwardedFile + "\"}", false);
        insertMessage(room, user, 1, "{\"mediaId\":" + onlyInDeletedMessage + "}", true);

        List<Long> unused = mediaRepository.findUnreferencedIds(daysAgo(1), attachedToLiveMessage - 1, 100);

        assertThat(unused).containsExactly(attachedToDeletedMessage, orphan, onlyInDeletedMessage);
        assertThat(unused).doesNotContain(attachedToLiveMessage, galleryImage, forwardedFile, freshUpload);
        assertThat(mediaRepository.findUnreferencedIds(daysAgo(1), orphan, 1)).containsExactly(onlyInDeletedMessage);
    }

    @Test
    void inactiveRoomsAreIdleGroupsAndChannelsAndArchivingRechecksActivity() {
        long user = insertUser("rooms-user");
        long idleGroup = insertRoom(user, "GROUP", 60, false);
        insertMessage(idleGroup, user, 40, "{\"text\":\"old\"}", false);
        long activeGroup = insertRoom(user, "GROUP", 60, false);
        insertMessage(activeGroup, user, 1, "{\"text\":\"new\"}", false);
        long idleDirect = insertRoom(user, "DIRECT", 60, false);
        long emptyChannel = insertRoom(user, "CHANNEL", 60, false);
        long newGroup = insertRoom(user, "GROUP", 1, false);
        long alreadyArchived = insertRoom(user, "GROUP", 60, true);

        Instant cutoff = daysAgo(30);
        List<Long> inactive = inactiveRoomRepository.findInactiveRoomIds(cutoff, idleGroup - 1, 100);

        assertThat(inactive).containsExactly(idleGroup, emptyChannel);
        assertThat(inactive).doesNotContain(activeGroup, idleDirect, newGroup, alreadyArchived);
        assertThat(inactiveRoomRepository.findInactiveRoomIds(cutoff, idleGroup, 100)).containsExactly(emptyChannel);

        assertThat(inactiveRoomRepository.archiveIfInactive(idleGroup, cutoff, Instant.now())).isEqualTo(1);
        assertThat(inactiveRoomRepository.archiveIfInactive(idleGroup, cutoff, Instant.now())).isZero();
        assertThat(inactiveRoomRepository.archiveIfInactive(activeGroup, cutoff, Instant.now())).isZero();
        assertThat(inactiveRoomRepository.archiveIfInactive(idleDirect, cutoff, Instant.now())).isZero();

        assertThat(jdbc.queryForObject("SELECT is_archived = 1 FROM rooms WHERE id = ?", Boolean.class, idleGroup))
                .isTrue();
        assertThat(jdbc.queryForObject("SELECT version FROM rooms WHERE id = ?", Long.class, idleGroup)).isEqualTo(1L);
        assertThat(jdbc.queryForObject("SELECT is_archived = 1 FROM rooms WHERE id = ?", Boolean.class, activeGroup))
                .isFalse();
    }

    @Test
    void serverConfigurationMatchesTheV4Schema() {
        ServerConfiguration saved = serverConfigurationRepository.saveAndFlush(ServerConfiguration.builder()
                .serverName("Konnek")
                .maxFileUploadSizeMB(50L)
                .maxMessageLength(4000)
                .maxRoomMembers(500)
                .maxRoomsPerUser(50)
                .messageRetentionDays(0)
                .autoArchiveInactiveRooms(true)
                .inactiveThresholdDays(90)
                .build());

        assertThat(serverConfigurationRepository.findById(saved.getId()))
                .get()
                .extracting(ServerConfiguration::getMessageEditTimeLimitMinutes, ServerConfiguration::getInactiveThresholdDays)
                .containsExactly(60, 90);
        List<String> dropped = jdbc.queryForList("""
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = DATABASE() AND table_name = 'server_configuration'
                AND column_name IN ('allowed_origins', 'heartbeat_interval_seconds', 'timeout_seconds',
                                    'max_concurrent_connections', 'server_region', 'requires_restart',
                                    'pending_restart_changes', 'server_description', 'default_room_type',
                                    'enable_encryption_by_default')
                """, String.class);
        assertThat(dropped).isEmpty();
        // V4 also dropped the shared SIP configuration password (each extension has its own password)
        assertThat(jdbc.queryForList("""
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = DATABASE() AND table_name = 'sip_configuration' AND column_name = 'password'
                """, String.class)).isEmpty();
    }
}
