package com.codelabr.chatserver.summary;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Stops calling the LLM for a while after repeated failures across rooms (the model is down or overloaded), so
 * the planner and "Summarize now" do not pile more work on it. State lives in Redis and is shared by all nodes.
 * A Redis failure counts as "closed": summaries keep trying and fail on their own.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SummaryCircuitBreaker {

    static final String FAILURES_KEY = "summary:failures";
    static final String OPEN_KEY = "summary:circuit";
    static final int FAILURE_THRESHOLD = 5;
    static final Duration OPEN_FOR = Duration.ofMinutes(5);
    /** Failures older than this are forgotten. */
    static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);

    private final RedisTemplate<String, String> redisTemplate;

    public boolean isOpen() {
        try {
            return Boolean.TRUE.equals(redisTemplate.hasKey(OPEN_KEY));
        } catch (RuntimeException e) {
            log.warn("[Summary] Circuit state unavailable: {}", e.getMessage());
            return false;
        }
    }

    public void recordSuccess() {
        try {
            redisTemplate.delete(FAILURES_KEY);
        } catch (RuntimeException e) {
            log.warn("[Summary] Could not reset the failure count: {}", e.getMessage());
        }
    }

    /** Counts a failed LLM call; the fifth in a row opens the circuit for {@link #OPEN_FOR}. */
    public void recordFailure() {
        try {
            Long failures = redisTemplate.opsForValue().increment(FAILURES_KEY);
            redisTemplate.expire(FAILURES_KEY, FAILURE_WINDOW);
            if (failures != null && failures >= FAILURE_THRESHOLD) {
                redisTemplate.opsForValue().set(OPEN_KEY, "1", OPEN_FOR);
                redisTemplate.delete(FAILURES_KEY);
                log.warn("[Summary] LLM failed {} times in a row; pausing summaries for {}", failures, OPEN_FOR);
            }
        } catch (RuntimeException e) {
            log.warn("[Summary] Could not record an LLM failure: {}", e.getMessage());
        }
    }
}
