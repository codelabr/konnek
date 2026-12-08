package com.codelabr.chatserver.search;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * Minimal Meilisearch REST client for the message index. Disabled (every call a no-op / empty) when
 * MEILI_URL is not configured, so the app keeps working on SQL search alone.
 */
@Slf4j
@Component
public class MeilisearchClient {

    private final RestClient restClient;
    private final String index;
    private final boolean enabled;

    public MeilisearchClient(
            @Value("${app.search.meilisearch.url:}") String url,
            @Value("${app.search.meilisearch.master-key:}") String masterKey,
            @Value("${app.search.meilisearch.index:messages}") String index,
            @Value("${app.search.meilisearch.timeout-ms:3000}") int timeoutMs) {
        this.index = index;
        this.enabled = url != null && !url.isBlank();
        // java.net.http client: supports PATCH (settings updates), unlike HttpURLConnection
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(timeoutMs)).build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofMillis(timeoutMs));
        RestClient.Builder builder = RestClient.builder()
                .requestFactory(requestFactory)
                .baseUrl(enabled ? url.replaceAll("/+$", "") : "http://localhost")
                .defaultHeader(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE);
        if (masterKey != null && !masterKey.isBlank()) {
            builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + masterKey);
        }
        this.restClient = builder.build();
        if (enabled) {
            log.info("[Search] Meilisearch enabled at {} (index '{}')", url, index);
        } else {
            log.info("[Search] Meilisearch not configured (MEILI_URL empty); message search uses SQL");
        }
    }

    public boolean isEnabled() {
        return enabled;
    }

    /** Creates the index if needed and applies the settings search relies on (idempotent). */
    public void ensureIndex() {
        try {
            restClient.post().uri("/indexes")
                    .body(Map.of("uid", index, "primaryKey", "id"))
                    .retrieve().toBodilessEntity();
        } catch (HttpClientErrorException e) {
            // 4xx when it already exists is fine; the settings below are applied either way
            log.debug("[Search] Create index: {}", e.getStatusCode());
        }
        restClient.patch().uri("/indexes/{index}/settings", index)
                .body(Map.of(
                        "searchableAttributes", List.of("text", "fileName", "senderName"),
                        "filterableAttributes", List.of("roomId", "senderId", "timestamp"),
                        "sortableAttributes", List.of("timestamp")))
                .retrieve().toBodilessEntity();
    }

    public long documentCount() {
        Map<?, ?> stats = restClient.get().uri("/indexes/{index}/stats", index).retrieve().body(Map.class);
        Object count = stats != null ? stats.get("numberOfDocuments") : null;
        return count instanceof Number n ? n.longValue() : 0L;
    }

    public void upsert(List<Map<String, Object>> documents) {
        if (documents.isEmpty()) {
            return;
        }
        restClient.post().uri("/indexes/{index}/documents", index).body(documents).retrieve().toBodilessEntity();
    }

    public void delete(Collection<Long> ids) {
        if (ids.isEmpty()) {
            return;
        }
        restClient.post().uri("/indexes/{index}/documents/delete-batch", index).body(ids).retrieve().toBodilessEntity();
    }

    public void deleteAll() {
        restClient.delete().uri("/indexes/{index}/documents", index).retrieve().toBodilessEntity();
    }

    public Map<String, Object> search(Map<String, Object> request) {
        return restClient.post().uri("/indexes/{index}/search", index).body(request).retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() { });
    }
}
