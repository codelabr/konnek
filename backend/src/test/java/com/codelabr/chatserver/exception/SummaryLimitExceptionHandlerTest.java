package com.codelabr.chatserver.exception;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

class SummaryLimitExceptionHandlerTest {

    @Test
    void rendersTheCodeAndARetryAfterHeaderInWholeSeconds() {
        ResponseEntity<ErrorResponse> response = new GlobalExceptionHandler().handleSummaryLimit(
                new SummaryLimitException(HttpStatus.TOO_MANY_REQUESTS, SummaryLimitException.ROOM_COOLDOWN,
                        "Try again later", Duration.ofMillis(90_500)));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(response.getHeaders().getFirst(HttpHeaders.RETRY_AFTER)).isEqualTo("91");
        assertThat(response.getBody().getError()).isEqualTo("SUMMARY_ROOM_COOLDOWN");
        assertThat(response.getBody().getDetails()).containsEntry("retryAfterSeconds", 91L);
    }

    @Test
    void neverAsksForLessThanOneSecond() {
        assertThat(new SummaryLimitException(HttpStatus.SERVICE_UNAVAILABLE, SummaryLimitException.BUSY, "busy",
                Duration.ZERO).retryAfterSeconds()).isEqualTo(1);
    }
}
