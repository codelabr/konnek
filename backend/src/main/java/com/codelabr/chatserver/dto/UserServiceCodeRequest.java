package com.codelabr.chatserver.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserServiceCodeRequest {

    @NotNull(message = "User ID is required")
    private Long userId;

    @NotBlank(message = "Service code is required")
    @Size(max = 50, message = "Service code must be at most 50 characters")
    private String serviceCode;

    @Size(max = 255, message = "Description must be at most 255 characters")
    private String description;

    /** Optional: the extension's own SIP password. Blank keeps the current one when the code is unchanged. */
    private String sipPassword;
}
