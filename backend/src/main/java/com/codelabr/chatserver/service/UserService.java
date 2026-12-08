package com.codelabr.chatserver.service;

import org.springframework.data.domain.Sort;
import org.springframework.data.domain.PageRequest;
import com.codelabr.chatserver.util.QueryUtils;
import com.codelabr.chatserver.dto.PageResponseDTO;
import com.codelabr.chatserver.websocket.web.WebSocketSessionRegistry;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.controller.UserController.UpdateProfileRequest;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.UserDTO;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final RoomRepository roomRepository;
    private final PlatformTransactionManager transactionManager;
    private final WebSocketSessionRegistry webSocketSessionRegistry;

    // Use setter injection with @Lazy to break circular dependency
    private SimpMessagingTemplate messagingTemplate;

    @Lazy
    @org.springframework.beans.factory.annotation.Autowired
    public void setMessagingTemplate(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Value("${spring.security.oauth2.resourceserver.jwt.client-id:chat-client}")
    private String clientId;

    /**
     * Race-safe: on a user's first login the browser fires several requests (plus the WebSocket CONNECT)
     * at once, and each may try to create the same user. The attempt runs in its own transaction; if
     * another request inserted the row first (unique keycloak_id), we re-read it in a fresh transaction,
     * which under MySQL's REPEATABLE READ is needed to see the row the other request committed.
     */
    public User getOrCreateUser(Jwt jwt) {
        TransactionTemplate newTransaction = new TransactionTemplate(transactionManager);
        newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        try {
            return newTransaction.execute(status -> findOrCreateUser(jwt));
        } catch (DataIntegrityViolationException e) {
            log.info("User {} was created concurrently by another request, reloading", jwt.getSubject());
            return newTransaction.execute(status -> findOrCreateUser(jwt));
        }
    }

    private User findOrCreateUser(Jwt jwt) {
        String keycloakId = jwt.getSubject();
        String username = jwt.getClaimAsString("preferred_username");
        String displayName = jwt.getClaimAsString("name");

        log.debug("Getting or creating user - keycloakId: {}, username: {}", keycloakId, username);

        // Try to find existing user by keycloakId
        return userRepository.findByKeycloakId(keycloakId)
                .map(existingUser -> {
                    // Only update if something actually changed to avoid optimistic locking conflicts
                    // NOTE: Do NOT set status or lastSeen here - let WebSocket/presence handle it
                    boolean needsSave = false;

                    // Sync display name if changed, but only if user hasn't set a custom display name
                    if (displayName != null && !displayName.equals(existingUser.getDisplayName())
                            && !Boolean.TRUE.equals(existingUser.getIsDisplayNameCustom())) {
                        existingUser.setDisplayName(displayName);
                        needsSave = true;
                    }

                    // Sync roles from JWT if changed
                    Set<User.UserRole> roles = extractRoles(jwt);
                    if (!roles.equals(existingUser.getRoles())) {
                        existingUser.setRoles(roles);
                        needsSave = true;
                    }

                    // Only save if something changed
                    if (needsSave) {
                        return userRepository.saveAndFlush(existingUser);
                    }
                    return existingUser;
                })
                .orElseGet(() -> {
                    log.info("Creating new user: {}", username);
                    Set<User.UserRole> roles = extractRoles(jwt);

                    // Check if username already exists (could belong to different keycloakId)
                    if (userRepository.existsByUsername(username)) {
                        log.warn("Username '{}' already exists, appending keycloakId suffix", username);
                        String uniqueUsername = username + "_" + keycloakId.substring(0, 8);
                        return createAndSaveUser(keycloakId, uniqueUsername, displayName, username, roles);
                    }

                    return createAndSaveUser(keycloakId, username, displayName, username, roles);
                });
    }

    private static final String DEFAULT_LANGUAGE = "vi";

    private User createAndSaveUser(String keycloakId, String username, String displayName,
                                    String fallbackDisplayName, Set<User.UserRole> roles) {
        // NOTE: New users start as OFFLINE - WebSocket connection will trigger ONLINE status
        // This allows proper presence broadcast when they connect
        User newUser = User.builder()
                .keycloakId(keycloakId)
                .username(username)
                .displayName(displayName != null ? displayName : fallbackDisplayName)
                .status(User.UserStatus.OFFLINE)
                .lastSeen(Instant.now())
                .roles(roles)
                .language(DEFAULT_LANGUAGE)
                .build();

        User saved = userRepository.saveAndFlush(newUser);
        log.info("Created new user with ID: {} and username: {}", saved.getId(), saved.getUsername());
        return saved;
    }

    @Transactional
    public User findByKeycloakId(String keycloakId) {
        return userRepository.findByKeycloakId(keycloakId)
                .orElseThrow(() -> new RuntimeException("User not found: " + keycloakId));
    }

    @Transactional
    public User findById(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("User not found: " + id));
    }

    @Transactional
    public UserDTO getUserDTO(String keycloakId) {
        User user = findByKeycloakId(keycloakId);
        return UserDTO.fromEntity(user);
    }

    private static final int MAX_ADMIN_PAGE_SIZE = 100;

    /** Admin user table, paginated and filtered in the database. */
    @Transactional(readOnly = true)
    public PageResponseDTO<UserDTO> searchUsersForAdmin(String search, User.UserStatus status, int page, int size) {
        String pattern = search == null || search.isBlank()
                ? null
                : "%" + QueryUtils.escapeLike(search.trim().toLowerCase()) + "%";
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_ADMIN_PAGE_SIZE),
                Sort.by("username").ascending());
        return PageResponseDTO.of(userRepository.searchForAdmin(pattern, status, pageRequest), UserDTO::fromEntity);
    }

    @Transactional
    public void updateLastSeen(String keycloakId) {
        User user = findByKeycloakId(keycloakId);
        user.setLastSeen(Instant.now());
        userRepository.save(user);
    }

    @Transactional
    public void updateStatus(String keycloakId, User.UserStatus status) {
        User user = findByKeycloakId(keycloakId);
        user.setStatus(status);
        user.setLastSeen(Instant.now());
        userRepository.save(user);
    }

    /**
     * Update user status directly using a modifying query.
     * This bypasses optimistic locking to prevent concurrent presence update conflicts.
     * Use this method for high-frequency status updates (presence heartbeats, etc.)
     */
    @Transactional
    public void updateStatusDirect(String keycloakId, User.UserStatus status) {
        int updated = userRepository.updateStatusByKeycloakId(keycloakId, status, Instant.now());
        if (updated == 0) {
            log.warn("Failed to update status for user with keycloakId: {}", keycloakId);
        }
    }

    private Set<User.UserRole> extractRoles(Jwt jwt) {
        Set<User.UserRole> roles = new HashSet<>();

        try {
            // Try extracting from resource_access (client-specific roles)
            Map<String, Object> resourceAccess = jwt.getClaim("resource_access");
            if (resourceAccess != null) {
                @SuppressWarnings("unchecked")
                Map<String, Object> clientResource = (Map<String, Object>) resourceAccess.get(clientId);
                if (clientResource != null) {
                    @SuppressWarnings("unchecked")
                    List<String> clientRoles = (List<String>) clientResource.get("roles");
                    if (clientRoles != null) {
                        addRolesFromList(clientRoles, roles);
                    }
                }
            }

            // Also extract from realm_access (realm-level roles)
            Map<String, Object> realmAccess = jwt.getClaim("realm_access");
            if (realmAccess != null) {
                @SuppressWarnings("unchecked")
                List<String> realmRoles = (List<String>) realmAccess.get("roles");
                if (realmRoles != null) {
                    addRolesFromList(realmRoles, roles);
                }
            }

            // If no roles found, default to KONNEK_USER
            if (roles.isEmpty()) {
                log.debug("No roles found in JWT, defaulting to KONNEK_USER");
                roles.add(User.UserRole.KONNEK_USER);
            }
        } catch (Exception e) {
            log.error("Failed to extract roles from JWT, defaulting to KONNEK_USER", e);
            roles.add(User.UserRole.KONNEK_USER);
        }

        return roles;
    }

    private void addRolesFromList(List<String> roleList, Set<User.UserRole> roles) {
        if (roleList.contains("KONNEK_ADMIN")) {
            roles.add(User.UserRole.KONNEK_ADMIN);
        }
        if (roleList.contains("KONNEK_MODERATOR")) {
            roles.add(User.UserRole.KONNEK_MODERATOR);
        }
        if (roleList.contains("KONNEK_USER")) {
            roles.add(User.UserRole.KONNEK_USER);
        }
    }
    @Transactional
    public List<UserDTO> searchUsers(String query, Long excludeUserId) {
        return userRepository.searchUsers(com.codelabr.chatserver.util.QueryUtils.escapeLike(query)).stream()
                .filter(user -> !user.getId().equals(excludeUserId))
                .map(UserDTO::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional
    public UserDTO setUserEnabled(Long userId, boolean enabled) {
        User user = findById(userId);
        user.setEnabled(enabled);
        User savedUser = userRepository.save(user);
        log.info("User {} (ID: {}) has been {}", user.getUsername(), userId, enabled ? "enabled" : "disabled");
        if (!enabled) {
            // A disabled account must lose its live sockets now, not when it next reconnects
            webSocketSessionRegistry.closeUserSessions(user.getKeycloakId(), "account disabled");
        }
        return UserDTO.fromEntity(savedUser);
    }

    /** Profile fields edited by an admin: {@code null} leaves a field unchanged, a blank string clears it. */
    @Transactional
    public UserDTO updateUserByAdmin(Long userId, com.codelabr.chatserver.controller.UserController.AdminUpdateUserRequest request) {
        User user = findById(userId);

        if (request.displayName() != null && !request.displayName().isBlank()) {
            user.setDisplayName(request.displayName());
            user.setIsDisplayNameCustom(true);
        }
        if (request.phone() != null) {
            user.setPhone(request.phone().isBlank() ? null : request.phone());
        }
        if (request.email() != null) {
            user.setEmail(request.email().isBlank() ? null : request.email());
        }
        // Handle dateOfBirth - parse string to LocalDate, empty string clears it
        if (request.dateOfBirth() != null) {
            if (request.dateOfBirth().isBlank()) {
                user.setDateOfBirth(null);
            } else {
                try {
                    user.setDateOfBirth(java.time.LocalDate.parse(request.dateOfBirth()));
                } catch (java.time.format.DateTimeParseException e) {
                    throw new BadRequestException("INVALID_DATE_OF_BIRTH", "Date of birth must be YYYY-MM-DD");
                }
            }
        }
        if (request.gender() != null) {
            user.setGender(request.gender());
        }

        User savedUser = userRepository.save(user);
        log.info("User {} (ID: {}) updated by admin", user.getUsername(), userId);
        return UserDTO.fromEntity(savedUser);
    }

    /**
     * Profile images may only point at files this user uploaded ("/api/media/user-avatars/{userId}-..."):
     * the old file is deleted from storage on the next upload, so accepting any URL would let users delete
     * other people's images, and would allow arbitrary external URLs (tracking pixels) in profiles.
     */
    private static String requireOwnMediaUrl(String url, String folder, Long ownerId) {
        String pattern = "^/api/media/" + folder + "/" + ownerId + "-[A-Za-z0-9-]+(\\.[A-Za-z0-9]{1,10})?$";
        if (!url.matches(pattern)) {
            throw new BadRequestException("INVALID_MEDIA_URL", "Image must be uploaded through the upload endpoint");
        }
        return url;
    }

    @Transactional
    public UserDTO updateProfile(String keycloakId, UpdateProfileRequest request) {
        User user = findByKeycloakId(keycloakId);

        if (request.displayName() != null && !request.displayName().isBlank()) {
            user.setDisplayName(request.displayName());
            user.setIsDisplayNameCustom(true); // Mark as custom so Keycloak won't overwrite it
        }
        if (request.avatarUrl() != null) {
            user.setAvatarUrl(requireOwnMediaUrl(request.avatarUrl(), "user-avatars", user.getId()));
        }
        if (request.avatarPositionX() != null) {
            int posX = Math.max(0, Math.min(100, request.avatarPositionX()));
            user.setAvatarPositionX(posX);
        }
        if (request.avatarPositionY() != null) {
            int posY = Math.max(0, Math.min(100, request.avatarPositionY()));
            user.setAvatarPositionY(posY);
        }
        if (request.avatarZoom() != null) {
            double zoom = Math.max(1.0, Math.min(3.0, request.avatarZoom()));
            user.setAvatarZoom(zoom);
        }
        if (request.coverPhotoUrl() != null) {
            user.setCoverPhotoUrl(requireOwnMediaUrl(request.coverPhotoUrl(), "user-covers", user.getId()));
        }
        if (request.coverPositionY() != null) {
            // Clamp value between 0 and 100
            int posY = Math.max(0, Math.min(100, request.coverPositionY()));
            user.setCoverPositionY(posY);
        }
        if (request.phone() != null) {
            user.setPhone(request.phone());
        }
        if (request.email() != null) {
            user.setEmail(request.email());
        }
        if (request.dateOfBirth() != null) {
            user.setDateOfBirth(request.dateOfBirth());
        }
        if (request.gender() != null) {
            user.setGender(request.gender());
        }
        if (request.language() != null && (request.language().equals("vi") || request.language().equals("en"))) {
            user.setLanguage(request.language());
        }

        User saved = userRepository.save(user);
        log.info("Updated profile for user: {}", user.getUsername());

        // Broadcast profile update to all rooms the user is in
        broadcastUserProfileUpdate(saved);

        return UserDTO.fromEntity(saved);
    }

    @Transactional
    public UserDTO removeAvatar(String keycloakId) {
        User user = findByKeycloakId(keycloakId);
        user.setAvatarUrl(null);
        user.setAvatarPositionX(50); // Reset to default center position
        user.setAvatarPositionY(50);
        user.setAvatarZoom(1.0); // Reset to default zoom level

        User saved = userRepository.save(user);
        log.info("Removed avatar for user: {}", user.getUsername());

        // Broadcast profile update to all rooms the user is in
        broadcastUserProfileUpdate(saved);

        return UserDTO.fromEntity(saved);
    }

    @Transactional
    public UserDTO removeCoverPhoto(String keycloakId) {
        User user = findByKeycloakId(keycloakId);
        user.setCoverPhotoUrl(null);
        user.setCoverPositionY(50); // Reset to default center position

        User saved = userRepository.save(user);
        log.info("Removed cover photo for user: {}", user.getUsername());

        // Broadcast profile update to all rooms the user is in
        broadcastUserProfileUpdate(saved);

        return UserDTO.fromEntity(saved);
    }

    /**
     * Broadcast a user profile update to all rooms the user is a member of.
     * This allows other participants to see updated avatars, display names, etc. in real-time.
     */
    public void broadcastUserProfileUpdate(User user) {
        UserProfileUpdate update = new UserProfileUpdate(
                user.getId(),
                user.getDisplayName(),
                user.getAvatarUrl(),
                user.getAvatarPositionX(),
                user.getAvatarPositionY(),
                user.getAvatarZoom(),
                user.getCoverPhotoUrl(),
                user.getCoverPositionY(),
                user.getPhone(),
                user.getEmail(),
                user.getDateOfBirth(),
                user.getGender() != null ? user.getGender().name() : null
        );

        // Find all rooms the user is in and broadcast to each
        List<Room> rooms = roomRepository.findAllRoomsByUserId(user.getId());
        log.info("Broadcasting profile update for user {} to {} rooms", user.getId(), rooms.size());

        for (Room room : rooms) {
            // Broadcast via STOMP for web clients
            WebSocketMessage wsMessage = WebSocketMessage.builder()
                    .type(WebSocketMessage.MessageType.USER_PROFILE_UPDATED)
                    .timestamp(Instant.now())
                    .data(update)
                    .build();

            messagingTemplate.convertAndSend("/topic/room." + room.getId(), wsMessage);
        }
    }

    /**
     * Record for user profile update WebSocket payload
     */
    public record UserProfileUpdate(
            Long userId,
            String displayName,
            String avatarUrl,
            Integer avatarPositionX,
            Integer avatarPositionY,
            Double avatarZoom,
            String coverPhotoUrl,
            Integer coverPositionY,
            String phone,
            String email,
            LocalDate dateOfBirth,
            String gender
    ) {}

    /**
     * Find a user by their phone number using normalized matching.
     * Tries multiple formats: original, normalized (0-prefix), and +84 prefix.
     *
     * @param phoneNumber The phone number to search for
     * @return The matching user, or null if not found
     */
    @Transactional(readOnly = true)
    public User findByPhoneNumber(String phoneNumber) {
        if (phoneNumber == null || phoneNumber.isBlank()) {
            return null;
        }

        String normalized = com.codelabr.chatserver.util.PhoneNumberUtils.normalize(phoneNumber);
        if (normalized.isEmpty()) {
            return null;
        }

        // Try different formats for matching
        List<String> phonesToTry = new java.util.ArrayList<>();
        phonesToTry.add(normalized);  // e.g., "0912345678"
        phonesToTry.add(phoneNumber.replaceAll("\\s+", "")); // Original without spaces

        // Also try with +84 prefix if it's a Vietnam number starting with 0
        if (normalized.startsWith("0") && normalized.length() == 10) {
            phonesToTry.add("+84" + normalized.substring(1));  // e.g., "+84912345678"
            phonesToTry.add("84" + normalized.substring(1));   // e.g., "84912345678"
        }

        // Remove duplicates
        phonesToTry = phonesToTry.stream().distinct().toList();

        List<User> matches = userRepository.findByPhoneIn(phonesToTry);
        if (!matches.isEmpty()) {
            return matches.get(0);
        }

        return null;
    }
}
