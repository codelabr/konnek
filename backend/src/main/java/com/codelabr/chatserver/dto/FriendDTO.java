package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Friend;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FriendDTO {
    private Long id;
    private UserDTO user;
    private UserDTO friend;
    private Friend.FriendStatus status;
    private Long requestedBy;
    private String nickname;
    private String requestMessage;
    private Instant createdAt;
    private Instant updatedAt;

    public static FriendDTO fromEntity(Friend friend) {
        return FriendDTO.builder()
                .id(friend.getId())
                .user(UserDTO.fromEntity(friend.getUser()))
                .friend(UserDTO.fromEntity(friend.getFriend()))
                .status(friend.getStatus())
                .requestedBy(friend.getRequestedBy())
                .nickname(friend.getNickname())
                .requestMessage(friend.getRequestMessage())
                .createdAt(friend.getCreatedAt())
                .updatedAt(friend.getUpdatedAt())
                .build();
    }
}
