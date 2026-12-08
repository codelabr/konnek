package com.codelabr.chatserver.config;

import com.codelabr.chatserver.service.AuthTokenService;
import com.codelabr.chatserver.service.AuthTokenService.TokenData;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.*;

/**
 * Filter that extracts the access token from HttpOnly cookie and adds it to the request
 * as an Authorization header, so the standard OAuth2 resource server can process it.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CookieTokenFilter extends OncePerRequestFilter {

    private final AuthTokenService authTokenService;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        // Skip for auth endpoints and public endpoints
        String path = request.getRequestURI();
        if (path.startsWith("/api/auth/") ||
            path.startsWith("/ws/") ||
            path.startsWith("/api/media/room-avatars/") ||
            path.startsWith("/api/media/user-avatars/") ||
            path.startsWith("/api/media/user-covers/")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Check if Authorization header already exists (for API clients using bearer token directly)
        String existingAuth = request.getHeader("Authorization");
        if (existingAuth != null && existingAuth.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Try to get token from cookie
        Optional<TokenData> tokenDataOpt = authTokenService.getTokenFromCookie(request);

        if (tokenDataOpt.isPresent()) {
            TokenData tokenData = tokenDataOpt.get();

            // Check if token needs refresh
            if (authTokenService.isTokenExpired(tokenData)) {
                log.debug("Token expired, attempting refresh");
                TokenData refreshedTokens = authTokenService.refreshTokens(tokenData.refreshToken());

                if (refreshedTokens != null) {
                    tokenData = refreshedTokens;
                    authTokenService.setTokenCookie(response, refreshedTokens);
                    log.debug("Token refreshed successfully");
                } else {
                    // Refresh failed, clear cookie and continue without auth
                    log.debug("Token refresh failed, clearing cookie");
                    authTokenService.clearTokenCookie(response);
                    filterChain.doFilter(request, response);
                    return;
                }
            }

            // Wrap request to add Authorization header
            final String accessToken = tokenData.accessToken();
            HttpServletRequest wrappedRequest = new HttpServletRequestWrapper(request) {
                @Override
                public String getHeader(String name) {
                    if ("Authorization".equalsIgnoreCase(name)) {
                        return "Bearer " + accessToken;
                    }
                    return super.getHeader(name);
                }

                @Override
                public Enumeration<String> getHeaders(String name) {
                    if ("Authorization".equalsIgnoreCase(name)) {
                        return Collections.enumeration(List.of("Bearer " + accessToken));
                    }
                    return super.getHeaders(name);
                }

                @Override
                public Enumeration<String> getHeaderNames() {
                    List<String> headerNames = new ArrayList<>();
                    Enumeration<String> originalNames = super.getHeaderNames();
                    while (originalNames.hasMoreElements()) {
                        headerNames.add(originalNames.nextElement());
                    }
                    if (!headerNames.contains("Authorization")) {
                        headerNames.add("Authorization");
                    }
                    return Collections.enumeration(headerNames);
                }
            };

            filterChain.doFilter(wrappedRequest, response);
        } else {
            filterChain.doFilter(request, response);
        }
    }
}
