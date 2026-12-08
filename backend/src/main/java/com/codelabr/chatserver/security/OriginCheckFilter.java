package com.codelabr.chatserver.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

/**
 * CSRF defence for the cookie-authenticated API.
 *
 * The session cookie is SameSite=Lax, which stops cross-site form posts from other domains but not from
 * sibling sub-domains (any *.example.com page counts as "same site"). Browsers always send an Origin header
 * on cross-origin state-changing requests, so a POST/PUT/PATCH/DELETE whose Origin (or, failing that,
 * Referer) is not one of our own web apps is rejected. Requests with neither header are non-browser
 * clients (curl, server-to-server webhooks) that cannot carry a victim's cookie, and are let through.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OriginCheckFilter extends OncePerRequestFilter {

    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS", "TRACE");

    private final RedirectUrlPolicy redirectUrlPolicy;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return SAFE_METHODS.contains(request.getMethod()) || !request.getRequestURI().startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String origin = request.getHeader("Origin");
        String referer = request.getHeader("Referer");
        String source = origin != null && !origin.isBlank() && !"null".equals(origin) ? origin : referer;

        if (source == null || source.isBlank()) {
            if ("null".equals(origin)) {
                // Opaque origin (sandboxed iframe, data: URL): never one of our apps
                reject(request, response, origin);
                return;
            }
            chain.doFilter(request, response);
            return;
        }

        if (!redirectUrlPolicy.isTrustedOrigin(source)) {
            reject(request, response, source);
            return;
        }
        chain.doFilter(request, response);
    }

    private void reject(HttpServletRequest request, HttpServletResponse response, String source) throws IOException {
        log.warn("[CSRF] Rejected {} {} from untrusted origin {}", request.getMethod(), request.getRequestURI(), source);
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write("{\"error\":\"INVALID_ORIGIN\",\"message\":\"Cross-origin request rejected\"}");
    }
}
