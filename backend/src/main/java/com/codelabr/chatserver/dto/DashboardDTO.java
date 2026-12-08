package com.codelabr.chatserver.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DashboardDTO {

    private RealtimeMetrics realtimeMetrics;
    private List<ServiceHealth> serviceHealth;
    private List<RecentActivity> recentActivity;
    private ServerResources serverResources;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RealtimeMetrics {
        private Integer usersOnline;
        private Integer messagesLastHour;
        private Integer activeConversations;
        private Integer criticalAlerts;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ServiceHealth {
        private String name;
        private String status; // healthy, degraded, down
        private String version;
        private Instant lastChecked;
        private String message;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RecentActivity {
        private String type; // user_joined, message_sent, room_created, etc.
        private String description;
        private Instant timestamp;
        private String username;
        private String severity; // info, warning, error
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ServerResources {
        // CPU load of the backend process (all cores = 100), null when the JVM cannot report it
        private Double cpuUsage;
        private Double memoryUsage;
        private Long memoryTotal;
        private Long memoryUsed;
        private Double diskUsage;
    }
}
