package com.codelabr.chatserver.config;

import com.codelabr.chatserver.service.PresenceService;
import com.codelabr.chatserver.service.TypingService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;

/**
 * Coordinates graceful shutdown so services stop touching Redis
 * before Spring destroys the Redis connection factory.
 *
 * Uses SmartLifecycle with high phase to stop early in shutdown sequence.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class GracefulShutdownConfig implements SmartLifecycle {

    private final PresenceService presenceService;
    private final TypingService typingService;

    private volatile boolean running = false;

    @Override
    public void start() {
        log.info("[Shutdown] Graceful shutdown coordinator started");
        running = true;
    }

    @Override
    public void stop() {
        log.info("[Shutdown] Signaling services to stop Redis operations");
        presenceService.onShutdown();
        typingService.onShutdown();

        log.info("[Shutdown] Graceful shutdown sequence completed");
        running = false;
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    /**
     * High phase number ensures this component stops BEFORE other components.
     * Spring stops components in descending phase order during shutdown.
     */
    @Override
    public int getPhase() {
        return Integer.MAX_VALUE - 1;
    }

    @Override
    public boolean isAutoStartup() {
        return true;
    }

    @Override
    public void stop(Runnable callback) {
        stop();
        callback.run();
    }
}
