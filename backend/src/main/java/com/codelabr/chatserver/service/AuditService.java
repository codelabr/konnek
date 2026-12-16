package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.AuditEvent;
import com.codelabr.chatserver.dto.AuditEventDTO;
import com.codelabr.chatserver.dto.PageResponseDTO;
import com.codelabr.chatserver.repository.AuditEventRepository;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Instant;
import java.util.Map;

/**
 * Append-only audit trail for administrative and security-relevant actions. The actor comes from the current
 * JWT and the client IP from the request (X-Forwarded-For is resolved by the server's forward-headers support).
 * Recorded in the caller's transaction, so a rolled-back action leaves no entry claiming it happened.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuditService {

    // Well-known actions (filterable in the admin audit log)
    public static final String USER_ENABLED = "USER_ENABLED";
    public static final String USER_DISABLED = "USER_DISABLED";
    public static final String USER_UPDATED = "USER_UPDATED";
    public static final String SETTINGS_SERVER_UPDATED = "SETTINGS_SERVER_UPDATED";
    public static final String SETTINGS_INTEGRATIONS_UPDATED = "SETTINGS_INTEGRATIONS_UPDATED";
    public static final String MAINTENANCE_CLEANUP = "MAINTENANCE_CLEANUP";
    public static final String MAINTENANCE_CACHE_CLEAR = "MAINTENANCE_CACHE_CLEAR";
    public static final String MEDIA_DELETED = "MEDIA_DELETED";
    public static final String SIP_CONFIG_UPDATED = "SIP_CONFIG_UPDATED";
    public static final String SIP_SERVICE_CODE_ASSIGNED = "SIP_SERVICE_CODE_ASSIGNED";
    public static final String SIP_SERVICE_CODE_REVOKED = "SIP_SERVICE_CODE_REVOKED";
    public static final String SEARCH_REINDEX = "SEARCH_REINDEX";
    public static final String DATA_REENCRYPTED = "DATA_REENCRYPTED";
    public static final String ROOM_UPDATED = "ROOM_UPDATED";
    public static final String ROOM_MEMBERS_ADDED = "ROOM_MEMBERS_ADDED";
    public static final String ROOM_MEMBER_REMOVED = "ROOM_MEMBER_REMOVED";
    public static final String ROOM_ARCHIVED = "ROOM_ARCHIVED";
    public static final String ROOM_UNARCHIVED = "ROOM_UNARCHIVED";
    public static final String ROOM_DELETED = "ROOM_DELETED";
    public static final String MEDIA_VIEWED = "MEDIA_VIEWED";
    public static final String ROOM_SUMMARIES_DISABLED = "ROOM_SUMMARIES_DISABLED";
    public static final String ROOM_SUMMARIES_ENABLED = "ROOM_SUMMARIES_ENABLED";
    public static final String ROOM_SUMMARIES_PURGED = "ROOM_SUMMARIES_PURGED";

    private static final int MAX_PAGE_SIZE = 100;

    private final AuditEventRepository auditEventRepository;
    private final UserRepository userRepository;

    @Transactional
    public void record(String action, String targetType, Object targetId, Map<String, Object> details) {
        String keycloakId = currentKeycloakId();
        var actor = keycloakId != null ? userRepository.findByKeycloakId(keycloakId).orElse(null) : null;
        AuditEvent event = AuditEvent.builder()
                .occurredAt(Instant.now())
                .actorUserId(actor != null ? actor.getId() : null)
                .actorUsername(actor != null ? actor.getUsername() : keycloakId)
                .action(action)
                .targetType(targetType)
                .targetId(targetId != null ? String.valueOf(targetId) : null)
                .details(details == null || details.isEmpty() ? null : details)
                .ipAddress(currentIp())
                .build();
        auditEventRepository.save(event);
        log.info("[Audit] {} {}:{} by {}", action, targetType, targetId, event.getActorUsername());
    }

    @Transactional(readOnly = true)
    public PageResponseDTO<AuditEventDTO> search(String action, String actor, Instant from, Instant to,
                                                 int page, int size) {
        String actorPattern = actor == null || actor.isBlank()
                ? null
                : "%" + QueryUtils.escapeLike(actor.trim().toLowerCase()) + "%";
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by("occurredAt").descending());
        return PageResponseDTO.of(auditEventRepository.search(action == null || action.isBlank() ? null : action,
                actorPattern, from, to, pageRequest), AuditEventDTO::fromEntity);
    }

    private static String currentKeycloakId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof Jwt jwt ? jwt.getSubject() : null;
    }

    private static String currentIp() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            return attributes.getRequest().getRemoteAddr();
        }
        return null;
    }
}
