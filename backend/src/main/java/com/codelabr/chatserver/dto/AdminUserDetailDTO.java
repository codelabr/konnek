package com.codelabr.chatserver.dto;

import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminUserDetailDTO {
    private UserDTO user;
    private UserServiceCodeDTO serviceCode;

    public static AdminUserDetailDTO of(UserDTO user, UserServiceCodeDTO serviceCode) {
        return AdminUserDetailDTO.builder()
                .user(user)
                .serviceCode(serviceCode)
                .build();
    }
}
