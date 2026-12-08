package com.codelabr.chatserver.scheduler;

import com.codelabr.chatserver.service.LocationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class LocationExpirationScheduler {

    private final LocationService locationService;

    /**
     * Check for expired locations every 30 seconds
     */
    @Scheduled(fixedRate = 30000)
    @SchedulerLock(name = "location-expiration", lockAtMostFor = "PT25S")
    public void checkExpiredLocations() {
        try {
            int expired = locationService.expireExpiredLocations();
            if (expired > 0) {
                log.info("Expired {} live location shares", expired);
            }
        } catch (Exception e) {
            log.error("Error checking for expired locations", e);
        }
    }
}
