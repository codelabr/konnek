package com.codelabr.chatserver.websocket.web;

import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.service.MessageService;
import com.codelabr.chatserver.service.TypingService;
import com.codelabr.chatserver.websocket.model.SendMessageRequest;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** A rejected /app/message.send reaches the sender as ERROR on /user/queue/errors with the client's message id. */
class WebSocketMessageHandlerTest {

    private static final String KC = "kc-alice";

    private MessageService messageService;
    private SimpMessagingTemplate messagingTemplate;
    private WebSocketMessageHandler handler;
    private final Principal principal = new UsernamePasswordAuthenticationToken(KC, null, List.of());

    @BeforeEach
    void setUp() {
        messageService = mock(MessageService.class);
        messagingTemplate = mock(SimpMessagingTemplate.class);
        handler = new WebSocketMessageHandler(messageService, mock(TypingService.class), messagingTemplate);
    }

    private static SendMessageRequest request() {
        return SendMessageRequest.builder()
                .roomId(9L)
                .type(Message.MessageType.TEXT)
                .content(Map.of("text", "too long"))
                .clientMessageId("pending-1")
                .build();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> sentError() {
        ArgumentCaptor<WebSocketMessage> captor = ArgumentCaptor.forClass(WebSocketMessage.class);
        verify(messagingTemplate).convertAndSendToUser(eq(KC), eq("/queue/errors"), captor.capture());
        assertThat(captor.getValue().getType()).isEqualTo(WebSocketMessage.MessageType.ERROR);
        return (Map<String, Object>) captor.getValue().getData();
    }

    @Test
    void validationErrorIsSentToTheSenderWithTheClientMessageId() {
        when(messageService.sendMessage(eq(KC), any()))
                .thenThrow(new BadRequestException("MESSAGE_TOO_LONG", "Message exceeds the maximum length of 10 characters"));

        handler.sendMessage(request(), principal);

        assertThat(sentError())
                .containsEntry("clientMessageId", "pending-1")
                .containsEntry("roomId", 9L)
                .containsEntry("status", 400)
                .containsEntry("code", "MESSAGE_TOO_LONG")
                .containsEntry("message", "Message exceeds the maximum length of 10 characters");
    }

    @Test
    void unexpectedErrorIsSentAsAGeneric500() {
        when(messageService.sendMessage(eq(KC), any())).thenThrow(new IllegalStateException("db down"));

        handler.sendMessage(request(), principal);

        assertThat(sentError())
                .containsEntry("status", 500)
                .containsEntry("code", "MESSAGE_SEND_FAILED")
                .containsEntry("clientMessageId", "pending-1");
    }

    @Test
    void successSendsNoError() {
        when(messageService.sendMessage(eq(KC), any())).thenReturn(MessageDTO.builder().id(1L).build());

        handler.sendMessage(request(), principal);

        verify(messagingTemplate, never()).convertAndSendToUser(anyString(), anyString(), any());
    }
}
