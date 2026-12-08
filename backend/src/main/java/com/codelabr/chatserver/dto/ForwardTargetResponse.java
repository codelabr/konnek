package com.codelabr.chatserver.dto;

import lombok.*;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ForwardTargetResponse {
    private List<ForwardTargetDTO> items;
    private boolean hasMore;
    private int totalCount;
}
