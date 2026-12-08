package com.codelabr.chatserver.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Response DTO for unified user search for chat.
 * Returns friends and non-friends (others) in separate groups with pagination metadata.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatUserSearchResponse {

    private UserGroup friends;
    private UserGroup others;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UserGroup {
        private List<UserDTO> items;
        private boolean hasMore;
        private long total;
    }
}
