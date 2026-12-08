package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.dto.PageResponseDTO;
import com.codelabr.chatserver.security.RateLimit;
import com.codelabr.chatserver.service.UserVisibilityService;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.ChatUserSearchResponse;
import com.codelabr.chatserver.dto.StrangerSearchResponse;
import com.codelabr.chatserver.dto.UserDTO;
import com.codelabr.chatserver.dto.UserServiceCodeDTO;
import com.codelabr.chatserver.dto.AdminUserDetailDTO;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.service.ChatUserSearchService;
import com.codelabr.chatserver.service.ContactCacheService;
import com.codelabr.chatserver.service.PresenceService;
import com.codelabr.chatserver.service.SipService;
import com.codelabr.chatserver.service.StrangerSearchService;
import com.codelabr.chatserver.service.UserService;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import com.codelabr.chatserver.domain.User.Gender;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    private final AuditService auditService;
    private final PresenceService presenceService;
    private final ContactCacheService contactCacheService;
    private final UserRepository userRepository;
    private final UserSettingsRepository userSettingsRepository;
    private final ChatUserSearchService chatUserSearchService;
    private final StrangerSearchService strangerSearchService;
    private final SipService sipService;
    private final UserVisibilityService userVisibilityService;

    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserDTO> getCurrentUser(@AuthenticationPrincipal Jwt jwt) {
        // Get or create user and convert to DTO directly (single transaction)
        var user = userService.getOrCreateUser(jwt);
        return ResponseEntity.ok(UserDTO.fromEntity(user));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<PageResponseDTO<UserDTO>> getAllUsers(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) User.UserStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        return ResponseEntity.ok(userService.searchUsersForAdmin(search, status, page, size));
    }

    @PatchMapping("/{id}/enabled")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<?> toggleUserEnabled(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id,
            @RequestBody ToggleEnabledRequest request) {
        User currentUser = userService.getOrCreateUser(jwt);

        // Rule 1: Cannot disable yourself
        if (currentUser.getId().equals(id)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "self_action", "message", "You cannot disable your own account"));
        }

        User targetUser = userService.findById(id);

        // Rule 2: Moderators cannot enable/disable admins or other moderators
        boolean isCurrentUserAdmin = currentUser.getRoles().contains(User.UserRole.KONNEK_ADMIN);
        boolean isTargetUserAdmin = targetUser.getRoles().contains(User.UserRole.KONNEK_ADMIN);
        boolean isTargetUserModerator = targetUser.getRoles().contains(User.UserRole.KONNEK_MODERATOR);

        if (!isCurrentUserAdmin && (isTargetUserAdmin || isTargetUserModerator)) {
            return ResponseEntity.status(403)
                    .body(Map.of("error", "insufficient_permission", "message", "You do not have permission to modify this user"));
        }

        UserDTO updatedUser = userService.setUserEnabled(id, request.enabled());
        auditService.record(request.enabled() ? AuditService.USER_ENABLED : AuditService.USER_DISABLED,
                "USER", id, Map.of("username", targetUser.getUsername()));
        return ResponseEntity.ok(updatedUser);
    }

    record ToggleEnabledRequest(boolean enabled) {}

    /**
     * Get user details with service code for admin editing
     */
    @GetMapping("/{id}/admin")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<?> getUserForAdmin(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        User currentUser = userService.getOrCreateUser(jwt);
        User targetUser = userService.findById(id);

        // Moderators cannot view/edit admins or other moderators
        boolean isCurrentUserAdmin = currentUser.getRoles().contains(User.UserRole.KONNEK_ADMIN);
        boolean isTargetUserAdmin = targetUser.getRoles().contains(User.UserRole.KONNEK_ADMIN);
        boolean isTargetUserModerator = targetUser.getRoles().contains(User.UserRole.KONNEK_MODERATOR);

        if (!isCurrentUserAdmin && (isTargetUserAdmin || isTargetUserModerator)) {
            return ResponseEntity.status(403)
                    .body(Map.of("error", "insufficient_permission", "message", "You do not have permission to view this user"));
        }

        UserDTO userDTO = UserDTO.fromEntity(targetUser);
        UserServiceCodeDTO serviceCodeDTO = sipService.getServiceCodeByUserId(id).orElse(null);

        return ResponseEntity.ok(AdminUserDetailDTO.of(userDTO, serviceCodeDTO));
    }

    /**
     * Update user information by admin (including service code)
     */
    @PutMapping("/{id}/admin")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<?> updateUserByAdmin(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id,
            @RequestBody AdminUpdateUserRequest request) {
        User currentUser = userService.getOrCreateUser(jwt);
        User targetUser = userService.findById(id);

        // Moderators cannot edit admins or other moderators
        boolean isCurrentUserAdmin = currentUser.getRoles().contains(User.UserRole.KONNEK_ADMIN);
        boolean isTargetUserAdmin = targetUser.getRoles().contains(User.UserRole.KONNEK_ADMIN);
        boolean isTargetUserModerator = targetUser.getRoles().contains(User.UserRole.KONNEK_MODERATOR);

        if (!isCurrentUserAdmin && (isTargetUserAdmin || isTargetUserModerator)) {
            return ResponseEntity.status(403)
                    .body(Map.of("error", "insufficient_permission", "message", "You do not have permission to modify this user"));
        }

        String requestedCode = request.serviceCode() == null ? null : request.serviceCode().trim();
        if (requestedCode != null && !requestedCode.isEmpty() && !requestedCode.matches("^\\d+$")) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "invalid_service_code", "message", "Service code must contain only digits"));
        }
        boolean newSipPassword = request.sipPassword() != null && !request.sipPassword().isBlank();
        String currentCode = sipService.getServiceCodeByUserId(id).map(UserServiceCodeDTO::getServiceCode).orElse(null);
        ServiceCodeChange change = ServiceCodeChange.of(currentCode, requestedCode, newSipPassword);

        // The SIP extension is telephony configuration: only admins may change it (checked before any write)
        if (change != ServiceCodeChange.NONE && !isCurrentUserAdmin) {
            return ResponseEntity.status(403)
                    .body(Map.of("error", "insufficient_permission",
                            "message", "Only administrators can change a user's service code"));
        }

        UserDTO updatedUser = userService.updateUserByAdmin(id, request);
        auditService.record(AuditService.USER_UPDATED, "USER", id, Map.of());

        switch (change) {
            case ASSIGN -> {
                String code = requestedCode == null || requestedCode.isEmpty() ? currentCode : requestedCode;
                sipService.assignServiceCode(jwt.getSubject(), id, code, request.sipPassword());
                // The extension number is not secret; the SIP password never goes into the audit trail
                auditService.record(AuditService.SIP_SERVICE_CODE_ASSIGNED, "USER", id, Map.of(
                        "serviceCode", code,
                        "previousServiceCode", currentCode == null ? "" : currentCode,
                        "sipPasswordChanged", newSipPassword));
            }
            case REVOKE -> {
                sipService.revokeServiceCode(jwt.getSubject(), id);
                auditService.record(AuditService.SIP_SERVICE_CODE_REVOKED, "USER", id,
                        Map.of("serviceCode", currentCode));
            }
            case NONE -> { }
        }

        UserServiceCodeDTO serviceCodeDTO = sipService.getServiceCodeByUserId(id).orElse(null);
        return ResponseEntity.ok(AdminUserDetailDTO.of(updatedUser, serviceCodeDTO));
    }

    /**
     * What an admin edit does to the user's service code. {@code null} requested code = leave it as it is,
     * blank = revoke, a value = assign; assigning the current code again only counts when a new SIP password
     * comes with it (a password alone also re-assigns the current code with that password).
     */
    enum ServiceCodeChange {
        NONE, ASSIGN, REVOKE;

        static ServiceCodeChange of(String currentCode, String requestedCode, boolean newSipPassword) {
            if (requestedCode == null) {
                return currentCode != null && newSipPassword ? ASSIGN : NONE;
            }
            if (requestedCode.isEmpty()) {
                return currentCode != null ? REVOKE : NONE;
            }
            return !requestedCode.equals(currentCode) || newSipPassword ? ASSIGN : NONE;
        }
    }

    public record AdminUpdateUserRequest(
            String displayName,
            String phone,
            String email,
            String dateOfBirth,  // String to handle empty values, parsed in service
            Gender gender,
            String serviceCode,
            // Optional: the extension's own SIP password; blank keeps the current one for the same code
            String sipPassword
    ) {}

    @PostMapping("/heartbeat")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> heartbeat(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody(required = false) HeartbeatRequest request) {
        // Ensure user exists
        userService.getOrCreateUser(jwt);
        // Update presence with activity flag
        boolean isActive = request != null && request.isActive();
        presenceService.updatePresence(jwt.getSubject(), null, isActive);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/logout")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> logout(@AuthenticationPrincipal Jwt jwt) {
        presenceService.markOffline(jwt.getSubject());
        return ResponseEntity.ok().build();
    }

    record HeartbeatRequest(boolean isActive) {}

    @RateLimit(maxRequests = 60, windowSeconds = 60, key = "users:search")
    @GetMapping("/search")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<UserDTO>> searchUsers(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String query) {
        var currentUser = userService.getOrCreateUser(jwt);
        List<UserDTO> users = userService.searchUsers(query, currentUser.getId());
        return ResponseEntity.ok(userVisibilityService.forViewer(users, currentUser.getId()));
    }

    /**
     * Search users for starting a new chat.
     * Returns friends and non-friends (others) in separate groups with pagination.
     */
    @RateLimit(maxRequests = 60, windowSeconds = 60, key = "users:search-chat")
    @GetMapping("/search-for-chat")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ChatUserSearchResponse> searchForChat(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int friendsOffset,
            @RequestParam(defaultValue = "10") int friendsLimit,
            @RequestParam(defaultValue = "0") int othersOffset,
            @RequestParam(defaultValue = "10") int othersLimit) {
        ChatUserSearchResponse response = chatUserSearchService.searchForChat(
                jwt.getSubject(),
                q,
                friendsOffset,
                friendsLimit,
                othersOffset,
                othersLimit
        );
        return ResponseEntity.ok(response);
    }

    /**
     * Search for strangers (non-friends) to send friend requests.
     * Returns users who are not already friends, along with their pending request status.
     */
    @RateLimit(maxRequests = 60, windowSeconds = 60, key = "users:search-strangers")
    @GetMapping("/search-strangers")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<StrangerSearchResponse> searchStrangers(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int offset,
            @RequestParam(defaultValue = "10") int limit) {
        StrangerSearchResponse response = strangerSearchService.searchStrangers(
                jwt.getSubject(),
                q,
                offset,
                limit
        );
        return ResponseEntity.ok(response);
    }

    @RateLimit(maxRequests = 300, windowSeconds = 60, key = "users:by-id")
    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserDTO> getUserById(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        User viewer = userService.getOrCreateUser(jwt);
        User user = userService.findById(id);

        // Check target user's privacy setting for online status
        boolean showOnlineStatus = userSettingsRepository.findShowOnlineStatusByUserId(id)
                .orElse(true); // Default to true if no settings exist

        return ResponseEntity.ok(userVisibilityService.forViewer(UserDTO.fromEntity(user, showOnlineStatus), viewer.getId()));
    }

    @PutMapping("/me")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserDTO> updateProfile(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody UpdateProfileRequest request) {
        UserDTO updatedUser = userService.updateProfile(jwt.getSubject(), request);
        return ResponseEntity.ok(updatedUser);
    }

    public record UpdateProfileRequest(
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
            Gender gender,
            String language
    ) {}

    @DeleteMapping("/me/avatar")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserDTO> removeAvatar(@AuthenticationPrincipal Jwt jwt) {
        UserDTO updatedUser = userService.removeAvatar(jwt.getSubject());
        return ResponseEntity.ok(updatedUser);
    }

    @DeleteMapping("/me/cover")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<UserDTO> removeCoverPhoto(@AuthenticationPrincipal Jwt jwt) {
        UserDTO updatedUser = userService.removeCoverPhoto(jwt.getSubject());
        return ResponseEntity.ok(updatedUser);
    }

    /**
     * Get presence status for all contacts (friends + room members).
     * Used for initial batch loading when user logs in.
     * Respects each contact's privacy setting for online status.
     */
    @GetMapping("/contacts/presence")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<ContactPresenceDTO>> getContactsPresence(@AuthenticationPrincipal Jwt jwt) {
        var currentUser = userService.getOrCreateUser(jwt);
        Long userId = currentUser.getId();

        // Get all contacts
        Set<Long> contactIds = contactCacheService.getUserContacts(userId);

        if (contactIds.isEmpty()) {
            return ResponseEntity.ok(List.of());
        }

        // Get contacts who have hidden their online status
        Set<Long> hiddenStatusUserIds = userSettingsRepository.findUserIdsWithHiddenOnlineStatus(contactIds);

        // Fetch user details for all contacts
        List<User> contacts = userRepository.findByIds(contactIds);

        // Map to presence DTOs, respecting privacy settings
        List<ContactPresenceDTO> presenceList = contacts.stream()
                .map(user -> {
                    boolean hasHiddenStatus = hiddenStatusUserIds.contains(user.getId());
                    if (hasHiddenStatus) {
                        // User has hidden online status - always show as OFFLINE
                        return new ContactPresenceDTO(user.getId(), "OFFLINE", null);
                    }
                    return new ContactPresenceDTO(
                            user.getId(),
                            user.getStatus().name(),
                            user.getLastSeen()
                    );
                })
                .collect(Collectors.toList());

        return ResponseEntity.ok(presenceList);
    }

    record ContactPresenceDTO(Long userId, String status, Instant lastSeen) {}
}
