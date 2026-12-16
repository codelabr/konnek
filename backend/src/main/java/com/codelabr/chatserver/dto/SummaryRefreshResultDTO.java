package com.codelabr.chatserver.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Answer to "Summarize now": {@code QUEUED} (a job will run, 202) or {@code UP_TO_DATE} (nothing new, 200). The
 * remaining counts are present when this request used a quota slot.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class SummaryRefreshResultDTO {

    public static final String QUEUED = "QUEUED";
    public static final String UP_TO_DATE = "UP_TO_DATE";

    private String status;
    private Long remainingThisHour;
    private Long remainingToday;
}
