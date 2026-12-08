package com.codelabr.chatserver.config;

import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;
import com.codelabr.chatserver.websocket.web.WebSocketSessionRegistry;
import com.codelabr.chatserver.websocket.web.WebSocketAuthInterceptor;
import com.codelabr.chatserver.websocket.web.WebSocketCookieHandshakeInterceptor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Slf4j
@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final WebSocketAuthInterceptor authInterceptor;
    private final WebSocketCookieHandshakeInterceptor cookieHandshakeInterceptor;
    private final WebSocketSessionRegistry sessionRegistry;

    @Value("${app.websocket.allowed-origins}")
    private String[] allowedOrigins;

    private static final String QUEUE_PREFIX = "/queue/";
    private static final String AMQ_QUEUE_PREFIX = "/amq/queue/";

    @Value("${app.websocket.broker.relay-host:}")
    private String relayHost;
    @Value("${app.websocket.broker.relay-port:61613}")
    private int relayPort;
    @Value("${app.websocket.broker.login:}")
    private String relayLogin;
    @Value("${app.websocket.broker.passcode:}")
    private String relayPasscode;
    @Value("${app.websocket.broker.virtual-host:/}")
    private String relayVirtualHost;

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        if (relayHost == null || relayHost.isBlank()) {
            // Single node: in-memory broker
            config.enableSimpleBroker("/topic", "/queue");
        } else {
            // Several nodes: every node relays to the same RabbitMQ (STOMP plugin), so a message published on one
            // node reaches subscribers connected to any node. RabbitMQ maps /topic/room.{id} to amq.topic.
            config.enableStompBrokerRelay("/topic", "/queue", AMQ_QUEUE_PREFIX)
                    .setRelayHost(relayHost)
                    .setRelayPort(relayPort)
                    .setClientLogin(relayLogin)
                    .setClientPasscode(relayPasscode)
                    .setSystemLogin(relayLogin)
                    .setSystemPasscode(relayPasscode)
                    .setVirtualHost(relayVirtualHost)
                    // /user/queue/** to a user connected to another node: share the user registry and forward
                    // unresolved user destinations through the broker
                    .setUserDestinationBroadcast("/topic/konnek.unresolved-user-destination")
                    .setUserRegistryBroadcast("/topic/konnek.user-registry");
            config.configureBrokerChannel().interceptors(amqQueueRewriter());
            log.info("[WS] STOMP broker relay to {}:{}", relayHost, relayPort);
        }
        config.setApplicationDestinationPrefixes("/app");
        config.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setAllowedOrigins(allowedOrigins)
                .addInterceptors(cookieHandshakeInterceptor)  // Extract token from cookie during handshake
                .withSockJS();
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        // Track sessions per user so logout / account disable can terminate open sockets
        registration.addDecoratorFactory(sessionRegistry);
    }

    /**
     * RabbitMQ only: per-session user queues (/queue/notifications-user{session}) are created by the client's
     * SUBSCRIBE (non-durable, expiring once unused; arguments set in WebSocketAuthInterceptor). A SEND to
     * /queue/... from the server would declare the queue again and fail (dropping the relay's system session),
     * so server-side sends go to
     * /amq/queue/..., which publishes to the existing queue without declaring it (and is dropped if the
     * session is gone).
     */
    private static ChannelInterceptor amqQueueRewriter() {
        return new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                SimpMessageHeaderAccessor accessor =
                        MessageHeaderAccessor.getAccessor(message, SimpMessageHeaderAccessor.class);
                if (accessor == null || accessor.getMessageType() != SimpMessageType.MESSAGE) {
                    return message;
                }
                String destination = accessor.getDestination();
                if (destination == null || !destination.startsWith(QUEUE_PREFIX)) {
                    return message;
                }
                SimpMessageHeaderAccessor rewritten = SimpMessageHeaderAccessor.wrap(message);
                rewritten.setDestination(AMQ_QUEUE_PREFIX + destination.substring(QUEUE_PREFIX.length()));
                return MessageBuilder.createMessage(message.getPayload(), rewritten.getMessageHeaders());
            }
        };
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(authInterceptor);
    }
}
