package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.repository.RoomSummarySegmentRepository;
import com.codelabr.chatserver.service.SettingsService;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/**
 * Retention of room summaries, daily on one worker: segments whose newest message is older than
 * {@code summaryRetentionDays}, and segments reaching back before the message-retention cutoff (a summary must not
 * outlive the messages it describes). Also the admin "Delete all summaries" action.
 */
@Slf4j
@Service
public class RoomSummaryMaintenance {

    static final int DEFAULT_RETENTION_DAYS = 30;

    private final RoomSummarySegmentRepository segmentRepository;
    private final SettingsService settingsService;
    private final Clock clock;

    @Autowired
    public RoomSummaryMaintenance(RoomSummarySegmentRepository segmentRepository, SettingsService settingsService) {
        this(segmentRepository, settingsService, Clock.systemUTC());
    }

    RoomSummaryMaintenance(RoomSummarySegmentRepository segmentRepository, SettingsService settingsService,
                           Clock clock) {
        this.segmentRepository = segmentRepository;
        this.settingsService = settingsService;
        this.clock = clock;
    }

    @Scheduled(cron = "0 45 3 * * *", zone = "UTC")
    @SchedulerLock(name = "summary-retention", lockAtMostFor = "PT30M")
    public void runDaily() {
        try {
            deleteExpired();
        } catch (RuntimeException e) {
            log.error("[Summary] Retention failed: {}", e.getMessage(), e);
        }
    }

    /** Returns the number of segments deleted. */
    @Transactional
    public int deleteExpired() {
        ServerSettingsDTO settings = settingsService.getServerSettings();
        Instant now = clock.instant();
        Integer summaryDays = settings.getSummaryRetentionDays();
        Instant summaryCutoff = now.minus(Duration.ofDays(summaryDays != null && summaryDays > 0
                ? summaryDays : DEFAULT_RETENTION_DAYS));
        Integer messageDays = settings.getMessageRetentionDays();
        Instant messageCutoff = messageDays != null && messageDays > 0
                ? now.minus(Duration.ofDays(messageDays)) : Instant.EPOCH;
        int deleted = segmentRepository.deleteExpired(summaryCutoff, messageCutoff);
        if (deleted > 0) {
            log.info("[Summary] Retention deleted {} segment(s)", deleted);
        }
        return deleted;
    }

    /**
     * Deletes every summary segment. Watermarks stay, so rooms are not summarized again from the start: new
     * summaries cover messages sent from now on.
     */
    @Transactional
    public long deleteAll() {
        long count = segmentRepository.count();
        segmentRepository.deleteAllInBatch();
        log.info("[Summary] Deleted all {} summary segment(s)", count);
        return count;
    }
}
