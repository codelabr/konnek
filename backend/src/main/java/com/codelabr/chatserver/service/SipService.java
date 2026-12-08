package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.SipConfiguration;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.domain.UserServiceCode;
import com.codelabr.chatserver.dto.SipConfigurationDTO;
import com.codelabr.chatserver.dto.SipConfigurationRequest;
import com.codelabr.chatserver.dto.UserServiceCodeDTO;
import com.codelabr.chatserver.dto.UserServiceCodeRequest;
import com.codelabr.chatserver.repository.SipConfigurationRepository;
import com.codelabr.chatserver.repository.UserServiceCodeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SipService {

    private final SipConfigurationRepository configRepository;
    private final UserServiceCodeRepository serviceCodeRepository;
    private final UserService userService;

    // ==================== SIP Configuration ====================

    /**
     * Get the active SIP configuration (for users with service code)
     * The SIP URI is constructed using the user's service code as the extension
     */
    @Transactional(readOnly = true)
    public Optional<SipConfigurationDTO> getActiveConfiguration(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        log.info("Getting SIP configuration for user: {} (id: {})", user.getUsername(), user.getId());

        // Get user's active service code
        Optional<UserServiceCode> userServiceCode = serviceCodeRepository.findActiveByUserId(user.getId());
        if (userServiceCode.isEmpty()) {
            log.warn("User {} does not have an active service code", user.getUsername());
            return Optional.empty();
        }

        log.info("User {} has service code: {}", user.getUsername(), userServiceCode.get().getServiceCode());

        Optional<SipConfiguration> activeConfig = configRepository.findByActiveTrue();
        if (activeConfig.isEmpty()) {
            log.warn("No active SIP configuration found");
            return Optional.empty();
        }

        SipConfiguration config = activeConfig.get();
        log.info("Active SIP config found: name={}, sipUri={}, wsServer={}",
                config.getName(), config.getSipUri(), config.getWsServer());

        // Each extension registers with its own password; the shared configuration password is never sent
        SipConfigurationDTO dto = SipConfigurationDTO.fromEntity(config);
        String sipPassword = userServiceCode.get().getSipPassword();
        if (sipPassword == null || sipPassword.isEmpty()) {
            log.warn("User {} has a service code but no SIP password; SIP registration will be unavailable",
                    user.getUsername());
        }
        dto.setPassword(sipPassword);

        // Construct the full SIP URI using the user's service code
        // The sipUri in config stores the domain (e.g., "report-linhanh.dxws.io")
        // We construct: sip:{serviceCode}@{domain}
        String serviceCode = userServiceCode.get().getServiceCode();
        String domain = extractDomain(config.getSipUri());
        String fullSipUri = "sip:" + serviceCode + "@" + domain;
        dto.setSipUri(fullSipUri);

        log.info("Constructed SIP URI for user {}: {}", user.getUsername(), fullSipUri);

        return Optional.of(dto);
    }

    /**
     * Extract domain from SIP URI
     * Handles formats like: "sip:user@domain", "domain", "@domain"
     */
    private String extractDomain(String sipUri) {
        if (sipUri == null || sipUri.isEmpty()) {
            return sipUri;
        }

        // Remove sip: prefix if present
        String uri = sipUri;
        if (uri.toLowerCase().startsWith("sip:")) {
            uri = uri.substring(4);
        }

        // Extract domain part (after @)
        int atIndex = uri.indexOf('@');
        if (atIndex >= 0) {
            return uri.substring(atIndex + 1);
        }

        // If no @, assume the whole string is the domain
        return uri;
    }

    /**
     * Get SIP configuration without password (for admin view)
     */
    @Transactional(readOnly = true)
    public Optional<SipConfigurationDTO> getConfiguration() {
        return configRepository.findByActiveTrue()
                .map(SipConfigurationDTO::fromEntity);
    }

    /**
     * Create or update SIP configuration (admin only)
     */
    @Transactional
    public SipConfigurationDTO saveConfiguration(String keycloakId, SipConfigurationRequest request) {
        User admin = userService.findByKeycloakId(keycloakId);

        // Deactivate existing configurations
        configRepository.findAll().forEach(config -> {
            config.setActive(false);
            configRepository.save(config);
        });

        // Create new active configuration
        SipConfiguration config = SipConfiguration.builder()
                .name(request.getName())
                .sipUri(request.getSipUri())
                .wsServer(request.getWsServer())
                .description(request.getDescription())
                .active(true)
                .updatedBy(admin)
                .build();

        SipConfiguration saved = configRepository.save(config);
        log.info("SIP configuration updated by admin {}", admin.getUsername());

        return SipConfigurationDTO.fromEntity(saved);
    }

    // ==================== User Service Codes ====================

    /**
     * Get the current user's active service code
     */
    @Transactional(readOnly = true)
    public Optional<UserServiceCodeDTO> getMyServiceCode(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        return serviceCodeRepository.findActiveByUserId(user.getId())
                .map(UserServiceCodeDTO::fromEntity);
    }

    /**
     * Get a user's active service code by user ID (for admin)
     */
    @Transactional(readOnly = true)
    public Optional<UserServiceCodeDTO> getServiceCodeByUserId(Long userId) {
        return serviceCodeRepository.findActiveByUserId(userId)
                .map(UserServiceCodeDTO::fromEntity);
    }

    /**
     * Check if user has SIP access
     */
    @Transactional(readOnly = true)
    public boolean hasSipAccess(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        return serviceCodeRepository.hasActiveServiceCode(user.getId()) &&
               configRepository.hasActiveConfiguration();
    }

    /**
     * Check if a specific user has SIP access
     */
    @Transactional(readOnly = true)
    public boolean hasSipAccess(Long userId) {
        return serviceCodeRepository.hasActiveServiceCode(userId) &&
               configRepository.hasActiveConfiguration();
    }

    /**
     * Assign service code to a user (admin only)
     */
    @Transactional
    public UserServiceCodeDTO assignServiceCode(String adminKeycloakId, UserServiceCodeRequest request) {
        return assignServiceCode(adminKeycloakId, request.getUserId(), request.getServiceCode(),
                request.getDescription(), request.getSipPassword());
    }

    /**
     * Assign service code to a user by userId (admin only)
     */
    @Transactional
    public UserServiceCodeDTO assignServiceCode(String adminKeycloakId, Long userId, String code, String sipPassword) {
        return assignServiceCode(adminKeycloakId, userId, code, null, sipPassword);
    }

    /**
     * Assign service code to a user with optional description (admin only)
     * This deletes any existing service codes for the user before assigning the new one
     */
    @Transactional
    public UserServiceCodeDTO assignServiceCode(String adminKeycloakId, Long userId, String code, String description,
                                                String sipPassword) {
        User admin = userService.findByKeycloakId(adminKeycloakId);
        User targetUser = userService.findById(userId);

        // Delete existing service codes for this user
        List<UserServiceCode> existingCodes = serviceCodeRepository.findByUserIdOrderByCreatedAtDesc(targetUser.getId());

        // A blank password keeps the current one, but only for the same extension: a new extension needs its own
        String effectiveSipPassword = (sipPassword != null && !sipPassword.isBlank()) ? sipPassword : null;
        if (effectiveSipPassword == null) {
            effectiveSipPassword = existingCodes.stream()
                    .filter(existing -> code.equals(existing.getServiceCode()))
                    .map(UserServiceCode::getSipPassword)
                    .filter(existing -> existing != null && !existing.isEmpty())
                    .findFirst()
                    .orElse(null);
        }

        if (!existingCodes.isEmpty()) {
            serviceCodeRepository.deleteAll(existingCodes);
        }

        // Create new service code assignment
        UserServiceCode serviceCode = UserServiceCode.builder()
                .user(targetUser)
                .serviceCode(code)
                .active(true)
                .assignedAt(Instant.now())
                .assignedBy(admin)
                .description(description)
                .sipPassword(effectiveSipPassword)
                .build();

        UserServiceCode saved = serviceCodeRepository.save(serviceCode);
        log.info("Service code {} assigned to user {} by admin {}",
                code, targetUser.getUsername(), admin.getUsername());

        return UserServiceCodeDTO.fromEntity(saved);
    }

    /**
     * Revoke service code from a user (admin only)
     * This deletes all service code records for the user
     */
    @Transactional
    public void revokeServiceCode(String adminKeycloakId, Long userId) {
        User admin = userService.findByKeycloakId(adminKeycloakId);
        User targetUser = userService.findById(userId);

        List<UserServiceCode> serviceCodes = serviceCodeRepository.findByUserIdOrderByCreatedAtDesc(targetUser.getId());
        if (!serviceCodes.isEmpty()) {
            serviceCodeRepository.deleteAll(serviceCodes);
            log.info("Service code(s) deleted from user {} by admin {}",
                    targetUser.getUsername(), admin.getUsername());
        }
    }

    /**
     * Get all service code assignments (admin only)
     */
    @Transactional(readOnly = true)
    public List<UserServiceCodeDTO> getAllServiceCodes() {
        return serviceCodeRepository.findAll()
                .stream()
                .map(UserServiceCodeDTO::fromEntity)
                .collect(Collectors.toList());
    }
}
