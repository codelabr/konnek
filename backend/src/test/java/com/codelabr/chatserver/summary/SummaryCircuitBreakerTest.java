package com.codelabr.chatserver.summary;

import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SummaryCircuitBreakerTest {

    @SuppressWarnings("unchecked")
    private final RedisTemplate<String, String> redis = mock(RedisTemplate.class);
    @SuppressWarnings("unchecked")
    private final ValueOperations<String, String> values = mock(ValueOperations.class);
    private final SummaryCircuitBreaker breaker = new SummaryCircuitBreaker(redis);

    @Test
    void opensAfterTheFifthFailureInARow() {
        when(redis.opsForValue()).thenReturn(values);
        when(values.increment(SummaryCircuitBreaker.FAILURES_KEY)).thenReturn(4L, 5L);

        breaker.recordFailure();
        verify(values, never()).set(SummaryCircuitBreaker.OPEN_KEY, "1", SummaryCircuitBreaker.OPEN_FOR);

        breaker.recordFailure();
        verify(values).set(SummaryCircuitBreaker.OPEN_KEY, "1", SummaryCircuitBreaker.OPEN_FOR);
        verify(redis).delete(SummaryCircuitBreaker.FAILURES_KEY);
        verify(redis, org.mockito.Mockito.times(2)).expire(SummaryCircuitBreaker.FAILURES_KEY,
                SummaryCircuitBreaker.FAILURE_WINDOW);
    }

    @Test
    void isOpenWhileTheKeyExists() {
        when(redis.hasKey(SummaryCircuitBreaker.OPEN_KEY)).thenReturn(true, false);

        assertThat(breaker.isOpen()).isTrue();
        assertThat(breaker.isOpen()).isFalse();
    }

    @Test
    void aSuccessResetsTheFailureCount() {
        breaker.recordSuccess();

        verify(redis).delete(SummaryCircuitBreaker.FAILURES_KEY);
    }

    @Test
    void redisFailuresKeepTheCircuitClosed() {
        when(redis.hasKey(SummaryCircuitBreaker.OPEN_KEY)).thenThrow(new RedisConnectionFailureException("down"));
        when(redis.opsForValue()).thenThrow(new RedisConnectionFailureException("down"));

        assertThat(breaker.isOpen()).isFalse();
        breaker.recordFailure(); // no exception
    }
}
