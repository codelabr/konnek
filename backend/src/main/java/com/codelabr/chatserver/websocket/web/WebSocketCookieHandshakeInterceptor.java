package com.codelabr.chatserver.websocket.web;

import com.codelabr.chatserver.service.AuthTokenService;
import com.codelabr.chatserver.service.AuthTokenService.TokenData;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

import java.util.Map;
import java.util.Optional;

/**
 * Intercepts WebSocket handshake to extract access token from HttpOnly cookie
 * and store it in the WebSocket session attributes for later use.
 * This interceptor is specific to the STOMP/SockJS implementation for web clients.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketCookieHandshakeInterceptor implements HandshakeInterceptor {

    private final AuthTokenService authTokenService;

    public static final String ACCESS_TOKEN_ATTR = "accessToken";

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                   WebSocketHandler wsHandler, Map<String, Object> attributes) {

        if (request instanceof ServletServerHttpRequest servletRequest) {
            HttpServletRequest httpRequest = servletRequest.getServletRequest();

            Optional<TokenData> tokenData = authTokenService.getTokenFromCookie(httpRequest);

            if (tokenData.isPresent()) {
                if (!authTokenService.isTokenExpired(tokenData.get())) {
                    attributes.put(ACCESS_TOKEN_ATTR, tokenData.get().accessToken());
                    log.debug("[WS-Web] Handshake: token extracted from cookie");
                    return true;
                } else {
                    TokenData refreshed = authTokenService.refreshTokens(tokenData.get().refreshToken());
                    if (refreshed != null) {
                        attributes.put(ACCESS_TOKEN_ATTR, refreshed.accessToken());
                        log.debug("[WS-Web] Handshake: token refreshed from cookie");
                        return true;
                    }
                }
            }

            String authHeader = httpRequest.getHeader("Authorization");
            if (authHeader != null && authHeader.startsWith("Bearer ")) {
                String token = authHeader.substring(7);
                attributes.put(ACCESS_TOKEN_ATTR, token);
                log.debug("[WS-Web] Handshake: token extracted from Authorization header");
                return true;
            }
        }

        log.debug("[WS-Web] Handshake: no token found, allowing connection for STOMP auth");
        return true;
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
                               WebSocketHandler wsHandler, Exception exception) {
        // Nothing to do after handshake
    }
}
