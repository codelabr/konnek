package com.codelabr.chatserver.dto;

import lombok.*;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReactionDTO {
    private String emoji;
    private List<UserDTO> users;
    private Integer count;
}
