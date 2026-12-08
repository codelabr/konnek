package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

/**
 * System-wide SIP configuration settings.
 * Shared by all users with SIP access.
 * Managed by admins.
 */
@Entity
@Table(name = "sip_configuration")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SipConfiguration extends BaseEntity {

    /**
     * A name/identifier for this configuration
     */
    @Column(nullable = false)
    private String name;

    /**
     * SIP domain the extensions register on (e.g., "pbx.example.com"); "sip:user@domain" values are accepted and
     * reduced to the domain when a user's SIP URI is built.
     */
    @Column(nullable = false)
    private String sipUri;

    /**
     * WebSocket server URL (e.g., "wss://report-linhanh.dxws.io:8089/ws")
     */
    @Column(nullable = false)
    private String wsServer;

    /**
     * Whether this configuration is currently active
     */
    @Column(nullable = false)
    @Builder.Default
    private Boolean active = true;

    /**
     * The admin who last updated this configuration
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by_id")
    private User updatedBy;

    /**
     * Optional description/notes
     */
    @Column(length = 500)
    private String description;
}
