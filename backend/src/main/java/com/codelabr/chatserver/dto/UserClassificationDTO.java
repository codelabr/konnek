package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.UserClassification;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserClassificationDTO {
    private Long id;
    private String name;
    private String color;
    private Integer sortOrder;
    private Instant createdAt;
    private Instant updatedAt;

    public static UserClassificationDTO fromEntity(UserClassification classification) {
        if (classification == null) return null;
        return UserClassificationDTO.builder()
                .id(classification.getId())
                .name(classification.getName())
                .color(classification.getColor())
                .sortOrder(classification.getSortOrder())
                .createdAt(classification.getCreatedAt())
                .updatedAt(classification.getUpdatedAt())
                .build();
    }
}
