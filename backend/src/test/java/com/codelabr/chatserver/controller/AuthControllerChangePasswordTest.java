package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.config.AuthProperties;
import com.codelabr.chatserver.security.RedirectUrlPolicy;
import com.codelabr.chatserver.service.AuthTokenService;
import com.codelabr.chatserver.service.AuthTokenService.TokenData;
import com.codelabr.chatserver.websocket.web.WebSocketSessionRegistry;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Changing the password is Keycloak's UPDATE_PASSWORD application-initiated action, run through the BFF login flow. */
class AuthControllerChangePasswordTest {

    private static final String FRONTEND = "http://localhost:8088/webchat";

    private final AuthTokenService authTokenService = mock(AuthTokenService.class);
    private final AuthProperties authProperties = new AuthProperties();
    private final RedirectUrlPolicy redirectUrlPolicy = mock(RedirectUrlPolicy.class);
    private AuthController controller;

    @BeforeEach
    void setUp() {
        authProperties.setFrontendUrl(FRONTEND);
        when(redirectUrlPolicy.sanitize(anyString())).thenAnswer(invocation -> invocation.getArgument(0));
        controller = new AuthController(authTokenService, authProperties, redirectUrlPolicy, mock(JwtDecoder.class),
                mock(WebSocketSessionRegistry.class));
    }

    private static MockHttpServletRequest request() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setScheme("http");
        request.setServerName("localhost");
        request.setServerPort(8088);
        return request;
    }

    @Test
    void changePasswordRedirectsToKeycloakWithTheActionAndKeepsTheSession() throws Exception {
        when(authTokenService.getAuthorizationUrl(eq("http://localhost:8088/api/auth/callback"), anyString(),
                eq(AuthTokenService.UPDATE_PASSWORD_ACTION), eq("es"))).thenReturn("http://kc/auth?kc_action=UPDATE_PASSWORD");
        MockHttpServletResponse response = new MockHttpServletResponse();

        controller.changePassword(request(), response, FRONTEND + "/", "es");

        assertThat(response.getRedirectedUrl()).isEqualTo("http://kc/auth?kc_action=UPDATE_PASSWORD");
        assertThat(response.getHeaders("Set-Cookie")).anyMatch(c -> c.startsWith("KONNEK_OAUTH_STATE="));
        // The user stays signed in if they cancel or abandon the Keycloak page
        verify(authTokenService, never()).clearTokenCookie(any());
    }

    @Test
    void callbackReportsTheActionResultToTheApp() throws Exception {
        when(authTokenService.exchangeCodeForTokens(eq("code"), anyString()))
                .thenReturn(new TokenData("a", "r", 1L, "Bearer"));
        MockHttpServletRequest request = request();
        request.setCookies(new Cookie("KONNEK_OAUTH_STATE", "s1"));
        MockHttpServletResponse response = new MockHttpServletResponse();

        controller.callback(request, response, "code", "s1", null, null, "success");

        assertThat(response.getRedirectedUrl()).isEqualTo(FRONTEND + "?passwordChange=success");
    }

    @Test
    void callbackIgnoresUnknownActionStatus() throws Exception {
        when(authTokenService.exchangeCodeForTokens(eq("code"), anyString()))
                .thenReturn(new TokenData("a", "r", 1L, "Bearer"));
        MockHttpServletRequest request = request();
        request.setCookies(new Cookie("KONNEK_OAUTH_STATE", "s1"));
        MockHttpServletResponse response = new MockHttpServletResponse();

        controller.callback(request, response, "code", "s1", null, null, "<script>");

        assertThat(response.getRedirectedUrl()).isEqualTo(FRONTEND);
    }

    @Test
    void replayedCodeWithAStillValidSessionGoesBackToTheApp() throws Exception {
        // Back button after a finished change-password page: Keycloak redirects again with the used code
        when(authTokenService.exchangeCodeForTokens(eq("used"), anyString()))
                .thenThrow(new IllegalStateException("invalid_code"));
        MockHttpServletRequest request = request();
        request.setCookies(new Cookie("KONNEK_OAUTH_STATE", "s1"));
        when(authTokenService.getTokenFromCookie(request))
                .thenReturn(java.util.Optional.of(new TokenData("a", "r", Long.MAX_VALUE, "Bearer")));
        MockHttpServletResponse response = new MockHttpServletResponse();

        controller.callback(request, response, "used", "s1", null, null, null);

        assertThat(response.getRedirectedUrl()).isEqualTo(FRONTEND);
    }

    @Test
    void failedExchangeWithoutASessionStillReportsTheError() throws Exception {
        when(authTokenService.exchangeCodeForTokens(eq("used"), anyString()))
                .thenThrow(new IllegalStateException("invalid_code"));
        MockHttpServletRequest request = request();
        request.setCookies(new Cookie("KONNEK_OAUTH_STATE", "s1"));
        when(authTokenService.getTokenFromCookie(request)).thenReturn(java.util.Optional.empty());
        MockHttpServletResponse response = new MockHttpServletResponse();

        controller.callback(request, response, "used", "s1", null, null, null);

        assertThat(response.getRedirectedUrl()).isEqualTo(FRONTEND + "/login?error=token_exchange_failed");
    }

    @Test
    void callbackWithAnErrorAndNoCodeRedirectsInsteadOfFailing() throws Exception {
        MockHttpServletRequest request = request();
        request.setCookies(new Cookie("KONNEK_OAUTH_STATE", "s1"));
        MockHttpServletResponse response = new MockHttpServletResponse();

        controller.callback(request, response, null, "s1", "access_denied", "cancelled", null);

        assertThat(response.getRedirectedUrl()).isEqualTo(FRONTEND + "/login?error=access_denied");
    }
}
