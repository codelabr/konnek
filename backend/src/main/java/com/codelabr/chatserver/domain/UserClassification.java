package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

/**
 * UserClassification - Represents a user-defined classification/category for organizing conversations.
 * Each user can create their own classifications (e.g., "Work", "Family", "Important").
 */
@Entity
@Table(name = "user_classifications", indexes = {
    @Index(name = "idx_classification_user_id", columnList = "user_id"),
    @Index(name = "idx_classification_user_sort", columnList = "user_id, sortOrder")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserClassification extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(length = 7)
    @Builder.Default
    private String color = "#6366F1"; // Default indigo color (hex format)

    @Column(nullable = false)
    @Builder.Default
    private Integer sortOrder = 0;
}
