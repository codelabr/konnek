package com.codelabr.chatserver.service;

import com.codelabr.chatserver.exception.BadRequestException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/**
 * Applies the server setting maxMessageLength to the text a user writes into a message, on send and on edit.
 * Free-text keys of the content JSON ({@link #FREE_TEXT_KEYS}: the text or media caption, the personal message of a
 * forward) must be strings of at most maxMessageLength characters; the whole serialized content is bounded by
 * {@link #maxContentBytes(int)} so other keys (quotes, file names, metadata) cannot be used to store large payloads.
 */
@Component
@RequiredArgsConstructor
public class MessageContentValidator {

    static final List<String> FREE_TEXT_KEYS = List.of("text", "personalMessage", "caption");
    /** Room for metadata (quote, forward info, file names, gallery entries) on top of the free text. */
    static final int CONTENT_METADATA_BYTES = 64 * 1024;
    /** Up to three free-text values (text, personal message, quoted text) at 4 UTF-8 bytes per character. */
    static final int TEXT_VALUES_PER_MESSAGE = 3;
    static final int MAX_UTF8_BYTES_PER_CHAR = 4;

    private final SettingsService settingsService;
    private final ObjectMapper objectMapper;

    public void validateContent(Map<String, Object> content) {
        if (content == null) {
            return;
        }
        int maxLength = settingsService.getServerSettings().getMaxMessageLength();
        for (String key : FREE_TEXT_KEYS) {
            if (content.containsKey(key)) {
                requireTextWithinLimit(key, content.get(key), maxLength);
            }
        }
        long maxBytes = maxContentBytes(maxLength);
        if (serializedSize(content) > maxBytes) {
            throw new BadRequestException("MESSAGE_CONTENT_TOO_LARGE",
                    "Message content exceeds the maximum size of " + maxBytes + " bytes");
        }
    }

    /** New text of an edited message. */
    public void validateEditedText(String text) {
        requireTextWithinLimit("text", text, settingsService.getServerSettings().getMaxMessageLength());
    }

    static long maxContentBytes(int maxMessageLength) {
        return CONTENT_METADATA_BYTES + (long) TEXT_VALUES_PER_MESSAGE * MAX_UTF8_BYTES_PER_CHAR * maxMessageLength;
    }

    private static void requireTextWithinLimit(String key, Object value, int maxLength) {
        if (value == null) {
            return;
        }
        if (!(value instanceof String text)) {
            throw new BadRequestException("INVALID_MESSAGE_CONTENT", "Message field '" + key + "' must be text");
        }
        // Characters as users count them (code points), so an emoji counts once
        if (text.codePointCount(0, text.length()) > maxLength) {
            throw new BadRequestException("MESSAGE_TOO_LONG",
                    "Message exceeds the maximum length of " + maxLength + " characters");
        }
    }

    private long serializedSize(Map<String, Object> content) {
        try {
            return objectMapper.writeValueAsString(content).getBytes(StandardCharsets.UTF_8).length;
        } catch (JsonProcessingException e) {
            throw new BadRequestException("INVALID_MESSAGE_CONTENT", "Message content is not valid JSON");
        }
    }
}
