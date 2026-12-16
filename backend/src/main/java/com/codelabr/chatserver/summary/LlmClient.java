package com.codelabr.chatserver.summary;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Client for the self-hosted summary LLM through the OpenAI-compatible API ({@code /chat/completions},
 * {@code /models}) that Ollama, vLLM and the llama.cpp server all offer. Without {@code LLM_BASE_URL} it is
 * disabled and every call fails with a non-retryable {@link LlmException}.
 */
@Slf4j
@Component
public class LlmClient {

    static final double TEMPERATURE = 0.2;

    private final SummaryProperties properties;
    private final RestClient restClient;

    @Autowired
    public LlmClient(SummaryProperties properties) {
        this(properties, defaultBuilder(properties));
    }

    LlmClient(SummaryProperties properties, RestClient.Builder builder) {
        this.properties = properties;
        builder.baseUrl(isEnabled() ? properties.getBaseUrl().replaceAll("/+$", "") : "http://localhost")
                .defaultHeader(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE);
        if (properties.getApiKey() != null && !properties.getApiKey().isBlank()) {
            builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + properties.getApiKey());
        }
        this.restClient = builder.build();
        if (isEnabled()) {
            log.info("[Summary] LLM at {} (model '{}')", properties.getBaseUrl(), properties.getModel());
        } else {
            log.info("[Summary] LLM not configured (LLM_BASE_URL empty); room summaries are unavailable");
        }
    }

    private static RestClient.Builder defaultBuilder(SummaryProperties properties) {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()))
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofMillis(properties.getReadTimeoutMs()));
        return RestClient.builder().requestFactory(requestFactory);
    }

    public boolean isEnabled() {
        return properties.isLlmConfigured();
    }

    public String model() {
        return properties.getModel();
    }

    /**
     * One chat completion whose answer must match {@code jsonSchema} (OpenAI {@code response_format} with a JSON
     * schema, which Ollama and vLLM enforce while decoding).
     */
    public Completion complete(String systemPrompt, String userPrompt, String schemaName,
                               Map<String, Object> jsonSchema, int maxTokens) {
        requireEnabled();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", properties.getModel());
        body.put("messages", List.of(
                Map.of("role", "system", "content", systemPrompt),
                Map.of("role", "user", "content", userPrompt)));
        body.put("temperature", TEMPERATURE);
        body.put("max_tokens", maxTokens);
        body.put("stream", false);
        if (properties.getReasoningEffort() != null && !properties.getReasoningEffort().isBlank()) {
            body.put("reasoning_effort", properties.getReasoningEffort());
        }
        body.put("response_format", Map.of(
                "type", "json_schema",
                "json_schema", Map.of("name", schemaName, "strict", true, "schema", jsonSchema)));

        long started = System.nanoTime();
        Map<String, Object> response = call(() -> restClient.post().uri("/chat/completions").body(body).retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() { }));
        int durationMs = (int) ((System.nanoTime() - started) / 1_000_000);

        String content = firstChoiceContent(response);
        Map<?, ?> usage = response.get("usage") instanceof Map<?, ?> u ? u : Map.of();
        String model = response.get("model") instanceof String m && !m.isBlank() ? m : properties.getModel();
        return new Completion(content, model, intOrNull(usage.get("prompt_tokens")),
                intOrNull(usage.get("completion_tokens")), durationMs,
                "length".equals(finishReason(response)));
    }

    /** Model ids the server offers ({@code GET /models}). */
    public List<String> listModels() {
        requireEnabled();
        Map<String, Object> response = call(() -> restClient.get().uri("/models").retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() { }));
        if (!(response.get("data") instanceof List<?> data)) {
            throw new LlmException("LLM model list has no data", true);
        }
        return data.stream()
                .filter(Map.class::isInstance)
                .map(entry -> ((Map<?, ?>) entry).get("id"))
                .filter(String.class::isInstance)
                .map(String.class::cast)
                .toList();
    }

    /** Connection test for the admin portal: reachable and serving the configured model. */
    public Status status() {
        if (!isEnabled()) {
            return Status.NOT_CONFIGURED;
        }
        try {
            List<String> models = listModels();
            return models.stream().anyMatch(this::isConfiguredModel) ? Status.CONNECTED : Status.MODEL_MISSING;
        } catch (LlmException e) {
            log.debug("[Summary] LLM connection test failed: {}", e.getMessage());
            return Status.UNREACHABLE;
        }
    }

    // Ollama lists "name:tag"; a model configured without a tag means ":latest"
    private boolean isConfiguredModel(String id) {
        String model = properties.getModel();
        return id.equals(model) || (!model.contains(":") && id.equals(model + ":latest"));
    }

    private void requireEnabled() {
        if (!isEnabled()) {
            throw new LlmException("LLM not configured", false);
        }
    }

    private static <T> T call(java.util.function.Supplier<T> request) {
        try {
            T response = request.get();
            if (response == null) {
                throw new LlmException("Empty response from the LLM", true);
            }
            return response;
        } catch (HttpClientErrorException e) {
            boolean retryable = e.getStatusCode().value() == 429 || e.getStatusCode().value() == 408;
            throw new LlmException("LLM rejected the request: " + e.getStatusCode(), retryable, e);
        } catch (HttpServerErrorException e) {
            throw new LlmException("LLM server error: " + e.getStatusCode(), true, e);
        } catch (ResourceAccessException e) {
            throw new LlmException("LLM unreachable or timed out: " + e.getMessage(), true, e);
        } catch (RestClientException e) {
            throw new LlmException("Unreadable LLM response: " + e.getMessage(), true, e);
        }
    }

    private static String firstChoiceContent(Map<String, Object> response) {
        if (response.get("choices") instanceof List<?> choices && !choices.isEmpty()
                && choices.getFirst() instanceof Map<?, ?> choice
                && choice.get("message") instanceof Map<?, ?> message
                && message.get("content") instanceof String content && !content.isBlank()) {
            return content;
        }
        throw new LlmException("LLM response has no message content", true);
    }

    private static String finishReason(Map<String, Object> response) {
        if (response.get("choices") instanceof List<?> choices && !choices.isEmpty()
                && choices.getFirst() instanceof Map<?, ?> choice
                && choice.get("finish_reason") instanceof String reason) {
            return reason;
        }
        return null;
    }

    private static Integer intOrNull(Object value) {
        return value instanceof Number n ? n.intValue() : null;
    }

    /** The model's answer plus what is recorded for capacity planning. */
    public record Completion(String content, String model, Integer inputTokens, Integer outputTokens,
                             int durationMs, boolean truncated) {
    }

    public enum Status {
        NOT_CONFIGURED, CONNECTED, UNREACHABLE, MODEL_MISSING
    }
}
