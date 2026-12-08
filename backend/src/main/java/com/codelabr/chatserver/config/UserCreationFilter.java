package com.codelabr.chatserver.config;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.service.AuthTokenService;
import com.codelabr.chatserver.service.UserService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Filter that ensures a user record exists in the database for all authenticated requests.
 * This handles the case where API calls are made before /api/users/me is called.
 * Also checks if the user is disabled and blocks access if so.
 *
 * Note: This filter is added to the security filter chain in SecurityConfig,
 * not auto-registered by Spring Boot's filter registration mechanism.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class UserCreationFilter extends OncePerRequestFilter {

    private final UserService userService;
    private final AuthTokenService authTokenService;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        try {
            Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

            if (authentication instanceof JwtAuthenticationToken jwtAuth) {
                Jwt jwt = jwtAuth.getToken();
                log.debug("UserCreationFilter: Ensuring user exists for subject: {}", jwt.getSubject());
                // Ensure user exists in database (creates if not exists)
                User user = userService.getOrCreateUser(jwt);
                log.debug("UserCreationFilter: User ensured for subject: {}", jwt.getSubject());

                // Check if user is disabled
                if (user.getEnabled() != null && !user.getEnabled()) {
                    log.warn("Disabled user attempted to access: {} (ID: {})", user.getUsername(), user.getId());

                    // Clear security context
                    SecurityContextHolder.clearContext();

                    // Clear the session cookie
                    authTokenService.clearTokenCookie(response);

                    // Return 403 Forbidden with error message
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.getWriter().write("{\"error\": \"account_disabled\", \"message\": \"Your account has been disabled. Please contact an administrator.\"}");
                    return;
                }
            }
        } catch (Exception e) {
            log.error("Failed to ensure user exists: {}", e.getMessage(), e);
            // Don't block the request - let it proceed and fail naturally if needed
        }

        filterChain.doFilter(request, response);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        // Skip for WebSocket, public endpoints, and static resources
        return path.startsWith("/ws") ||
               path.startsWith("/api/media/room-avatars") ||
               path.contains("/actuator") ||
               path.contains("/favicon");
    }
}
