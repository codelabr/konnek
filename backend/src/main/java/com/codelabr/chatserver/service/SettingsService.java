package com.codelabr.chatserver.service;

import com.codelabr.chatserver.config.StorageProperties;
import com.codelabr.chatserver.domain.ServerConfiguration;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.AdminProfileDTO;
import com.codelabr.chatserver.dto.IntegrationSettingsDTO;
import com.codelabr.chatserver.dto.ServerSettingsDTO;
import com.codelabr.chatserver.dto.SystemInfoDTO;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.ServerConfigurationRepository;
import com.codelabr.chatserver.summary.LlmClient;
import com.codelabr.chatserver.summary.SummaryProperties;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringBootVersion;
import org.springframework.boot.info.BuildProperties;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.unit.DataSize;
import org.springframework.web.client.RestTemplate;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;

import java.lang.management.ManagementFactory;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.sql.DatabaseMetaData;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SettingsService {

    /**
     * Each node keeps a snapshot of the server settings and reloads it from the database once it is older than
     * this, so a change saved on one node reaches the others within this time.
     */
    static final Duration SETTINGS_CACHE_TTL = Duration.ofSeconds(30);
    static final int DEFAULT_TIME_LIMIT_MINUTES = 60;

    private final UserService userService;
    private final MediaRepository mediaRepository;
    private final S3Client s3Client;
    private final ServerConfigurationRepository serverConfigurationRepository;
    private final SipService sipService;
    private final StorageProperties storageProperties;
    private final RedisTemplate<String, String> redisTemplate;
    private final RestTemplate restTemplate;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectProvider<BuildProperties> buildProperties;
    private final LlmClient llmClient;
    private final SummaryProperties summaryProperties;

    @Value("${spring.servlet.multipart.max-file-size:100MB}")
    private DataSize multipartMaxFileSize = DataSize.ofMegabytes(100);

    @Value("${storage.s3.endpoint}")
    private String s3Endpoint;

    @Value("${storage.s3.bucket-name}")
    private String s3BucketName;

    @Value("${storage.s3.region}")
    private String s3Region;

    @Value("${spring.security.oauth2.resourceserver.jwt.issuer-uri}")
    private String keycloakIssuerUri;

    @Value("${spring.security.oauth2.resourceserver.jwt.jwk-set-uri}")
    private String keycloakJwkSetUri;

    @Value("${spring.security.oauth2.client.registration.keycloak.client-id}")
    private String keycloakClientId;

    @Value("${livekit.api-key:}")
    private String livekitApiKey;

    @Value("${livekit.ws-url:}")
    private String livekitWsUrl;

    @Value("${spring.data.redis.host:localhost}")
    private String redisHost;

    @Value("${spring.data.redis.port:6379}")
    private Integer redisPort;

    private final Instant applicationStartTime = Instant.now();

    private record CachedSettings(ServerSettingsDTO settings, Instant loadedAt) {
    }

    private final AtomicReference<CachedSettings> cachedSettings = new AtomicReference<>();

    @PostConstruct
    @Transactional
    public void initializeServerConfiguration() {
        ServerConfiguration config = serverConfigurationRepository.findFirstByOrderByIdAsc().orElse(null);

        if (config == null) {
            log.info("[Settings] Initializing default server configuration");
            config = serverConfigurationRepository.save(ServerConfiguration.builder()
                    .serverName("Konnek")
                    .maxFileUploadSizeMB(100L)
                    .maxMessageLength(5000)
                    .maxRoomMembers(1000)
                    .maxRoomsPerUser(100)
                    .messageRetentionDays(0)
                    .messageEditTimeLimitMinutes(DEFAULT_TIME_LIMIT_MINUTES)
                    .messageWithdrawTimeLimitMinutes(DEFAULT_TIME_LIMIT_MINUTES)
                    .autoArchiveInactiveRooms(false)
                    .inactiveThresholdDays(90)
                    .updatedBy("SYSTEM")
                    .build());
        } else if (config.getMessageEditTimeLimitMinutes() == null || config.getMessageEditTimeLimitMinutes() <= 0
                || config.getMessageWithdrawTimeLimitMinutes() == null || config.getMessageWithdrawTimeLimitMinutes() <= 0) {
            log.info("[Settings] Replacing invalid edit/withdraw time limits with {} minutes", DEFAULT_TIME_LIMIT_MINUTES);
            if (config.getMessageEditTimeLimitMinutes() == null || config.getMessageEditTimeLimitMinutes() <= 0) {
                config.setMessageEditTimeLimitMinutes(DEFAULT_TIME_LIMIT_MINUTES);
            }
            if (config.getMessageWithdrawTimeLimitMinutes() == null || config.getMessageWithdrawTimeLimitMinutes() <= 0) {
                config.setMessageWithdrawTimeLimitMinutes(DEFAULT_TIME_LIMIT_MINUTES);
            }
            config = serverConfigurationRepository.save(config);
        }

        cachedSettings.set(new CachedSettings(buildSettingsDto(config), Instant.now()));
    }

    @Transactional(readOnly = true)
    public AdminProfileDTO getAdminProfile(Jwt jwt, Collection<? extends GrantedAuthority> authorities) {
        User admin = userService.findByKeycloakId(jwt.getSubject());
        return new AdminProfileDTO(
                admin.getDisplayName(),
                jwt.getClaimAsString("email"),
                admin.getUsername(),
                admin.getAvatarUrl(),
                highestRole(authorities),
                authTime(jwt),
                admin.getKeycloakId());
    }

    static String highestRole(Collection<? extends GrantedAuthority> authorities) {
        Set<String> names = authorities == null ? Set.of() : authorities.stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
        if (names.contains("ROLE_ADMIN")) {
            return "ADMIN";
        }
        if (names.contains("ROLE_MODERATOR")) {
            return "MODERATOR";
        }
        return names.contains("ROLE_USER") ? "USER" : null;
    }

    private static Instant authTime(Jwt jwt) {
        try {
            return jwt.getClaimAsInstant("auth_time");
        } catch (IllegalArgumentException e) {
            log.debug("[Settings] Token has an unreadable auth_time claim: {}", e.getMessage());
            return null;
        }
    }

    /**
     * Current server settings, from this node's snapshot (at most {@link #SETTINGS_CACHE_TTL} old). This is the
     * accessor the enforcing services use, e.g. {@code getServerSettings().getMaxFileUploadSizeMB()}.
     */
    public ServerSettingsDTO getServerSettings() {
        CachedSettings cached = cachedSettings.get();
        if (cached != null && cached.loadedAt().plus(SETTINGS_CACHE_TTL).isAfter(Instant.now())) {
            return cached.settings();
        }
        try {
            ServerConfiguration config = serverConfigurationRepository.findFirstByOrderByIdAsc()
                    .orElseThrow(() -> new IllegalStateException("Server configuration not found"));
            ServerSettingsDTO settings = buildSettingsDto(config);
            cachedSettings.set(new CachedSettings(settings, Instant.now()));
            return settings;
        } catch (RuntimeException e) {
            if (cached != null) {
                log.warn("[Settings] Could not reload server settings, using the previous snapshot: {}", e.getMessage());
                return cached.settings();
            }
            throw e;
        }
    }

    @Transactional
    public ServerSettingsDTO updateServerSettings(String keycloakId, ServerSettingsDTO settings) {
        User admin = userService.findByKeycloakId(keycloakId);

        ServerConfiguration config = serverConfigurationRepository.findFirstByOrderByIdAsc()
                .orElseThrow(() -> new IllegalStateException("Server configuration not found"));

        config.setServerName(settings.getServerName().trim());
        config.setMaxFileUploadSizeMB(settings.getMaxFileUploadSizeMB());
        config.setMaxMessageLength(settings.getMaxMessageLength());
        config.setMaxRoomMembers(settings.getMaxRoomMembers());
        config.setMaxRoomsPerUser(settings.getMaxRoomsPerUser());
        // Empty means "keep forever", stored as 0
        config.setMessageRetentionDays(settings.getMessageRetentionDays() != null ? settings.getMessageRetentionDays() : 0);
        config.setMessageEditTimeLimitMinutes(settings.getMessageEditTimeLimitMinutes());
        config.setMessageWithdrawTimeLimitMinutes(settings.getMessageWithdrawTimeLimitMinutes());
        config.setAutoArchiveInactiveRooms(settings.getAutoArchiveInactiveRooms());
        config.setInactiveThresholdDays(settings.getInactiveThresholdDays());
        applySummarySettings(config, settings);
        config.setUpdatedBy(admin.getUsername());

        config = serverConfigurationRepository.save(config);
        ServerSettingsDTO updated = buildSettingsDto(config);
        cachedSettings.set(new CachedSettings(updated, Instant.now()));

        log.info("[Settings] Server settings updated by {}", admin.getUsername());
        return updated;
    }

    // ==================== Integrations ====================

    /** Configuration of the external services, each with the result of a live connection test. */
    public IntegrationSettingsDTO getIntegrationSettings() {
        IntegrationSettingsDTO.KeycloakSettings keycloak = IntegrationSettingsDTO.KeycloakSettings.builder()
                .realm(extractRealmFromIssuer(keycloakIssuerUri))
                .clientId(keycloakClientId)
                .issuerUri(keycloakIssuerUri)
                .jwkSetUri(keycloakJwkSetUri)
                .status(status(testKeycloakConnection()))
                .build();

        IntegrationSettingsDTO.LiveKitSettings livekit = IntegrationSettingsDTO.LiveKitSettings.builder()
                .apiKey(livekitApiKey)
                .wsUrl(livekitWsUrl)
                .status(isLiveKitConfigured() ? status(testLiveKitConnection()) : IntegrationSettingsDTO.STATUS_NOT_CONFIGURED)
                .build();

        Long currentUsage = mediaRepository.totalStorageUsed();
        IntegrationSettingsDTO.StorageSettings storage = IntegrationSettingsDTO.StorageSettings.builder()
                .endpoint(s3Endpoint)
                .bucketName(s3BucketName)
                .region(s3Region)
                .globalLimitBytes(storageProperties.getMaxStorageBytes())
                .warningThresholdPercent(storageProperties.getWarningThresholdPercent())
                .criticalThresholdPercent(storageProperties.getCriticalThresholdPercent())
                .currentUsageBytes(currentUsage != null ? currentUsage : 0L)
                .status(status(testS3Connection()))
                .build();

        IntegrationSettingsDTO.RedisSettings redis = IntegrationSettingsDTO.RedisSettings.builder()
                .host(redisHost)
                .port(redisPort)
                .status(status(testRedisConnection()))
                .build();

        IntegrationSettingsDTO.LlmSettings llm = IntegrationSettingsDTO.LlmSettings.builder()
                .baseUrl(summaryProperties.getBaseUrl())
                .model(summaryProperties.getModel())
                .status(llmStatus(llmClient.status()))
                .build();

        return IntegrationSettingsDTO.builder()
                .keycloak(keycloak)
                .livekit(livekit)
                .storage(storage)
                .redis(redis)
                .llm(llm)
                .build();
    }

    static String llmStatus(LlmClient.Status status) {
        return switch (status) {
            case CONNECTED -> IntegrationSettingsDTO.STATUS_CONNECTED;
            case UNREACHABLE -> IntegrationSettingsDTO.STATUS_UNREACHABLE;
            case NOT_CONFIGURED -> IntegrationSettingsDTO.STATUS_NOT_CONFIGURED;
            case MODEL_MISSING -> IntegrationSettingsDTO.STATUS_MODEL_MISSING;
        };
    }

    private static String status(boolean reachable) {
        return reachable ? IntegrationSettingsDTO.STATUS_CONNECTED : IntegrationSettingsDTO.STATUS_UNREACHABLE;
    }

    public Map<String, Object> testConnection(String service) {
        Map<String, Object> result = new HashMap<>();
        boolean success = switch (service.toLowerCase()) {
            case "s3", "storage" -> testS3Connection();
            case "redis" -> testRedisConnection();
            case "keycloak" -> testKeycloakConnection();
            case "livekit" -> isLiveKitConfigured() && testLiveKitConnection();
            case "sip" -> testSipConnection();
            case "llm" -> llmClient.status() == LlmClient.Status.CONNECTED;
            default -> false;
        };
        result.put("success", success);
        result.put("message", success ? "Connection successful" : "Connection failed");
        result.put("timestamp", Instant.now());
        return result;
    }

    // ==================== System info ====================

    public SystemInfoDTO getSystemInfo() {
        BuildProperties build = buildProperties.getIfAvailable();
        return SystemInfoDTO.builder()
                .applicationVersion(build != null ? build.getVersion() : null)
                .springBootVersion(SpringBootVersion.getVersion())
                .javaVersion(System.getProperty("java.version"))
                .uptimeSeconds(ManagementFactory.getRuntimeMXBean().getUptime() / 1000)
                .lastRestart(applicationStartTime)
                .databaseType(databaseProduct())
                .databaseSizeBytes(databaseSizeBytes())
                .build();
    }

    private String databaseProduct() {
        try {
            return jdbcTemplate.execute((ConnectionCallback<String>) connection -> {
                DatabaseMetaData metaData = connection.getMetaData();
                return metaData.getDatabaseProductName() + " " + metaData.getDatabaseProductVersion();
            });
        } catch (RuntimeException e) {
            log.warn("[Settings] Could not read the database product: {}", e.getMessage());
            return null;
        }
    }

    /** Data + index size of the schema the application is connected to (information_schema estimate). */
    private Long databaseSizeBytes() {
        try {
            return jdbcTemplate.queryForObject("""
                    SELECT COALESCE(SUM(data_length + index_length), 0)
                    FROM information_schema.tables
                    WHERE table_schema = DATABASE()
                    """, Long.class);
        } catch (RuntimeException e) {
            log.warn("[Settings] Could not read the database size: {}", e.getMessage());
            return null;
        }
    }

    private ServerSettingsDTO buildSettingsDto(ServerConfiguration config) {
        return withSummarySettings(ServerSettingsDTO.builder(), config)
                .serverName(config.getServerName())
                .maxFileUploadSizeMB(config.getMaxFileUploadSizeMB())
                .uploadSizeCapMB(multipartMaxFileSize != null && multipartMaxFileSize.toBytes() > 0
                        ? multipartMaxFileSize.toMegabytes() : null)
                .llmConfigured(summaryProperties.isLlmConfigured())
                .maxMessageLength(config.getMaxMessageLength())
                .maxRoomMembers(config.getMaxRoomMembers())
                .maxRoomsPerUser(config.getMaxRoomsPerUser())
                .messageRetentionDays(config.getMessageRetentionDays())
                .messageEditTimeLimitMinutes(config.getMessageEditTimeLimitMinutes())
                .messageWithdrawTimeLimitMinutes(config.getMessageWithdrawTimeLimitMinutes())
                .autoArchiveInactiveRooms(config.getAutoArchiveInactiveRooms())
                .inactiveThresholdDays(config.getInactiveThresholdDays())
                .build();
    }

    /** Copies the summary settings that are present; absent ones keep their stored value. */
    static void applySummarySettings(ServerConfiguration config, ServerSettingsDTO settings) {
        if (settings.getSummaryEnabled() != null) config.setSummaryEnabled(settings.getSummaryEnabled());
        if (settings.getSummaryIntervalMinutes() != null) config.setSummaryIntervalMinutes(settings.getSummaryIntervalMinutes());
        if (settings.getSummaryMinNewMessages() != null) config.setSummaryMinNewMessages(settings.getSummaryMinNewMessages());
        if (settings.getSummaryManualMinNewMessages() != null) config.setSummaryManualMinNewMessages(settings.getSummaryManualMinNewMessages());
        if (settings.getSummaryMaxMessagesPerSegment() != null) config.setSummaryMaxMessagesPerSegment(settings.getSummaryMaxMessagesPerSegment());
        if (settings.getSummaryMaxRoomsPerRun() != null) config.setSummaryMaxRoomsPerRun(settings.getSummaryMaxRoomsPerRun());
        if (settings.getSummaryManualPerHour() != null) config.setSummaryManualPerHour(settings.getSummaryManualPerHour());
        if (settings.getSummaryManualPerDay() != null) config.setSummaryManualPerDay(settings.getSummaryManualPerDay());
        if (settings.getSummaryRoomCooldownMinutes() != null) config.setSummaryRoomCooldownMinutes(settings.getSummaryRoomCooldownMinutes());
        if (settings.getSummaryMaxQueuedManual() != null) config.setSummaryMaxQueuedManual(settings.getSummaryMaxQueuedManual());
        if (settings.getSummaryRetentionDays() != null) config.setSummaryRetentionDays(settings.getSummaryRetentionDays());
        if (settings.getSummaryLanguage() != null) config.setSummaryLanguage(settings.getSummaryLanguage());
    }

    static ServerSettingsDTO.ServerSettingsDTOBuilder withSummarySettings(ServerSettingsDTO.ServerSettingsDTOBuilder builder,
                                                                         ServerConfiguration config) {
        return builder
                .summaryEnabled(config.getSummaryEnabled())
                .summaryIntervalMinutes(config.getSummaryIntervalMinutes())
                .summaryMinNewMessages(config.getSummaryMinNewMessages())
                .summaryManualMinNewMessages(config.getSummaryManualMinNewMessages())
                .summaryMaxMessagesPerSegment(config.getSummaryMaxMessagesPerSegment())
                .summaryMaxRoomsPerRun(config.getSummaryMaxRoomsPerRun())
                .summaryManualPerHour(config.getSummaryManualPerHour())
                .summaryManualPerDay(config.getSummaryManualPerDay())
                .summaryRoomCooldownMinutes(config.getSummaryRoomCooldownMinutes())
                .summaryMaxQueuedManual(config.getSummaryMaxQueuedManual())
                .summaryRetentionDays(config.getSummaryRetentionDays())
                .summaryLanguage(config.getSummaryLanguage());
    }

    // ==================== Connection tests ====================

    private boolean testS3Connection() {
        try {
            s3Client.headBucket(HeadBucketRequest.builder().bucket(s3BucketName).build());
            return true;
        } catch (RuntimeException e) {
            log.warn("[Settings] S3 connection test failed: {}", e.getMessage());
            return false;
        }
    }

    private boolean testRedisConnection() {
        try {
            String pong = redisTemplate.execute((RedisCallback<String>) connection -> connection.ping());
            return "PONG".equalsIgnoreCase(pong);
        } catch (RuntimeException e) {
            log.warn("[Settings] Redis connection test failed: {}", e.getMessage());
            return false;
        }
    }

    /** Fetches the realm's signing keys from the URL the backend itself uses to validate tokens. */
    private boolean testKeycloakConnection() {
        try {
            return restTemplate.getForEntity(keycloakJwkSetUri, String.class).getStatusCode().is2xxSuccessful();
        } catch (RuntimeException e) {
            log.warn("[Settings] Keycloak connection test failed: {}", e.getMessage());
            return false;
        }
    }

    private boolean isLiveKitConfigured() {
        return livekitApiKey != null && !livekitApiKey.isBlank() && livekitWsUrl != null && !livekitWsUrl.isBlank();
    }

    /** LiveKit answers HTTP on the same host and port as its WebSocket endpoint. */
    private boolean testLiveKitConnection() {
        try {
            String httpUrl = livekitWsUrl.replaceFirst("^ws://", "http://").replaceFirst("^wss://", "https://");
            return restTemplate.getForEntity(httpUrl, String.class).getStatusCode().is2xxSuccessful();
        } catch (RuntimeException e) {
            log.warn("[Settings] LiveKit connection test failed: {}", e.getMessage());
            return false;
        }
    }

    /** Opens the SIP WebSocket and sends an OPTIONS request; any SIP response counts as reachable. */
    private boolean testSipConnection() {
        try {
            var configOpt = sipService.getConfiguration();
            if (configOpt.isEmpty()) {
                log.warn("[Settings] SIP connection test failed: no active configuration");
                return false;
            }
            var config = configOpt.get();

            String wsServer = config.getWsServer();
            if (wsServer == null || wsServer.isBlank()
                    || (!wsServer.startsWith("wss://") && !wsServer.startsWith("ws://"))) {
                log.warn("[Settings] SIP connection test failed: invalid WebSocket server URL");
                return false;
            }

            String domain = extractDomainFromSipUri(config.getSipUri());
            if (domain == null) {
                log.warn("[Settings] SIP connection test failed: could not extract the domain from the SIP URI");
                return false;
            }

            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
            CompletableFuture<Boolean> resultFuture = new CompletableFuture<>();
            AtomicBoolean receivedResponse = new AtomicBoolean(false);

            String callId = UUID.randomUUID().toString().replace("-", "").substring(0, 16) + "@test";
            String branch = "z9hG4bK" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);

            // SIP OPTIONS request (RFC 3261)
            String sipOptions = String.join("\r\n",
                    "OPTIONS sip:" + domain + " SIP/2.0",
                    "Via: SIP/2.0/WSS " + domain + ";branch=" + branch + ";rport",
                    "From: <sip:test@" + domain + ">;tag=" + System.currentTimeMillis(),
                    "To: <sip:" + domain + ">",
                    "Call-ID: " + callId,
                    "CSeq: 1 OPTIONS",
                    "Contact: <sip:test@" + domain + ";transport=ws>",
                    "Accept: application/sdp",
                    "Max-Forwards: 70",
                    "User-Agent: KonnekChat-Test/1.0",
                    "Content-Length: 0",
                    "",
                    ""
            );

            WebSocket.Listener listener = new WebSocket.Listener() {
                private final StringBuilder messageBuffer = new StringBuilder();

                @Override
                public void onOpen(WebSocket webSocket) {
                    webSocket.sendText(sipOptions, true);
                    webSocket.request(1);
                }

                @Override
                public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
                    messageBuffer.append(data);
                    if (last) {
                        String message = messageBuffer.toString();
                        messageBuffer.setLength(0);
                        if (message.startsWith("SIP/2.0 ")) {
                            receivedResponse.set(true);
                            resultFuture.complete(true);
                            webSocket.sendClose(WebSocket.NORMAL_CLOSURE, "Test complete");
                        }
                    }
                    webSocket.request(1);
                    return null;
                }

                @Override
                public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
                    if (!resultFuture.isDone()) {
                        resultFuture.complete(receivedResponse.get());
                    }
                    return null;
                }

                @Override
                public void onError(WebSocket webSocket, Throwable error) {
                    log.warn("[Settings] SIP WebSocket error: {}", error.getMessage());
                    if (!resultFuture.isDone()) {
                        resultFuture.complete(false);
                    }
                }
            };

            client.newWebSocketBuilder()
                    .subprotocols("sip")
                    .connectTimeout(Duration.ofSeconds(10))
                    .buildAsync(new URI(wsServer), listener)
                    .get(10, TimeUnit.SECONDS);

            boolean result = resultFuture.get(15, TimeUnit.SECONDS);
            log.info("[Settings] SIP connection test: {}", result ? "success" : "failed");
            return result;
        } catch (TimeoutException e) {
            log.warn("[Settings] SIP connection test timed out");
            return false;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        } catch (Exception e) {
            log.warn("[Settings] SIP connection test failed: {}", e.getMessage());
            return false;
        }
    }

    private String extractDomainFromSipUri(String sipUri) {
        if (sipUri == null || sipUri.isBlank()) {
            return null;
        }
        // Formats: "sip:user@domain", "user@domain", "domain"
        String uri = sipUri.trim();
        if (uri.startsWith("sip:") || uri.startsWith("sips:")) {
            uri = uri.substring(uri.indexOf(":") + 1);
        }
        int atIndex = uri.indexOf("@");
        return atIndex >= 0 ? uri.substring(atIndex + 1) : uri;
    }

    private String extractRealmFromIssuer(String issuerUri) {
        if (issuerUri == null) {
            return null;
        }
        String[] parts = issuerUri.split("/");
        return parts.length > 0 ? parts[parts.length - 1] : null;
    }
}
