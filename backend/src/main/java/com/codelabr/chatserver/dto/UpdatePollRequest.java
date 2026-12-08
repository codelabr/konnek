package com.codelabr.chatserver.dto;

import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.Instant;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdatePollRequest {

    @Size(max = 500)
    private String question;

    @Size(min = 2, max = 5)
    private List<String> options;

    private Boolean isAnonymous;

    private Instant expiresAt;
}
