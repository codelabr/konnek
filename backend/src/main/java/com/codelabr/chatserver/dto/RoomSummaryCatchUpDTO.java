package com.codelabr.chatserver.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * The "you missed N messages" card: the caller's unread count and the segments covering those messages, oldest
 * first. Empty when fewer than the card's threshold are unread or summaries are off for the caller.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoomSummaryCatchUpDTO {

    private long unreadCount;
    /** The caller's read watermark; the card sits above the first message after it. */
    private Long lastReadMessageId;
    private List<RoomSummarySegmentDTO> segments;
}
