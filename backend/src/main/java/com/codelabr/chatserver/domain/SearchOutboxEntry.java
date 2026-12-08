package com.codelabr.chatserver.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * Transactional outbox for the message search index: a row is written in the same transaction that creates,
 * edits or deletes a message, and MessageSearchIndexer pushes the change to Meilisearch afterwards.
 * Rows are written with plain JDBC (MessageSearchListener); this entity only defines the table.
 */
@Entity
@Table(name = "search_outbox", indexes = @Index(name = "idx_search_outbox_message", columnList = "message_id"))
@Getter
@NoArgsConstructor
public class SearchOutboxEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "message_id", nullable = false)
    private Long messageId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
