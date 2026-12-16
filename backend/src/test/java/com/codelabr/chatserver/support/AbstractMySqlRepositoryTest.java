package com.codelabr.chatserver.support;

import com.codelabr.chatserver.config.JpaConfig;
import com.codelabr.chatserver.search.MeilisearchClient;
import com.codelabr.chatserver.search.MessageSearchListener;
import com.codelabr.chatserver.security.DataEncryptor;
import com.codelabr.chatserver.security.EncryptedStringConverter;
import com.codelabr.chatserver.service.RoomMembershipCache;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.mysql.MySQLContainer;

/**
 * JPA slice against a real MySQL 8.4 (Testcontainers): Flyway builds the schema from db/migration and Hibernate
 * runs with {@code ddl-auto: validate}, so every repository test also proves that migrations and entities agree.
 * One container is shared by all subclasses in a JVM run. Needs a running Docker daemon.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
// JpaConfig turns on auditing, so entities saved through repositories get created_at / updated_at
@Import({JpaConfig.class, DataEncryptor.class, EncryptedStringConverter.class, MessageSearchListener.class})
@TestPropertySource(properties = {
        "spring.jpa.hibernate.ddl-auto=validate",
        // Test-only key (32 zero bytes), never a real secret
        "app.security.data-encryption-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
})
public abstract class AbstractMySqlRepositoryTest {

    @ServiceConnection
    protected static final MySQLContainer MYSQL = new MySQLContainer("mysql:8.4");

    static {
        MYSQL.start();
    }

    // Meilisearch is optional; the mock reports it as disabled, so the outbox listener does nothing
    @MockitoBean
    protected MeilisearchClient meilisearchClient;

    // Needed by the Room entity listener; the Redis-backed cache itself is not part of the JPA slice
    @MockitoBean
    protected RoomMembershipCache roomMembershipCache;

    @Autowired
    protected JdbcTemplate jdbc;

    protected long insertUser(String username) {
        jdbc.update("""
                INSERT INTO users (created_at, updated_at, display_name, keycloak_id, status, username, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), ?, ?, 'OFFLINE', ?, 0)
                """, username, "kc-" + username, username);
        return lastId();
    }

    protected long insertGroupRoom(long createdBy, long... memberIds) {
        jdbc.update("""
                INSERT INTO rooms (created_at, updated_at, is_archived, is_encrypted, is_public, name, type,
                                   created_by_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), b'0', b'0', b'0', 'test room', 'GROUP', ?, 0)
                """, createdBy);
        long roomId = lastId();
        for (long memberId : memberIds) {
            jdbc.update("INSERT INTO room_participants (room_id, user_id) VALUES (?, ?)", roomId, memberId);
        }
        return roomId;
    }

    protected long insertTextMessage(long roomId, long senderId, String text) {
        jdbc.update("""
                INSERT INTO messages (created_at, updated_at, content, is_deleted, is_edited, is_pinned, timestamp,
                                      type, room_id, sender_id, version)
                VALUES (UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), JSON_OBJECT('text', ?), b'0', b'0', b'0',
                        UTC_TIMESTAMP(6), 'TEXT', ?, ?, 0)
                """, text, roomId, senderId);
        return lastId();
    }

    private long lastId() {
        Long id = jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
        return id != null ? id : 0L;
    }
}
