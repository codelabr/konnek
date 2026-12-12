package com.codelabr.chatserver.controller;

import org.springframework.security.oauth2.jwt.JwtDecoder;
import com.codelabr.chatserver.websocket.web.WebSocketSessionRegistry;
import com.codelabr.chatserver.config.AuthProperties;
import com.codelabr.chatserver.security.RateLimit;
import com.codelabr.chatserver.security.RedirectUrlPolicy;
import com.codelabr.chatserver.service.AuthTokenService;
import com.codelabr.chatserver.service.AuthTokenService.TokenData;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.UriComponentsBuilder;

import java.io.IOException;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Controller for BFF (Backend-for-Frontend) authentication pattern.
 * Handles OAuth2 login flow and manages tokens in HttpOnly cookies.
 */
@Slf4j
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final String STATE_COOKIE = "KONNEK_OAUTH_STATE";
    private static final String RETURN_URL_COOKIE = "KONNEK_RETURN_URL";
    // Covers the time a user spends on the Keycloak login page
    private static final int AUTH_FLOW_COOKIE_MAX_AGE_SECONDS = 600;
    private static final Set<String> KC_ACTION_STATUSES = Set.of("success", "cancelled", "error");

    private final AuthTokenService authTokenService;
    private final AuthProperties authProperties;
    private final RedirectUrlPolicy redirectUrlPolicy;
    private final JwtDecoder jwtDecoder;
    private final WebSocketSessionRegistry webSocketSessionRegistry;

    /**
     * Initiates the OAuth2 login flow by redirecting to Keycloak.
     */
    @GetMapping("/login")
    @RateLimit(maxRequests = 10, windowSeconds = 60, key = "auth:login", failClosed = true)
    public void login(
            HttpServletRequest request,
            HttpServletResponse response,
            @RequestParam(required = false) String returnUrl
    ) throws IOException {
        // Clear any existing stale session cookie before starting new login
        authTokenService.clearTokenCookie(response);
        startAuthorization(request, response, returnUrl, null, null);
    }

    /**
     * Sends the user to Keycloak's change-password page (the UPDATE_PASSWORD application-initiated action). Keycloak
     * asks for the current password again when the last sign-in is too old and applies the realm's password policy;
     * the app never sees a password. The flow ends in {@link #callback}, which reports the result to the app as
     * {@code ?passwordChange=success|cancelled|error}.
     */
    @GetMapping("/change-password")
    @RateLimit(maxRequests = 10, windowSeconds = 60, key = "auth:change-password", failClosed = true)
    public void changePassword(
            HttpServletRequest request,
            HttpServletResponse response,
            @RequestParam(required = false) String returnUrl,
            @RequestParam(required = false) String lang
    ) throws IOException {
        // The current session stays: cancelling or abandoning the Keycloak page must not sign the user out
        startAuthorization(request, response, returnUrl, AuthTokenService.UPDATE_PASSWORD_ACTION, lang);
    }

    private void startAuthorization(HttpServletRequest request, HttpServletResponse response, String returnUrl,
                                    String kcAction, String uiLocale) throws IOException {
        // OAuth "state" is bound to this browser via a short-lived cookie and checked in the callback,
        // so an attacker cannot complete a login with their own authorization code (login CSRF)
        String state = UUID.randomUUID().toString();
        response.addHeader("Set-Cookie", shortLivedCookie(STATE_COOKIE, state));

        String redirectUri = getBaseUrl(request) + "/api/auth/callback";
        String authUrl = authTokenService.getAuthorizationUrl(redirectUri, state, kcAction, uiLocale);

        // Remember where to go after login — only our own apps (no open redirect), URL-encoded so the
        // value can never inject cookie attributes
        String safeReturnUrl = redirectUrlPolicy.sanitize(returnUrl);
        if (safeReturnUrl != null) {
            response.addHeader("Set-Cookie",
                    shortLivedCookie(RETURN_URL_COOKIE, URLEncoder.encode(safeReturnUrl, StandardCharsets.UTF_8)));
        }

        response.sendRedirect(authUrl);
    }

    /**
     * OAuth2 callback - exchanges auth code for tokens and sets HttpOnly cookie.
     */
    @GetMapping("/callback")
    @RateLimit(maxRequests = 10, windowSeconds = 60, key = "auth:callback", failClosed = true)
    public void callback(
            HttpServletRequest request,
            HttpServletResponse response,
            @RequestParam(required = false) String code,
            @RequestParam(required = false) String state,
            @RequestParam(required = false) String error,
            @RequestParam(required = false, name = "error_description") String errorDescription,
            @RequestParam(required = false, name = "kc_action_status") String kcActionStatus
    ) throws IOException {
        String expectedState = getCookieValue(request, STATE_COOKIE);
        response.addHeader("Set-Cookie", expiredCookie(STATE_COOKIE));

        if (error != null || code == null) {
            error = error != null ? error : "missing_code";
            log.error("OAuth2 error: {} - {}", error, errorDescription);
            response.sendRedirect(authProperties.getFrontendUrl() + "/login?error="
                    + URLEncoder.encode(error, StandardCharsets.UTF_8));
            return;
        }

        if (state == null || expectedState == null || !MessageDigest.isEqual(
                state.getBytes(StandardCharsets.UTF_8), expectedState.getBytes(StandardCharsets.UTF_8))) {
            log.warn("[Auth] OAuth callback rejected: state mismatch");
            // No code is exchanged here, so a user who is still signed in (e.g. pressed Back) just goes back to the app
            response.sendRedirect(hasSession(request) ? authProperties.getFrontendUrl()
                    : authProperties.getFrontendUrl() + "/login?error=invalid_state");
            return;
        }

        try {
            String redirectUri = getBaseUrl(request) + "/api/auth/callback";
            TokenData tokenData = authTokenService.exchangeCodeForTokens(code, redirectUri);

            // Set HttpOnly cookie with tokens
            authTokenService.setTokenCookie(response, tokenData);

            // Check for return URL cookie (re-validated: the cookie is client-controlled)
            String returnUrl = getReturnUrlFromCookie(request);
            if (returnUrl != null) {
                response.addHeader("Set-Cookie", expiredCookie(RETURN_URL_COOKIE));
            }
            String target = returnUrl != null ? returnUrl : authProperties.getFrontendUrl();
            // Result of a change-password flow (Keycloak's kc_action_status), for the app to show; only known values
            if (kcActionStatus != null && KC_ACTION_STATUSES.contains(kcActionStatus)) {
                target = UriComponentsBuilder.fromUriString(target)
                        .queryParam("passwordChange", kcActionStatus).build().toUriString();
            }
            response.sendRedirect(target);
        } catch (Exception e) {
            // Back after a finished Keycloak page makes Keycloak redirect again with the already used code: if the
            // browser still has a session, that is not a failed sign-in
            if (hasSession(request)) {
                log.info("[Auth] Code exchange failed but the session is still valid, back to the app: {}", e.getMessage());
                response.sendRedirect(authProperties.getFrontendUrl());
                return;
            }
            log.error("Failed to exchange code for tokens", e);
            response.sendRedirect(authProperties.getFrontendUrl() + "/login?error=token_exchange_failed");
        }
    }

    /**
     * Logs out the user by clearing cookies and revoking tokens at Keycloak.
     */
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request, HttpServletResponse response) {
        // Get tokens before clearing
        Optional<TokenData> tokenData = authTokenService.getTokenFromCookie(request);

        // Clear the session cookie
        authTokenService.clearTokenCookie(response);

        // Revoke tokens at Keycloak and drop any socket still authenticated with this session
        tokenData.ifPresent(td -> {
            closeSocketsOf(td);
            authTokenService.revokeTokens(td.refreshToken());
        });

        return ResponseEntity.ok().build();
    }

    /**
     * Full logout with Keycloak redirect (for complete SSO logout).
     * Accepts optional returnUrl parameter to redirect back to the originating frontend.
     */
    @GetMapping("/logout/keycloak")
    public void logoutWithKeycloak(
            HttpServletRequest request,
            HttpServletResponse response,
            @RequestParam(required = false) String returnUrl
    ) throws IOException {
        // Get tokens before clearing
        Optional<TokenData> tokenData = authTokenService.getTokenFromCookie(request);

        // Clear the session cookie
        authTokenService.clearTokenCookie(response);

        // Revoke tokens at Keycloak and drop any socket still authenticated with this session
        tokenData.ifPresent(td -> {
            closeSocketsOf(td);
            authTokenService.revokeTokens(td.refreshToken());
        });

        // Use provided returnUrl (only our own apps) or fall back to default frontend URL
        String safeReturnUrl = redirectUrlPolicy.sanitize(returnUrl);
        String redirectUrl = safeReturnUrl != null ? safeReturnUrl : authProperties.getFrontendUrl();

        // Redirect to Keycloak logout
        String logoutUrl = authTokenService.getLogoutUrl(redirectUrl);
        response.sendRedirect(logoutUrl);
    }

    /**
     * Check if user is authenticated and return session status.
     * If token is expired, attempts to refresh it. Clears invalid cookies.
     */
    @GetMapping("/session")
    public ResponseEntity<Map<String, Object>> getSession(
            HttpServletRequest request,
            HttpServletResponse response) {
        Optional<TokenData> tokenData = authTokenService.getTokenFromCookie(request);

        if (tokenData.isEmpty()) {
            return ResponseEntity.ok(Map.of("authenticated", false));
        }

        TokenData token = tokenData.get();

        // Token is still valid
        if (!authTokenService.isTokenExpired(token)) {
            return ResponseEntity.ok(Map.of(
                    "authenticated", true,
                    "expiresAt", token.expiresAt()
            ));
        }

        // Token is expired, try to refresh
        log.debug("Access token expired, attempting refresh during session check");
        TokenData refreshedTokens = authTokenService.refreshTokens(token.refreshToken());

        if (refreshedTokens != null) {
            // Refresh successful, update cookie
            authTokenService.setTokenCookie(response, refreshedTokens);
            log.debug("Token refreshed successfully during session check");
            return ResponseEntity.ok(Map.of(
                    "authenticated", true,
                    "expiresAt", refreshedTokens.expiresAt()
            ));
        }

        // Refresh failed, clear the stale cookie
        log.debug("Token refresh failed during session check, clearing cookie");
        authTokenService.clearTokenCookie(response);
        return ResponseEntity.ok(Map.of("authenticated", false));
    }

    /**
     * Manually refresh the access token.
     */
    @RateLimit(maxRequests = 30, windowSeconds = 60, key = "auth:refresh", failClosed = true)
    @PostMapping("/refresh")
    public ResponseEntity<Map<String, Object>> refresh(
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        Optional<TokenData> tokenData = authTokenService.getTokenFromCookie(request);

        if (tokenData.isEmpty()) {
            return ResponseEntity.status(401).body(Map.of("error", "No session found"));
        }

        TokenData refreshedTokens = authTokenService.refreshTokens(tokenData.get().refreshToken());

        if (refreshedTokens != null) {
            authTokenService.setTokenCookie(response, refreshedTokens);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "expiresAt", refreshedTokens.expiresAt()
            ));
        }

        // Refresh failed, clear cookie
        authTokenService.clearTokenCookie(response);
        return ResponseEntity.status(401).body(Map.of("error", "Token refresh failed"));
    }

    private String getBaseUrl(HttpServletRequest request) {
        String scheme = request.getScheme();
        String serverName = request.getServerName();
        int serverPort = request.getServerPort();

        // Check for X-Forwarded headers (reverse proxy)
        String forwardedProto = request.getHeader("X-Forwarded-Proto");
        String forwardedHost = request.getHeader("X-Forwarded-Host");

        if (forwardedProto != null) {
            scheme = forwardedProto;
        }
        if (forwardedHost != null) {
            serverName = forwardedHost;
            serverPort = -1; // Port is included in host
        }

        StringBuilder url = new StringBuilder();
        url.append(scheme).append("://").append(serverName);

        if (serverPort > 0 && serverPort != 80 && serverPort != 443) {
            url.append(":").append(serverPort);
        }

        return url.toString();
    }

    /** Only a token with a valid signature identifies whose sockets to close (no closing other users' sockets). */
    private void closeSocketsOf(TokenData tokenData) {
        try {
            String keycloakId = jwtDecoder.decode(tokenData.accessToken()).getSubject();
            webSocketSessionRegistry.closeUserSessions(keycloakId, "logged out");
        } catch (Exception e) {
            log.debug("[Auth] Logout token not usable to close sockets: {}", e.getMessage());
        }
    }

    private boolean hasSession(HttpServletRequest request) {
        return authTokenService.getTokenFromCookie(request).isPresent();
    }

    private String getReturnUrlFromCookie(HttpServletRequest request) {
        String encoded = getCookieValue(request, RETURN_URL_COOKIE);
        if (encoded == null) {
            return null;
        }
        try {
            return redirectUrlPolicy.sanitize(URLDecoder.decode(encoded, StandardCharsets.UTF_8));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private String getCookieValue(HttpServletRequest request, String name) {
        if (request.getCookies() == null) {
            return null;
        }
        for (var cookie : request.getCookies()) {
            if (name.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private String shortLivedCookie(String name, String value) {
        return name + "=" + value + "; Path=/api/auth; HttpOnly; Max-Age=" + AUTH_FLOW_COOKIE_MAX_AGE_SECONDS
                + "; SameSite=Lax" + (authProperties.getCookie().isSecure() ? "; Secure" : "");
    }

    private String expiredCookie(String name) {
        return name + "=; Path=/api/auth; HttpOnly; Max-Age=0; SameSite=Lax"
                + (authProperties.getCookie().isSecure() ? "; Secure" : "");
    }
}
