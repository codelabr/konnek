package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.UserDTO;
import com.codelabr.chatserver.dto.UserServiceCodeDTO;
import com.codelabr.chatserver.repository.UserRepository;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.service.ChatUserSearchService;
import com.codelabr.chatserver.service.ContactCacheService;
import com.codelabr.chatserver.service.PresenceService;
import com.codelabr.chatserver.service.SipService;
import com.codelabr.chatserver.service.StrangerSearchService;
import com.codelabr.chatserver.service.UserService;
import com.codelabr.chatserver.service.UserVisibilityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Service code (SIP extension) changes through PUT /api/users/{id}/admin: ADMIN only, only when changed, audited. */
class UserControllerServiceCodeTest {

    private static final long TARGET_ID = 42L;

    private UserService userService;
    private AuditService auditService;
    private SipService sipService;
    private UserController controller;
    private final Jwt jwt = Jwt.withTokenValue("t").header("alg", "none").subject("kc-actor").build();

    @BeforeEach
    void setUp() {
        userService = mock(UserService.class);
        auditService = mock(AuditService.class);
        sipService = mock(SipService.class);
        controller = new UserController(userService, auditService, mock(PresenceService.class),
                mock(ContactCacheService.class), mock(UserRepository.class), mock(UserSettingsRepository.class),
                mock(ChatUserSearchService.class), mock(StrangerSearchService.class), sipService,
                mock(UserVisibilityService.class));

        User target = mock(User.class);
        when(target.getRoles()).thenReturn(Set.of(User.UserRole.KONNEK_USER));
        when(userService.findById(TARGET_ID)).thenReturn(target);
        when(userService.updateUserByAdmin(eq(TARGET_ID), any())).thenReturn(new UserDTO());
    }

    private void actingAs(User.UserRole role) {
        User actor = mock(User.class);
        when(actor.getRoles()).thenReturn(Set.of(role));
        when(userService.getOrCreateUser(jwt)).thenReturn(actor);
    }

    private void currentCode(String code) {
        when(sipService.getServiceCodeByUserId(TARGET_ID)).thenReturn(code == null
                ? Optional.empty()
                : Optional.of(UserServiceCodeDTO.builder().serviceCode(code).build()));
    }

    private static UserController.AdminUpdateUserRequest request(String serviceCode, String sipPassword) {
        return new UserController.AdminUpdateUserRequest("Alice", "", null, null, null, serviceCode, sipPassword);
    }

    @Test
    void moderatorCannotChangeTheServiceCodeAndNothingIsWritten() {
        actingAs(User.UserRole.KONNEK_MODERATOR);
        currentCode("1001");

        var response = controller.updateUserByAdmin(jwt, TARGET_ID, request("2002", null));

        assertThat(response.getStatusCode().value()).isEqualTo(403);
        verify(userService, never()).updateUserByAdmin(anyLong(), any());
        verify(sipService, never()).assignServiceCode(anyString(), anyLong(), anyString(), any());
        verify(sipService, never()).revokeServiceCode(anyString(), anyLong());
    }

    @Test
    void moderatorCannotRevokeTheServiceCode() {
        actingAs(User.UserRole.KONNEK_MODERATOR);
        currentCode("1001");

        var response = controller.updateUserByAdmin(jwt, TARGET_ID, request("", null));

        assertThat(response.getStatusCode().value()).isEqualTo(403);
        verify(sipService, never()).revokeServiceCode(anyString(), anyLong());
    }

    @Test
    void moderatorCanEditProfileFieldsWhenTheServiceCodeIsOmittedOrUnchanged() {
        actingAs(User.UserRole.KONNEK_MODERATOR);
        currentCode("1001");

        assertThat(controller.updateUserByAdmin(jwt, TARGET_ID, request(null, null)).getStatusCode().value())
                .isEqualTo(200);
        assertThat(controller.updateUserByAdmin(jwt, TARGET_ID, request("1001", null)).getStatusCode().value())
                .isEqualTo(200);
        verify(sipService, never()).assignServiceCode(anyString(), anyLong(), anyString(), any());
        verify(sipService, never()).revokeServiceCode(anyString(), anyLong());
    }

    @Test
    void adminChangingTheCodeAssignsItAndRecordsTheAssignment() {
        actingAs(User.UserRole.KONNEK_ADMIN);
        currentCode("1001");

        var response = controller.updateUserByAdmin(jwt, TARGET_ID, request("2002", null));

        assertThat(response.getStatusCode().value()).isEqualTo(200);
        verify(sipService).assignServiceCode("kc-actor", TARGET_ID, "2002", null);
        verify(auditService).record(AuditService.SIP_SERVICE_CODE_ASSIGNED, "USER", TARGET_ID, Map.of(
                "serviceCode", "2002", "previousServiceCode", "1001", "sipPasswordChanged", false));
    }

    @Test
    void adminSavingTheSameCodeDoesNotTouchIt() {
        actingAs(User.UserRole.KONNEK_ADMIN);
        currentCode("1001");

        controller.updateUserByAdmin(jwt, TARGET_ID, request("1001", ""));

        verify(sipService, never()).assignServiceCode(anyString(), anyLong(), anyString(), any());
        verify(auditService, never()).record(eq(AuditService.SIP_SERVICE_CODE_ASSIGNED), anyString(), any(), any());
    }

    @Test
    void adminClearingTheCodeRevokesItAndRecordsTheRevocation() {
        actingAs(User.UserRole.KONNEK_ADMIN);
        currentCode("1001");

        controller.updateUserByAdmin(jwt, TARGET_ID, request("", null));

        verify(sipService).revokeServiceCode("kc-actor", TARGET_ID);
        verify(auditService).record(AuditService.SIP_SERVICE_CODE_REVOKED, "USER", TARGET_ID,
                Map.of("serviceCode", "1001"));
    }

    @Test
    void omittedCodeLeavesAnAssignedCodeAlone() {
        actingAs(User.UserRole.KONNEK_ADMIN);
        currentCode("1001");

        controller.updateUserByAdmin(jwt, TARGET_ID, request(null, null));

        verify(sipService, never()).revokeServiceCode(anyString(), anyLong());
        verify(sipService, never()).assignServiceCode(anyString(), anyLong(), anyString(), isNull());
    }

    @Test
    void changeRules() {
        assertThat(UserController.ServiceCodeChange.of(null, null, false)).isEqualTo(UserController.ServiceCodeChange.NONE);
        assertThat(UserController.ServiceCodeChange.of(null, "", false)).isEqualTo(UserController.ServiceCodeChange.NONE);
        assertThat(UserController.ServiceCodeChange.of(null, "7", false)).isEqualTo(UserController.ServiceCodeChange.ASSIGN);
        assertThat(UserController.ServiceCodeChange.of("7", "7", true)).isEqualTo(UserController.ServiceCodeChange.ASSIGN);
        assertThat(UserController.ServiceCodeChange.of("7", null, true)).isEqualTo(UserController.ServiceCodeChange.ASSIGN);
        assertThat(UserController.ServiceCodeChange.of("7", "", false)).isEqualTo(UserController.ServiceCodeChange.REVOKE);
    }
}
