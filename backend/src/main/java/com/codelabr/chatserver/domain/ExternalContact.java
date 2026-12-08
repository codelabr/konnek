package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

/**
 * Represents an external contact (phone contact not in the chat system).
 * Each user manages their own private list of external contacts.
 */
@Entity
@Table(name = "external_contacts", indexes = {
    @Index(name = "idx_external_contact_user", columnList = "user_id"),
    @Index(name = "idx_external_contact_phone", columnList = "phoneNumber"),
    @Index(name = "idx_external_contact_user_phone", columnList = "user_id, phoneNumber", unique = true)
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ExternalContact extends BaseEntity {

    /**
     * The user who owns this contact
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    /**
     * Contact's display name (required)
     */
    @Column(nullable = false)
    private String name;

    /**
     * Contact's phone number (required, Vietnam format)
     */
    @Column(nullable = false)
    private String phoneNumber;

    /**
     * Contact's email address (optional)
     */
    private String email;

    /**
     * Notes about the contact (optional)
     */
    @Column(length = 500)
    private String notes;

    /**
     * Contact's avatar URL (optional)
     */
    private String avatarUrl;
}
