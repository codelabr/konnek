package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.AuditEvent;

import java.time.Instant;
import java.util.Map;

public record AuditEventDTO(Long id, Instant occurredAt, Long actorUserId, String actorUsername, String action,
                            String targetType, String targetId, Map<String, Object> details, String ipAddress) {

    public static AuditEventDTO fromEntity(AuditEvent e) {
        return new AuditEventDTO(e.getId(), e.getOccurredAt(), e.getActorUserId(), e.getActorUsername(),
                e.getAction(), e.getTargetType(), e.getTargetId(), e.getDetails(), e.getIpAddress());
    }
}
