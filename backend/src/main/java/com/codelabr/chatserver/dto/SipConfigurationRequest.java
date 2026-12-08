package com.codelabr.chatserver.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SipConfigurationRequest {

    @NotBlank(message = "Name is required")
    @Size(max = 255, message = "Name must be at most 255 characters")
    private String name;

    /** SIP domain (field name kept for API compatibility). */
    @NotBlank(message = "SIP domain is required")
    @Size(max = 255, message = "SIP domain must be at most 255 characters")
    private String sipUri;

    @NotBlank(message = "WebSocket server is required")
    @Size(max = 500, message = "WebSocket server must be at most 500 characters")
    private String wsServer;

    @Size(max = 500, message = "Description must be at most 500 characters")
    private String description;
}
