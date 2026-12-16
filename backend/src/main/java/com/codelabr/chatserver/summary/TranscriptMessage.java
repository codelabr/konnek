package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Message.MessageType;

import java.time.Instant;
import java.util.Map;

/**
 * A message as the summary pipeline sees it: what the transcript needs and nothing else (no ids of users, no
 * storage URLs). {@code replyToSender}/{@code replyToText} describe the message it answers, when there is one.
 */
public record TranscriptMessage(long id, Instant timestamp, String senderName, String senderUsername,
                                MessageType type, Map<String, Object> content,
                                String replyToSender, String replyToText) {
}
