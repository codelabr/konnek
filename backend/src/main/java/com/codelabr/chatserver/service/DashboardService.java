package com.codelabr.chatserver.service;

import java.io.File;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.nio.file.FileStore;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.DashboardDTO;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.UserRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;

@Slf4j
@Service
@RequiredArgsConstructor
public class DashboardService {

    private static final int RECENT_ACTIVITY_LIMIT = 20;

    private final UserRepository userRepository;
    private final MessageRepository messageRepository;
    private final S3Client s3Client;
    private final RedisConnectionFactory redisConnectionFactory;
    private final RestTemplate restTemplate;

    @PersistenceContext
    private EntityManager entityManager;

    @Value("${storage.s3.bucket-name}")
    private String s3BucketName;

    @Value("${spring.security.oauth2.resourceserver.jwt.issuer-uri}")
    private String keycloakIssuerUri;

    @Value("${livekit.ws-url:ws://localhost:7880}")
    private String livekitWsUrl;

    @Value("${livekit.api-key:}")
    private String livekitApiKey;

    // Recent activity reads lazy room/sender associations, so the whole build needs a session
    @Transactional(readOnly = true)
    public DashboardDTO getDashboardData() {
        List<DashboardDTO.ServiceHealth> serviceHealth = getServiceHealth();
        return DashboardDTO.builder()
                .realtimeMetrics(getRealtimeMetrics(serviceHealth))
                .serviceHealth(serviceHealth)
                .recentActivity(getRecentActivity())
                .serverResources(getServerResources())
                .build();
    }

    private DashboardDTO.RealtimeMetrics getRealtimeMetrics(List<DashboardDTO.ServiceHealth> serviceHealth) {
        // Connected users (ONLINE or AWAY). The stored status is kept in line with live presence by
        // PresenceService (socket sessions, heartbeats and the presence sweep).
        int usersOnline = (int) userRepository.countByStatusNot(User.UserStatus.OFFLINE);

        // Messages in last hour
        Instant oneHourAgo = Instant.now().minus(1, ChronoUnit.HOURS);
        // Aggregated in the database; loading the messages table into memory does not survive real data volumes
        int messagesLastHour = (int) messageRepository.countCreatedAfter(oneHourAgo);

        // Active conversations (count distinct rooms with recent messages)
        int activeConversations = (int) messageRepository.countRoomsWithMessagesAfter(oneHourAgo);

        // Critical alerts = dependencies whose health check fails
        int criticalAlerts = (int) serviceHealth.stream()
                .filter(service -> !"healthy".equals(service.getStatus()))
                .count();

        return DashboardDTO.RealtimeMetrics.builder()
                .usersOnline(usersOnline)
                .messagesLastHour(messagesLastHour)
                .activeConversations(activeConversations)
                .criticalAlerts(criticalAlerts)
                .build();
    }

    private List<DashboardDTO.ServiceHealth> getServiceHealth() {
        List<DashboardDTO.ServiceHealth> services = new ArrayList<>();
        Instant now = Instant.now();

        // MySQL
        boolean mysqlHealthy = testMySQLConnection();
        services.add(DashboardDTO.ServiceHealth.builder()
                .name("MySQL")
                .status(mysqlHealthy ? "healthy" : "down")
                .version(mysqlHealthy ? getMySQLVersion() : "unknown")
                .lastChecked(now)
                .message(mysqlHealthy ? "Database operational" : "Connection failed")
                .build());

        // Redis
        boolean redisHealthy = testRedisConnection();
        services.add(DashboardDTO.ServiceHealth.builder()
                .name("Redis")
                .status(redisHealthy ? "healthy" : "down")
                .version(redisHealthy ? getRedisVersion() : "unknown")
                .lastChecked(now)
                .message(redisHealthy ? "Cache operational" : "Connection failed")
                .build());

        // S3-compatible object storage
        boolean s3Healthy = testS3Connection();
        services.add(DashboardDTO.ServiceHealth.builder()
                .name("Object Storage")
                .status(s3Healthy ? "healthy" : "down")
                .version("S3")
                .lastChecked(now)
                .message(s3Healthy ? "Storage operational" : "Connection failed")
                .build());

        // Keycloak
        boolean keycloakHealthy = testKeycloakConnection();
        services.add(DashboardDTO.ServiceHealth.builder()
                .name("Keycloak")
                .status(keycloakHealthy ? "healthy" : "down")
                // Keycloak does not expose its version to an unauthenticated client
                .version(null)
                .lastChecked(now)
                .message(keycloakHealthy ? "Authentication operational" : "Connection failed")
                .build());

        // LiveKit
        boolean livekitHealthy = testLiveKitConnection();
        services.add(DashboardDTO.ServiceHealth.builder()
                .name("LiveKit")
                .status(livekitHealthy ? "healthy" : "down")
                // LiveKit's HTTP endpoint does not report a version
                .version(null)
                .lastChecked(now)
                .message(livekitHealthy ? "Video/Audio operational" : "Connection failed")
                .build());

        return services;
    }

