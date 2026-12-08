package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.SipCallLog;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SipCallLogRequest {

    @NotBlank(message = "Phone number is required")
    private String phoneNumber;

    @NotNull(message = "Direction is required")
    private SipCallLog.CallDirection direction;

    @NotNull(message = "Status is required")
    private SipCallLog.CallStatus status;

    private Instant startedAt;
    private Instant endedAt;
    private Long durationSeconds;

    // Optional: contact name to store as snapshot
    private String contactName;
}
