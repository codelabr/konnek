package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.UserServiceCode;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserServiceCodeDTO {
    private Long id;
    private Long userId;
    private String serviceCode;
    private Boolean active;
    private Instant assignedAt;
    private Long assignedById;
    private String assignedByName;
    private String description;
    // Whether a SIP password is set; the password itself is never returned to admins
    private Boolean hasSipPassword;
    private Instant createdAt;

    public static UserServiceCodeDTO fromEntity(UserServiceCode serviceCode) {
        UserServiceCodeDTOBuilder builder = UserServiceCodeDTO.builder()
                .id(serviceCode.getId())
                .userId(serviceCode.getUser().getId())
                .serviceCode(serviceCode.getServiceCode())
                .active(serviceCode.getActive())
                .assignedAt(serviceCode.getAssignedAt())
                .description(serviceCode.getDescription())
                .hasSipPassword(serviceCode.getSipPassword() != null && !serviceCode.getSipPassword().isEmpty())
                .createdAt(serviceCode.getCreatedAt());

        if (serviceCode.getAssignedBy() != null) {
            builder.assignedById(serviceCode.getAssignedBy().getId());
            builder.assignedByName(serviceCode.getAssignedBy().getDisplayName());
        }

        return builder.build();
    }
}
