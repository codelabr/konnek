package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.util.SupportedLanguages;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Admin-editable server settings; every field is read by the services that enforce it. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ServerSettingsDTO {

    public static final int MAX_RETENTION_DAYS = 36500;

    @NotBlank(message = "is required")
    @Size(max = 255, message = "must be at most 255 characters")
    private String serverName;

    // Chat limits
    /** Applied as the stricter of this value and the multipart limit ({@link #uploadSizeCapMB}). */
    @NotNull(message = "is required")
    @Min(value = 1, message = "must be at least 1 MB")
    @Max(value = 1024, message = "must be at most 1024 MB")
    private Long maxFileUploadSizeMB;

    /**
     * Read only: the deployment's multipart limit in MB (spring.servlet.multipart.max-file-size), the highest
     * per-file limit that can take effect; null when unlimited. Ignored on update.
     */
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    private Long uploadSizeCapMB;

    @NotNull(message = "is required")
    @Min(value = 1, message = "must be at least 1")
    @Max(value = 20000, message = "must be at most 20000")
    private Integer maxMessageLength;

    @NotNull(message = "is required")
    @Min(value = 2, message = "must be at least 2")
    @Max(value = 100000, message = "must be at most 100000")
    private Integer maxRoomMembers;

    /** Groups and channels a user may have created and not archived; direct rooms do not count. */
    @NotNull(message = "is required")
    @Min(value = 1, message = "must be at least 1")
    @Max(value = 100000, message = "must be at most 100000")
    private Integer maxRoomsPerUser;

    /** 0 or empty keeps messages forever. */
    @Min(value = 0, message = "must be 0 (keep forever) or more")
    @Max(value = MAX_RETENTION_DAYS, message = "must be at most " + MAX_RETENTION_DAYS + " days")
    private Integer messageRetentionDays;

    @NotNull(message = "is required")
    @Min(value = 1, message = "must be at least 1 minute")
    @Max(value = 10080, message = "must be at most 10080 minutes (7 days)")
    private Integer messageEditTimeLimitMinutes;

    @NotNull(message = "is required")
    @Min(value = 1, message = "must be at least 1 minute")
    @Max(value = 10080, message = "must be at most 10080 minutes (7 days)")
    private Integer messageWithdrawTimeLimitMinutes;

    @NotNull(message = "is required")
    private Boolean autoArchiveInactiveRooms;

    @NotNull(message = "is required")
    @Min(value = 1, message = "must be at least 1 day")
    @Max(value = 3650, message = "must be at most 3650 days")
    private Integer inactiveThresholdDays;

    // Room summaries. Optional on update: a missing value keeps the stored one.
    private Boolean summaryEnabled;

    /** Read only: an LLM endpoint is configured (LLM_BASE_URL); summaries cannot run without one. */
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    private Boolean llmConfigured;

    @Min(value = 5, message = "must be at least 5 minutes")
    @Max(value = 1440, message = "must be at most 1440 minutes")
    private Integer summaryIntervalMinutes;

    @Min(value = 1, message = "must be at least 1")
    @Max(value = 1000, message = "must be at most 1000")
    private Integer summaryMinNewMessages;

    @Min(value = 1, message = "must be at least 1")
    @Max(value = 1000, message = "must be at most 1000")
    private Integer summaryManualMinNewMessages;

    @Min(value = 20, message = "must be at least 20")
    @Max(value = 1000, message = "must be at most 1000")
    private Integer summaryMaxMessagesPerSegment;

    @Min(value = 1, message = "must be at least 1")
    @Max(value = 1000, message = "must be at most 1000")
    private Integer summaryMaxRoomsPerRun;

    @Min(value = 0, message = "must be at least 0")
    @Max(value = 100, message = "must be at most 100")
    private Integer summaryManualPerHour;

    @Min(value = 0, message = "must be at least 0")
    @Max(value = 100, message = "must be at most 100")
    private Integer summaryManualPerDay;

    @Min(value = 0, message = "must be at least 0 minutes")
    @Max(value = 120, message = "must be at most 120 minutes")
    private Integer summaryRoomCooldownMinutes;

    @Min(value = 1, message = "must be at least 1")
    @Max(value = 500, message = "must be at most 500")
    private Integer summaryMaxQueuedManual;

    @Min(value = 1, message = "must be at least 1 day")
    @Max(value = 3650, message = "must be at most 3650 days")
    private Integer summaryRetentionDays;

    /** One of {@link SupportedLanguages#CODES}. */
    private String summaryLanguage;

    @JsonIgnore
    @AssertTrue(message = "must be a supported language")
    public boolean isSummaryLanguageSupported() {
        return summaryLanguage == null || SupportedLanguages.isSupported(summaryLanguage);
    }
}
