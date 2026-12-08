package com.codelabr.chatserver.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Response DTO for searching strangers (non-friends) to send friend requests.
 * Each user includes their friend request status relative to the current user.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StrangerSearchResponse {

    private List<StrangerUserDTO> items;
    private boolean hasMore;
    private long total;

    /**
     * Extended UserDTO with friend request status information.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StrangerUserDTO {
        private Long id;
        private String username;
        private String displayName;
        private String avatarUrl;
        private Integer avatarPositionX;
        private Integer avatarPositionY;
        private Double avatarZoom;

        /**
         * Friend request status:
         * - NONE: No pending request, user can send a request
         * - PENDING_SENT: Current user has already sent a request to this user
         * - PENDING_RECEIVED: This user has sent a request to the current user
         */
        private RequestStatus requestStatus;

        /**
         * If requestStatus is PENDING_SENT or PENDING_RECEIVED, this is the ID of the pending Friend record.
         * Useful for withdrawing the request or navigating to it.
         */
        private Long pendingRequestId;

        public enum RequestStatus {
            NONE,
            PENDING_SENT,
            PENDING_RECEIVED
        }
    }
}
