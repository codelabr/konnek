package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.Reaction;
import lombok.*;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MessageDTO {
    private Long id;
    private Long roomId;
    private UserDTO sender;
    private Message.MessageType type;
    private Map<String, Object> content;
    private Instant timestamp;
    private Long threadId;
    private Boolean isEdited;
    private Boolean isDeleted;
    private Instant editedAt;
    private Boolean isPinned;
    private Instant pinnedAt;
    private UserDTO pinnedBy;
    private Set<Long> readBy;
    private int readCount;
    private List<ReactionDTO> reactions;
    private MediaDTO media;
    private LocationDTO location;
    /**
     * Echo of the sender's {@code clientMessageId} on the MESSAGE_NEW broadcast of a message sent over STOMP, so the
     * sender's client can match it to its pending entry; null everywhere else.
     */
    private String clientMessageId;

    public static MessageDTO fromEntity(Message message) {
        // Group reactions by emoji
        List<ReactionDTO> reactionDTOs = message.getReactions().stream()
                .collect(Collectors.groupingBy(Reaction::getEmoji))
                .entrySet().stream()
                .map(entry -> {
                    String emoji = entry.getKey();
                    List<Reaction> reactionsForEmoji = entry.getValue();
                    List<UserDTO> users = reactionsForEmoji.stream()
                            .map(r -> UserDTO.fromEntity(r.getUser()))
                            .collect(Collectors.toList());
                    return ReactionDTO.builder()
                            .emoji(emoji)
                            .users(users)
                            .count(users.size())
                            .build();
                })
                .collect(Collectors.toList());

        return MessageDTO.builder()
                .id(message.getId())
                .roomId(message.getRoom().getId())
                .sender(UserDTO.fromEntity(message.getSender()))
                .type(message.getType())
                .content(message.getContent())
                .timestamp(message.getTimestamp())
                .threadId(message.getThread() != null ? message.getThread().getId() : null)
                .isEdited(message.getIsEdited())
                .isDeleted(message.getIsDeleted())
                .editedAt(message.getEditedAt())
                .isPinned(message.getIsPinned())
                .pinnedAt(message.getPinnedAt())
                .pinnedBy(message.getPinnedBy() != null ? UserDTO.fromEntity(message.getPinnedBy()) : null)
                // Filled from read watermarks for history pages (MessageService.applyReadState); a freshly
                // sent or updated message carries no read state
                .readBy(new LinkedHashSet<>())
                .readCount(0)
                .reactions(reactionDTOs)
                .media(message.getMedia() != null ? MediaDTO.fromEntity(message.getMedia()) : null)
                .location(message.getLocation() != null ? LocationDTO.fromEntity(message.getLocation()) : null)
                .build();
    }
}
