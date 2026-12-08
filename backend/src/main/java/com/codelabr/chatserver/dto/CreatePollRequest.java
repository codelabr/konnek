package com.codelabr.chatserver.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.Instant;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreatePollRequest {

    @NotNull
    private Long roomId;

    @NotBlank
    @Size(max = 500)
    private String question;

    @NotNull
    @Size(min = 2, max = 5)
    private List<String> options;

    @Builder.Default
    private Boolean isAnonymous = false;

    private Instant expiresAt;
}
