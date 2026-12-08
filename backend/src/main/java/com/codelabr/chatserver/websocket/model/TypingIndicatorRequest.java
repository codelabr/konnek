package com.codelabr.chatserver.websocket.model;

import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TypingIndicatorRequest {
    private Long roomId;
    private boolean isTyping;
}
