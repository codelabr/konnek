package com.codelabr.chatserver.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** Runtime facts about this backend node; fields that cannot be determined are omitted. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class SystemInfoDTO {
    /** From the build info (META-INF/build-info.properties); absent when the build does not generate it. */
    private String applicationVersion;
    private String springBootVersion;
    private String javaVersion;
    private Long uptimeSeconds;
    private Instant lastRestart;
    /** Product name and version reported by the JDBC driver, e.g. "MySQL 8.4.3". */
    private String databaseType;
    /** Data + index size of the application schema; absent when it cannot be read. */
    private Long databaseSizeBytes;
}
