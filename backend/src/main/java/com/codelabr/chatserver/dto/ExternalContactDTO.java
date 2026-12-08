package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.ExternalContact;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExternalContactDTO {
    private Long id;
    private Long userId;
    private String name;
    private String phoneNumber;
    private String email;
    private String notes;
    private String avatarUrl;
    private Instant createdAt;
    private Instant updatedAt;

    public static ExternalContactDTO fromEntity(ExternalContact contact) {
        return ExternalContactDTO.builder()
                .id(contact.getId())
                .userId(contact.getUser().getId())
                .name(contact.getName())
                .phoneNumber(contact.getPhoneNumber())
                .email(contact.getEmail())
                .notes(contact.getNotes())
                .avatarUrl(contact.getAvatarUrl())
                .createdAt(contact.getCreatedAt())
                .updatedAt(contact.getUpdatedAt())
                .build();
    }
}
