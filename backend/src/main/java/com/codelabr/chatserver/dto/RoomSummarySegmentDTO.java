package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.Map;

/** One summary segment: the messages {@code (fromMessageId, toMessageId]} and their summary ({@code content}). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoomSummarySegmentDTO {

    private Long id;
    private Long roomId;
    private Long fromMessageId;
    private Long toMessageId;
    /** First message of the segment the member can open ("Jump to messages"); null when none is left. */
    private Long firstMessageId;
    private Instant firstMessageAt;
    private Instant lastMessageAt;
    private Integer messageCount;
    private String language;
    /** {overview, topics[{title, points[]}], decisions[], actionItems[{owner, task, due}], openQuestions[]} */
    private Map<String, Object> content;
    private Instant createdAt;
    private Instant updatedAt;

    public static RoomSummarySegmentDTO fromEntity(RoomSummarySegment segment) {
        return RoomSummarySegmentDTO.builder()
                .id(segment.getId())
                .roomId(segment.getRoomId())
                .fromMessageId(segment.getFromMessageId())
                .toMessageId(segment.getToMessageId())
                .firstMessageAt(segment.getFirstMessageAt())
                .lastMessageAt(segment.getLastMessageAt())
                .messageCount(segment.getMessageCount())
                .language(segment.getLanguage())
                .content(segment.getContent())
                .createdAt(segment.getCreatedAt())
                .updatedAt(segment.getUpdatedAt())
                .build();
    }
}
