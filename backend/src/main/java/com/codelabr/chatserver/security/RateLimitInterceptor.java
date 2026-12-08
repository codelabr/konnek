package com.codelabr.chatserver.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.codelabr.chatserver.exception.ErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.time.Duration;
import java.time.Instant;

@Component
@RequiredArgsConstructor
public class RateLimitInterceptor implements HandlerInterceptor {

    private final RateLimiter rateLimiter;
    private final ObjectMapper objectMapper;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        if (!(handler instanceof HandlerMethod handlerMethod)) {
            return true;
        }

        RateLimit rateLimit = handlerMethod.getMethodAnnotation(RateLimit.class);
        if (rateLimit == null) {
            return true;
        }

        String userIdentifier = getUserIdentifier(request);
        String key = buildKey(rateLimit, handlerMethod, userIdentifier);
        Duration window = Duration.ofSeconds(rateLimit.windowSeconds());

        RateLimiter.Decision decision = rateLimiter.check(key, rateLimit.maxRequests(), window, rateLimit.failClosed());
        if (!decision.allowed()) {
            // Limiter down + fail-closed endpoint: 503, so clients retry instead of treating it as abuse
            HttpStatus status = decision.unavailable() ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.TOO_MANY_REQUESTS;
            response.setStatus(status.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setHeader("X-RateLimit-Limit", String.valueOf(rateLimit.maxRequests()));
            response.setHeader("X-RateLimit-Remaining", "0");
            response.setHeader("Retry-After", String.valueOf(Math.max(1, decision.retryAfter().toSeconds())));

            ErrorResponse errorResponse = ErrorResponse.builder()
                    .error(decision.unavailable() ? "RATE_LIMITER_UNAVAILABLE" : "RATE_LIMIT_EXCEEDED")
                    .message(decision.unavailable()
                            ? "Temporarily unavailable. Please try again shortly."
                            : "Too many requests. Please try again later.")
                    .timestamp(Instant.now())
                    .build();

            objectMapper.writeValue(response.getWriter(), errorResponse);
            return false;
        }

        response.setHeader("X-RateLimit-Limit", String.valueOf(rateLimit.maxRequests()));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(decision.remaining()));

        return true;
    }

    private String getUserIdentifier(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            return jwt.getSubject();
        }
        return request.getRemoteAddr();
    }

    private String buildKey(RateLimit rateLimit, HandlerMethod method, String userIdentifier) {
        String prefix = rateLimit.key().isEmpty()
                ? method.getMethod().getDeclaringClass().getSimpleName() + ":" + method.getMethod().getName()
                : rateLimit.key();
        return prefix + ":" + userIdentifier;
    }
}
