package com.codelabr.chatserver.service;

import com.codelabr.chatserver.util.SupportedLanguages;
import com.codelabr.chatserver.config.AuthProperties;
import com.codelabr.chatserver.security.DataEncryptor;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.*;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayOutputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.zip.DataFormatException;
import java.util.zip.Deflater;
import java.util.zip.Inflater;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthTokenService {

    /** Keycloak application-initiated action that lets a signed-in user set a new password. */
    public static final String UPDATE_PASSWORD_ACTION = "UPDATE_PASSWORD";

    private final AuthProperties authProperties;
    private final ClientRegistrationRepository clientRegistrationRepository;
    private final RestTemplate restTemplate;
    private final JsonMapper jsonMapper = new JsonMapper();
    private final DataEncryptor dataEncryptor;

    // v1.<data> = key-less format (DATA_ENCRYPTION_LEGACY_KEY_ID); v2.<keyId>.<data> = versioned key
    private static final String COOKIE_FORMAT_PREFIX = "v1.";
    private static final String COOKIE_FORMAT_V2_PREFIX = "v2.";
    private static final int MAX_COOKIE_JSON_BYTES = 16 * 1024;

    /**
     * Token data stored in the session cookie (encrypted in production)
     */
    public record TokenData(
            String accessToken,
            String refreshToken,
            long expiresAt,
            String tokenType
    ) {}

    /**
     * Get the authorization URL for Keycloak login
     */
    public String getAuthorizationUrl(String redirectUri, String state) {
        return getAuthorizationUrl(redirectUri, state, null, null);
    }

    /**
     * Authorization URL that also asks Keycloak to run an application-initiated action ({@code kc_action}, e.g.
     * {@link #UPDATE_PASSWORD_ACTION}) and to show its pages in {@code uiLocale} (only a supported language is sent).
     */
    public String getAuthorizationUrl(String redirectUri, String state, String kcAction, String uiLocale) {
        ClientRegistration registration = clientRegistrationRepository.findByRegistrationId("keycloak");

        StringBuilder url = new StringBuilder(registration.getProviderDetails().getAuthorizationUri())
                .append("?response_type=code")
                .append("&client_id=").append(registration.getClientId())
                .append("&redirect_uri=").append(URLEncoder.encode(redirectUri, StandardCharsets.UTF_8))
                .append("&scope=").append(String.join("+", registration.getScopes()))
                .append("&state=").append(state);
        if (kcAction != null) {
            url.append("&kc_action=").append(URLEncoder.encode(kcAction, StandardCharsets.UTF_8));
        }
        if (SupportedLanguages.isSupported(uiLocale)) {
            url.append("&ui_locales=").append(uiLocale);
        }
        return url.toString();
    }

    /**
     * Exchange authorization code for tokens
     */
    public TokenData exchangeCodeForTokens(String code, String redirectUri) {
        ClientRegistration registration = clientRegistrationRepository.findByRegistrationId("keycloak");

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("grant_type", "authorization_code");
        body.add("code", code);
        body.add("redirect_uri", redirectUri);
        body.add("client_id", registration.getClientId());
        body.add("client_secret", registration.getClientSecret());

        HttpEntity<MultiValueMap<String, String>> request = new HttpEntity<>(body, headers);

        ResponseEntity<Map> response = restTemplate.postForEntity(
                registration.getProviderDetails().getTokenUri(),
                request,
                Map.class
        );

        if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
            Map<String, Object> tokenResponse = response.getBody();

            long expiresIn = ((Number) tokenResponse.get("expires_in")).longValue();
            long expiresAt = Instant.now().plusSeconds(expiresIn).toEpochMilli();

            return new TokenData(
                    (String) tokenResponse.get("access_token"),
                    (String) tokenResponse.get("refresh_token"),
                    expiresAt,
                    (String) tokenResponse.get("token_type")
            );
        }

        throw new RuntimeException("Failed to exchange code for tokens");
    }

    /**
     * Refresh access token using refresh token
     */
    public TokenData refreshTokens(String refreshToken) {
        ClientRegistration registration = clientRegistrationRepository.findByRegistrationId("keycloak");

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("grant_type", "refresh_token");
        body.add("refresh_token", refreshToken);
        body.add("client_id", registration.getClientId());
        body.add("client_secret", registration.getClientSecret());

        HttpEntity<MultiValueMap<String, String>> request = new HttpEntity<>(body, headers);

        try {
            ResponseEntity<Map> response = restTemplate.postForEntity(
                    registration.getProviderDetails().getTokenUri(),
                    request,
                    Map.class
            );

            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                Map<String, Object> tokenResponse = response.getBody();

                long expiresIn = ((Number) tokenResponse.get("expires_in")).longValue();
                long expiresAt = Instant.now().plusSeconds(expiresIn).toEpochMilli();

                return new TokenData(
                        (String) tokenResponse.get("access_token"),
                        (String) tokenResponse.get("refresh_token"),
                        expiresAt,
                        (String) tokenResponse.get("token_type")
                );
            }
        } catch (Exception e) {
            log.error("Failed to refresh token: {}", e.getMessage());
        }

        return null;
    }

    /**
     * Revoke tokens at Keycloak (logout)
     */
    public void revokeTokens(String refreshToken) {
        ClientRegistration registration = clientRegistrationRepository.findByRegistrationId("keycloak");

        // Back-channel call: derive the realm URL from the token URI (the backend's route to Keycloak)
        String logoutUri = deriveIssuerUri(registration) +
                "/protocol/openid-connect/logout";

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("client_id", registration.getClientId());
        body.add("client_secret", registration.getClientSecret());
        body.add("refresh_token", refreshToken);

        HttpEntity<MultiValueMap<String, String>> request = new HttpEntity<>(body, headers);

        try {
            restTemplate.postForEntity(logoutUri, request, Void.class);
        } catch (Exception e) {
            log.warn("Failed to revoke token at Keycloak: {}", e.getMessage());
        }
    }

    /**
     * The cookie carries the access AND refresh tokens, so it is encrypted (AES-256-GCM, also making it
     * tamper-evident) after deflate compression, which keeps it well under the 4 KB cookie limit.
     * Format: {@code v2.<keyId>.<base64url(iv || ciphertext+tag)>}.
     */
    private String encodeCookieValue(String tokenJson) {
        Deflater deflater = new Deflater(Deflater.BEST_COMPRESSION);
        deflater.setInput(tokenJson.getBytes(StandardCharsets.UTF_8));
        deflater.finish();
        ByteArrayOutputStream compressed = new ByteArrayOutputStream();
        byte[] buffer = new byte[1024];
        while (!deflater.finished()) {
            compressed.write(buffer, 0, deflater.deflate(buffer));
        }
        deflater.end();
        return COOKIE_FORMAT_V2_PREFIX + dataEncryptor.activeKeyId() + "."
                + Base64.getUrlEncoder().withoutPadding().encodeToString(dataEncryptor.encrypt(compressed.toByteArray()));
    }

    private String decodeCookieValue(String value) throws DataFormatException {
        byte[] compressed;
        if (value.startsWith(COOKIE_FORMAT_V2_PREFIX)) {
            String rest = value.substring(COOKIE_FORMAT_V2_PREFIX.length());
            int dot = rest.indexOf('.');
            if (dot <= 0) {
                throw new IllegalStateException("Malformed session cookie");
            }
            compressed = dataEncryptor.decrypt(rest.substring(0, dot),
                    Base64.getUrlDecoder().decode(rest.substring(dot + 1)));
        } else if (value.startsWith(COOKIE_FORMAT_PREFIX)) {
            compressed = dataEncryptor.decrypt(
                    Base64.getUrlDecoder().decode(value.substring(COOKIE_FORMAT_PREFIX.length())));
        } else {
            // Only encrypted cookies are accepted: a planted plain cookie must not be able to carry tokens
            throw new IllegalStateException("Unsupported session cookie format");
        }
        Inflater inflater = new Inflater();
        inflater.setInput(compressed);
        ByteArrayOutputStream json = new ByteArrayOutputStream();
        byte[] buffer = new byte[1024];
        while (!inflater.finished()) {
            int n = inflater.inflate(buffer);
            if (n == 0 && (inflater.needsInput() || inflater.needsDictionary())) {
                break;
            }
            json.write(buffer, 0, n);
            if (json.size() > MAX_COOKIE_JSON_BYTES) {
                throw new DataFormatException("Session cookie too large");
            }
        }
        inflater.end();
        return json.toString(StandardCharsets.UTF_8);
    }

    /**
     * Store token data in HttpOnly cookie
     */
    public void setTokenCookie(HttpServletResponse response, TokenData tokenData) {
        try {
            String tokenJson = jsonMapper.writeValueAsString(tokenData);
            String encodedToken = encodeCookieValue(tokenJson);

            Cookie cookie = new Cookie(authProperties.getCookie().getName(), encodedToken);
            cookie.setHttpOnly(true);
            cookie.setSecure(authProperties.getCookie().isSecure());
            cookie.setPath("/");
            cookie.setMaxAge(authProperties.getCookie().getMaxAgeSeconds());

            // SameSite attribute (need to set via header for older servlet API)
            String cookieHeader = String.format("%s=%s; Path=/; HttpOnly; Max-Age=%d; SameSite=%s%s",
                    authProperties.getCookie().getName(),
                    encodedToken,
                    authProperties.getCookie().getMaxAgeSeconds(),
                    authProperties.getCookie().getSameSite(),
                    authProperties.getCookie().isSecure() ? "; Secure" : "");

            response.setHeader("Set-Cookie", cookieHeader);
        } catch (JacksonException e) {
            log.error("Failed to serialize token data", e);
            throw new RuntimeException("Failed to set token cookie");
        }
    }

    /**
     * Read token data from HttpOnly cookie
     */
    public Optional<TokenData> getTokenFromCookie(HttpServletRequest request) {
        if (request.getCookies() == null) {
            return Optional.empty();
        }

        return Arrays.stream(request.getCookies())
                .filter(c -> authProperties.getCookie().getName().equals(c.getName()))
                .findFirst()
                .flatMap(cookie -> {
                    try {
                        String decoded = decodeCookieValue(cookie.getValue());
                        TokenData tokenData = jsonMapper.readValue(decoded, TokenData.class);
                        return Optional.of(tokenData);
                    } catch (Exception e) {
                        log.warn("Failed to parse token cookie: {}", e.getMessage());
                        return Optional.empty();
                    }
                });
    }

    /**
     * Clear the token cookie (for logout)
     */
    public void clearTokenCookie(HttpServletResponse response) {
        String cookieHeader = String.format("%s=; Path=/; HttpOnly; Max-Age=0; SameSite=%s%s",
                authProperties.getCookie().getName(),
                authProperties.getCookie().getSameSite(),
                authProperties.getCookie().isSecure() ? "; Secure" : "");

        response.setHeader("Set-Cookie", cookieHeader);
    }

    /**
     * Check if token is expired or about to expire (within 60 seconds)
     */
    public boolean isTokenExpired(TokenData tokenData) {
        return tokenData.expiresAt() < System.currentTimeMillis() + 60000;
    }

    /**
     * Get the Keycloak logout URL
     */
    public String getLogoutUrl(String postLogoutRedirectUri) {
        ClientRegistration registration = clientRegistrationRepository.findByRegistrationId("keycloak");

        // Browser redirect: must use the browser-facing realm URL, where Keycloak's SSO cookies live
        return deriveBrowserRealmUri(registration) +
                "/protocol/openid-connect/logout" +
                "?post_logout_redirect_uri=" + URLEncoder.encode(postLogoutRedirectUri, StandardCharsets.UTF_8) +
                "&client_id=" + registration.getClientId();
    }

    /**
     * Derive issuer URI from the token URI.
     * Token URI format: {issuer}/protocol/openid-connect/token
     * We extract the issuer by removing the /protocol/openid-connect/token suffix.
     */
    private String deriveIssuerUri(ClientRegistration registration) {
        String issuerUri = registration.getProviderDetails().getIssuerUri();
        if (issuerUri != null && !issuerUri.isEmpty()) {
            return issuerUri;
        }

        // Derive from token URI
        String tokenUri = registration.getProviderDetails().getTokenUri();
        if (tokenUri != null && tokenUri.contains("/protocol/openid-connect/token")) {
            return tokenUri.replace("/protocol/openid-connect/token", "");
        }

        throw new IllegalStateException("Unable to determine Keycloak issuer URI");
    }

    /** Realm URL as seen by the browser, derived from the authorization endpoint. */
    private String deriveBrowserRealmUri(ClientRegistration registration) {
        String authorizationUri = registration.getProviderDetails().getAuthorizationUri();
        if (authorizationUri != null && authorizationUri.contains("/protocol/openid-connect/auth")) {
            return authorizationUri.substring(0, authorizationUri.indexOf("/protocol/openid-connect/auth"));
        }
        return deriveIssuerUri(registration);
    }
}
