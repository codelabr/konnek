package com.codelabr.chatserver.config;

import com.codelabr.chatserver.websocket.web.WebSocketSessionRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;

import java.nio.charset.StandardCharsets;

/**
 * Cross-node WebSocket control: a "close this user's sockets" request published by any node (logout,
 * account disabled) is executed by every node for the sockets it holds.
 */
@Configuration
public class WebSocketClusterConfig {

    @Bean
    public RedisMessageListenerContainer webSocketControlListener(RedisConnectionFactory connectionFactory,
                                                                  WebSocketSessionRegistry sessionRegistry) {
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connectionFactory);
        container.addMessageListener((message, pattern) -> {
            String[] parts = new String(message.getBody(), StandardCharsets.UTF_8).split("\n", 2);
            sessionRegistry.closeLocalUserSessions(parts[0], parts.length > 1 ? parts[1] : "");
        }, new ChannelTopic(WebSocketSessionRegistry.CLOSE_CHANNEL));
        return container;
    }
}
