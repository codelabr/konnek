package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.SipConfiguration;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SipConfigurationDTO {
    private Long id;
    private String name;
    private String sipUri;
    private String wsServer;
    private Boolean active;
    private String description;
    private Instant updatedAt;

    /**
     * Create DTO without sensitive info (for client use)
     */
    public static SipConfigurationDTO fromEntity(SipConfiguration config) {
        return SipConfigurationDTO.builder()
                .id(config.getId())
                .name(config.getName())
                .sipUri(config.getSipUri())
                .wsServer(config.getWsServer())
                .active(config.getActive())
                .description(config.getDescription())
                .updatedAt(config.getUpdatedAt())
                .build();
    }

    /** Only on the current user's own SIP config: the password of their extension (UserServiceCode). */
    @Setter
    private String password;
}
