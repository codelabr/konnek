package com.codelabr.chatserver.security;

import com.codelabr.chatserver.config.AuthProperties;
import com.codelabr.chatserver.config.CorsProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Decides which post-login / post-logout redirect targets are allowed, to prevent open redirects
 * (e.g. /api/auth/login?returnUrl=https://evil.example sending a freshly signed-in user to a phishing page).
 *
 * Allowed: same-origin relative paths ("/webchat/..."), or absolute http(s) URLs whose origin is the
 * configured frontend URL or one of the configured CORS origins (our own web apps).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RedirectUrlPolicy {

    private static final int MAX_LENGTH = 2048;

    private final AuthProperties authProperties;
    private final CorsProperties corsProperties;

    /** Returns the URL when it is a safe redirect target, otherwise {@code null}. */
    public String sanitize(String url) {
        if (url == null || url.isBlank() || url.length() > MAX_LENGTH) {
            return null;
        }
        // Control characters and backslashes are never legitimate here and enable parser confusion
        if (url.chars().anyMatch(c -> c < 0x20 || c == 0x7f || c == '\\')) {
            return reject(url);
        }

        if (url.startsWith("/")) {
            // "//host" is protocol-relative, i.e. another origin
            return url.startsWith("//") ? reject(url) : url;
        }

        try {
            URI uri = new URI(url);
            String origin = originOf(uri);
            return origin != null && allowedOrigins().contains(origin) ? uri.toString() : reject(url);
        } catch (URISyntaxException e) {
            return reject(url);
        }
    }

    /** True when the URL (or bare origin) belongs to one of our own web apps. */
    public boolean isTrustedOrigin(String urlOrOrigin) {
        if (urlOrOrigin == null || urlOrOrigin.isBlank()) {
            return false;
        }
        try {
            String origin = originOf(new URI(urlOrOrigin.trim()));
            return origin != null && allowedOrigins().contains(origin);
        } catch (URISyntaxException e) {
            return false;
        }
    }

    private Set<String> allowedOrigins() {
        Set<String> origins = new HashSet<>();
        addOrigin(origins, authProperties.getFrontendUrl());
        for (String origin : corsProperties.getAllowedOrigins()) {
            addOrigin(origins, origin);
        }
        return origins;
    }

    private static void addOrigin(Set<String> origins, String url) {
        if (url == null || url.isBlank()) {
            return;
        }
        try {
            String origin = originOf(new URI(url.trim()));
            if (origin != null) {
                origins.add(origin);
            }
        } catch (URISyntaxException ignored) {
            // A malformed configured origin simply allows nothing
        }
    }

    private static String originOf(URI uri) {
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null || uri.getRawUserInfo() != null) {
            return null;
        }
        scheme = scheme.toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https")) {
            return null;
        }
        int port = uri.getPort();
        boolean defaultPort = port == -1
                || (scheme.equals("http") && port == 80)
                || (scheme.equals("https") && port == 443);
        return scheme + "://" + host.toLowerCase(Locale.ROOT) + (defaultPort ? "" : ":" + port);
    }

    private String reject(String url) {
        log.warn("[Auth] Rejected redirect target: {}", url.length() > 200 ? url.substring(0, 200) + "..." : url);
        return null;
    }
}
