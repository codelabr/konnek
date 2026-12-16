package com.codelabr.chatserver.summary;

import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

/**
 * Deployment settings of the LLM that writes room summaries ({@code app.summary.llm.*}, env {@code LLM_*}). The
 * admin-editable behaviour (interval, limits, language) lives in {@code server_configuration}.
 */
@Configuration
@Getter
@NoArgsConstructor
@AllArgsConstructor(access = AccessLevel.PACKAGE) // tests
public class SummaryProperties {

    @Value("${app.summary.llm.base-url:}")
    private String baseUrl;

    @Value("${app.summary.llm.model:qwen2.5:7b-instruct}")
    private String model;

    @Value("${app.summary.llm.api-key:}")
    private String apiKey;

    @Value("${app.summary.llm.connect-timeout-ms:3000}")
    private int connectTimeoutMs;

    @Value("${app.summary.llm.read-timeout-ms:180000}")
    private int readTimeoutMs;

    @Value("${app.summary.llm.max-concurrency:1}")
    private int maxConcurrency;

    @Value("${app.summary.llm.context-tokens:16384}")
    private int contextTokens;

    /**
     * OpenAI {@code reasoning_effort}; "none" keeps reasoning models (qwen3, deepseek-r1) from thinking at length
     * before the JSON answer. Blank leaves the parameter out, for servers that reject it.
     */
    @Value("${app.summary.llm.reasoning-effort:none}")
    private String reasoningEffort;

    /** An LLM endpoint is configured; without one the feature is unavailable. */
    public boolean isLlmConfigured() {
        return baseUrl != null && !baseUrl.isBlank();
    }
}
