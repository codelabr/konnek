package com.codelabr.chatserver.websocket.model;

import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WebSocketMessage {
    private MessageType type;
    private Instant timestamp;
    private Object data;

    public enum MessageType {
        // Outbound (Server -> Client)
        MESSAGE_NEW,
        MESSAGE_UPDATED,
        MESSAGE_DELETED,
        TYPING_INDICATOR,
        PRESENCE_CHANGED,
        ROOM_CREATED,
        ROOM_UPDATED,
        ROOM_DELETED,
        USER_JOINED,
        USER_LEFT,
        CALL_EVENT,
        GROUP_CALL_EVENT,
        SIP_CALL_EVENT,
        LOCATION_SHARE_STARTED,
        LOCATION_UPDATED,
        LOCATION_SHARE_ENDED,
        READ_RECEIPT,
        // {roomId, userId, lastReadMessageId}: everything up to that message has been read by userId
        READ_WATERMARK,
        REACTION_ADDED,
        REACTION_REMOVED,
        REACTION_UPDATED,
        MESSAGE_PINNED,
        MESSAGE_UNPINNED,
        POLL_CREATED,
        POLL_VOTED,
        POLL_UPDATED,
        POLL_CLOSED,
        POLL_REOPENED,
        POLL_DELETED,
        USER_PROFILE_UPDATED,
        NICKNAME_UPDATED,
        ROOM_SETTINGS_UPDATED,
        CLASSIFICATION_UPDATED,
        FRIEND_REQUEST_SENT,
        FRIEND_REQUEST_ACCEPTED,
        FRIEND_REQUEST_REJECTED,
        FRIEND_REQUEST_WITHDRAWN,
        FRIEND_REMOVED,
        USER_SETTINGS_UPDATED,
        // On /topic/settings after an admin saves server settings; data = the /api/settings/client object
        SETTINGS_UPDATED,
        MESSAGE_DELETED_FOR_ME,
        // On /topic/room.{id}: a summary segment was written, replaced or removed; data = {roomId, segmentId}.
        // Carries no summary text: clients with summaries on re-fetch through the API.
        ROOM_SUMMARY_UPDATED,
        // On /user/queue/errors: {clientMessageId, roomId, status, code, message} for a failed /app/message.send
        ERROR,

        // Inbound (Client -> Server)
        MESSAGE_SEND,
        MESSAGE_EDIT,
        MESSAGE_DELETE,
        TYPING_START,
        TYPING_STOP,
        PRESENCE_UPDATE,
        ROOM_JOIN,
        ROOM_LEAVE,
        MEDIA_UPLOAD,
        LOCATION_SHARE,
        LOCATION_UPDATE,
        LOCATION_STOP,
        CALL_INITIATE,
        CALL_END,
        READ_RECEIPT_SEND
    }
}
