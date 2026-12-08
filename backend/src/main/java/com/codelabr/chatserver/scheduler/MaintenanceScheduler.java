package com.codelabr.chatserver.scheduler;

import com.codelabr.chatserver.dto.CleanupResultDTO;
import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.service.MaintenanceService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Daily data maintenance on a worker node: message retention (when a retention period is set) and archiving of
 * inactive rooms (when auto-archive is on). Runs at 03:30 UTC; a run that changed anything is audited.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MaintenanceScheduler {

    private final MaintenanceService maintenanceService;
    private final AuditService auditService;

    @Scheduled(cron = "0 30 3 * * *", zone = "UTC")
    @SchedulerLock(name = "maintenance-daily", lockAtMostFor = "PT2H")
    public void runDailyMaintenance() {
        try {
            CleanupResultDTO result = maintenanceService.runScheduledMaintenance();
            if (result.messagesDeleted() + result.mediaDeleted() + result.roomsArchived() + result.failures() > 0) {
                Map<String, Object> details = new LinkedHashMap<>();
                details.put("trigger", "scheduled");
                details.put("messagesDeleted", result.messagesDeleted());
                details.put("mediaDeleted", result.mediaDeleted());
                details.put("mediaBytesFreed", result.mediaBytesFreed());
                details.put("roomsArchived", result.roomsArchived());
                details.put("failures", result.failures());
                details.put("incomplete", result.incomplete());
                auditService.record(AuditService.MAINTENANCE_CLEANUP, "SYSTEM", null, details);
            }
        } catch (Exception e) {
            log.error("[Maintenance] Daily maintenance failed", e);
        }
    }
}
