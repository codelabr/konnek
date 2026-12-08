package com.codelabr.chatserver.config;

import lombok.Getter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

@Configuration
@Getter
public class StorageProperties {

    @Value("${storage.limits.max-storage-bytes}")
    private Long maxStorageBytes;

    @Value("${storage.limits.warning-threshold-percent}")
    private Integer warningThresholdPercent;

    @Value("${storage.limits.critical-threshold-percent}")
    private Integer criticalThresholdPercent;

    // Per-user cap on uploaded chat media (default 10 GB) so one account cannot fill the shared storage
    @Value("${storage.limits.max-user-storage-bytes:10737418240}")
    private Long maxUserStorageBytes;

    @Value("${storage.temp-dir:}")
    private String tempDir;
}