    private List<DashboardDTO.RecentActivity> getRecentActivity() {
        List<DashboardDTO.RecentActivity> activities = new ArrayList<>();
        Instant tenMinutesAgo = Instant.now().minus(10, ChronoUnit.MINUTES);

        // Get recent messages
        messageRepository.findRecentWithRoomAndSender(tenMinutesAgo, PageRequest.of(0, RECENT_ACTIVITY_LIMIT))
                .forEach(message -> {
                    String roomName = message.getRoom() != null ? message.getRoom().getName() : "Unknown";
                    String username = message.getSender() != null ? message.getSender().getUsername() : "Unknown";

                    activities.add(DashboardDTO.RecentActivity.builder()
                            .type("message_sent")
                            .description("sent a message in " + roomName)
                            .timestamp(message.getCreatedAt())
                            .username(username)
                            .severity("info")
                            .build());
                });

        return activities;
    }

    private DashboardDTO.ServerResources getServerResources() {
        MemoryMXBean memoryBean = ManagementFactory.getMemoryMXBean();
        long usedMemory = memoryBean.getHeapMemoryUsage().getUsed();
        long maxMemory = memoryBean.getHeapMemoryUsage().getMax();
        double memoryUsage = (double) usedMemory / maxMemory * 100;

        // Disk usage calculation
        double diskUsage = calculateDiskUsage();

        return DashboardDTO.ServerResources.builder()
                .cpuUsage(processCpuPercent())
                .memoryUsage(memoryUsage)
                .memoryTotal(maxMemory)
                .memoryUsed(usedMemory)
                .diskUsage(diskUsage)
                .build();
    }

    /**
     * Recent CPU load of this backend process as a percentage of all CPUs available to the JVM (container
     * limits included), or null when the platform does not report it (negative value from the MXBean).
     */
    static Double processCpuPercent() {
        if (ManagementFactory.getOperatingSystemMXBean() instanceof com.sun.management.OperatingSystemMXBean os) {
            double load = os.getProcessCpuLoad();
            return load >= 0 ? load * 100 : null;
        }
        return null;
    }

    private boolean testMySQLConnection() {
        try {
            entityManager.createNativeQuery("SELECT 1").getSingleResult();
            return true;
        } catch (Exception e) {
            log.error("MySQL connection test failed", e);
            return false;
        }
    }

    private boolean testRedisConnection() {
        try {
            redisConnectionFactory.getConnection().ping();
            return true;
        } catch (Exception e) {
            log.debug("Redis connection test failed: {}", e.getMessage());
            return false;
        }
    }

    private boolean testS3Connection() {
        try {
            HeadBucketRequest request = HeadBucketRequest.builder()
                    .bucket(s3BucketName)
                    .build();
            s3Client.headBucket(request);
            return true;
        } catch (Exception e) {
            log.error("S3 connection test failed", e);
            return false;
        }
    }

    private boolean testKeycloakConnection() {
        try {
            // Test Keycloak by making a GET request to the issuer URI
            String wellKnownUrl = keycloakIssuerUri + "/.well-known/openid-configuration";
            restTemplate.getForObject(wellKnownUrl, String.class);
            return true;
        } catch (Exception e) {
            log.error("Keycloak connection test failed", e);
            return false;
        }
    }

    private boolean testLiveKitConnection() {
        try {
            if (livekitApiKey == null || livekitApiKey.isEmpty() || livekitApiKey.equals("your-api-key")) {
                log.debug("LiveKit API key not configured");
                return false;
            }
            // For LiveKit, we'll do a simple HTTP health check
            // Convert ws:// to http:// for health check
            String httpUrl = livekitWsUrl.replace("ws://", "http://").replace("wss://", "https://");

            // Set short timeout for health check
            org.springframework.http.client.SimpleClientHttpRequestFactory factory =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
            factory.setConnectTimeout(2000);  // 2 seconds
            factory.setReadTimeout(2000);     // 2 seconds

            RestTemplate timeoutRestTemplate = new RestTemplate(factory);
            timeoutRestTemplate.getForObject(httpUrl, String.class);
            return true;
        } catch (Exception e) {
            log.debug("LiveKit connection test failed: {}", e.getMessage());
            return false;
        }
    }

    private String getMySQLVersion() {
        try {
            Object result = entityManager.createNativeQuery("SELECT VERSION()").getSingleResult();
            return result != null ? result.toString().split("-")[0] : "unknown";
        } catch (Exception e) {
            return "unknown";
        }
    }

    private String getRedisVersion() {
        try {
            java.util.Properties info = redisConnectionFactory.getConnection().serverCommands().info("server");
            String version = info.getProperty("redis_version");
            return version != null ? version : "unknown";
        } catch (Exception e) {
            return "unknown";
        }
    }

    private double calculateDiskUsage() {
        try {
            File root = new File("/");
            FileStore store = Files.getFileStore(Paths.get(root.getAbsolutePath()));
            long totalSpace = store.getTotalSpace();
            long usableSpace = store.getUsableSpace();
            long usedSpace = totalSpace - usableSpace;
            return (double) usedSpace / totalSpace * 100;
        } catch (Exception e) {
            log.error("Disk usage calculation failed", e);
            return 0.0;
        }
    }
}
