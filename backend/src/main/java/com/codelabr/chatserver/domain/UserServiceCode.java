package com.codelabr.chatserver.domain;

import com.codelabr.chatserver.security.EncryptedStringConverter;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Represents a SIP service code assignment for a user.
 * Users with an active service code can make SIP calls.
 */
@Entity
@Table(name = "user_service_codes", indexes = {
    @Index(name = "idx_service_code_user", columnList = "user_id"),
    @Index(name = "idx_service_code_code", columnList = "serviceCode")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserServiceCode extends BaseEntity {

    /**
     * The user this service code is assigned to
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    /**
     * The service code (e.g., "86666")
     */
    @Column(nullable = false)
    private String serviceCode;

    /**
     * Whether this service code is currently active
     */
    @Column(nullable = false)
    @Builder.Default
    private Boolean active = true;

    /**
     * When the service code was assigned
     */
    @Column(nullable = false)
    private Instant assignedAt;

    /**
     * The admin user who assigned this service code
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_by_id")
    private User assignedBy;

    /**
     * Optional description/notes about this assignment
     */
    @Column(length = 255)
    private String description;

    /**
     * This extension's own SIP password (encrypted at rest). Only ever returned to the user it belongs to.
     */
    @Column(name = "sip_password", length = 512)
    @Convert(converter = EncryptedStringConverter.class)
    private String sipPassword;
}
