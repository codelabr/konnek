package com.codelabr.chatserver.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * A page of summary segments, newest first. {@code nextCursor} is passed back as {@code before} for older
 * segments; null when there are none.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoomSummaryPageDTO {

    private List<RoomSummarySegmentDTO> segments;
    private Long nextCursor;
    private RoomSummaryStateDTO state;
}
