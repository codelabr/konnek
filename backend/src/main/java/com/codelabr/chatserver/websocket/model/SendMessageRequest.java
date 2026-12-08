package com.codelabr.chatserver.websocket.model;

import com.codelabr.chatserver.domain.Message;
import lombok.*;

import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SendMessageRequest {
    private Long roomId;
    private Message.MessageType type;
    private Map<String, Object> content;
    private Long threadId;
    /** Client-generated id echoed in the MESSAGE_NEW broadcast and in a send error on /user/queue/errors. */
    private String clientMessageId;
}
