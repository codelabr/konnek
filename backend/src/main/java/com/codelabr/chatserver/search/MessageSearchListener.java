package com.codelabr.chatserver.search;

import com.codelabr.chatserver.domain.Message;
import jakarta.persistence.PostPersist;
import jakarta.persistence.PostRemove;
import jakarta.persistence.PostUpdate;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Records every message insert/update/delete in the search outbox. Being a JPA entity listener, it covers all
 * code paths that write messages (send, edit, delete, forward, system messages) without each service having to
 * remember it. The insert uses the transaction's own JDBC connection, so the outbox row commits or rolls back
 * together with the message change.
 */
@Component
@RequiredArgsConstructor
public class MessageSearchListener {

    private final JdbcTemplate jdbcTemplate;
    private final MeilisearchClient meilisearchClient;

    @PostPersist
    @PostUpdate
    @PostRemove
    public void onChange(Message message) {
        if (!meilisearchClient.isEnabled() || message.getId() == null) {
            return;
        }
        jdbcTemplate.update("INSERT INTO search_outbox (message_id, created_at) VALUES (?, UTC_TIMESTAMP(6))",
                message.getId());
    }
}
