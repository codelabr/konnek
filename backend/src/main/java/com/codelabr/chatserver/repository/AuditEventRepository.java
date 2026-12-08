package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.AuditEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;

public interface AuditEventRepository extends JpaRepository<AuditEvent, Long> {

    @Query("""
            SELECT e FROM AuditEvent e
            WHERE (:action IS NULL OR e.action = :action)
            AND (:actor IS NULL OR LOWER(e.actorUsername) LIKE :actor)
            AND (:from IS NULL OR e.occurredAt >= :from)
            AND (:to IS NULL OR e.occurredAt < :to)
            """)
    Page<AuditEvent> search(@Param("action") String action, @Param("actor") String actor,
                            @Param("from") Instant from, @Param("to") Instant to, Pageable pageable);
}
