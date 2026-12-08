package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Room;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ForwardTargetDTO {
    private Long id;
    private String type;           // "ROOM" or "CONTACT"
    private String name;           // Room name or contact displayName
    private String avatarUrl;
    private Room.RoomType roomType; // DIRECT/GROUP/CHANNEL (null for contacts)
    private Integer participantCount; // For groups/channels
    private Instant lastActivity;  // For sorting
    private Long contactUserId;    // User ID for contacts (to create DIRECT room if needed)

}
