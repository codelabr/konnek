package com.codelabr.chatserver.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExternalContactRequest {

    @NotBlank(message = "Name is required")
    @Size(max = 255, message = "Name must be at most 255 characters")
    private String name;

    @NotBlank(message = "Phone number is required")
    @Pattern(regexp = "^(0[35789][0-9]{8}|\\+84[35789][0-9]{8})$",
             message = "Invalid Vietnam phone number format")
    private String phoneNumber;

    @Size(max = 255, message = "Email must be at most 255 characters")
    private String email;

    @Size(max = 500, message = "Notes must be at most 500 characters")
    private String notes;

    @Size(max = 500, message = "Avatar URL must be at most 500 characters")
    private String avatarUrl;
}
