package com.codelabr.chatserver.summary;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.net.SocketTimeoutException;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class LlmClientTest {

    private static final Map<String, Object> SCHEMA = Map.of("type", "object");

    private MockRestServiceServer server;

    private LlmClient client(String baseUrl, String apiKey, String model) {
        return client(baseUrl, apiKey, model, "none");
    }

    private LlmClient client(String baseUrl, String apiKey, String model, String reasoningEffort) {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        return new LlmClient(
                new SummaryProperties(baseUrl, model, apiKey, 1000, 1000, 1, 16384, reasoningEffort), builder);
    }

    @Test
    void sendsAJsonSchemaChatCompletionAndReadsTheAnswerAndUsage() {
        LlmClient client = client("http://ollama:11434/v1/", "secret", "qwen2.5:7b-instruct");
        server.expect(requestTo("http://ollama:11434/v1/chat/completions"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer secret"))
                .andExpect(jsonPath("$.model").value("qwen2.5:7b-instruct"))
                .andExpect(jsonPath("$.messages[0].role").value("system"))
                .andExpect(jsonPath("$.messages[1].content").value("transcript"))
                .andExpect(jsonPath("$.response_format.type").value("json_schema"))
                .andExpect(jsonPath("$.response_format.json_schema.name").value("room_summary"))
                .andExpect(jsonPath("$.max_tokens").value(800))
                .andExpect(jsonPath("$.reasoning_effort").value("none"))
                .andRespond(withSuccess("""
                        {"model":"qwen2.5:7b-instruct","choices":[{"message":{"role":"assistant",
                        "content":"{\\"overview\\":\\"ok\\"}"},"finish_reason":"stop"}],
                        "usage":{"prompt_tokens":1200,"completion_tokens":80}}
                        """, MediaType.APPLICATION_JSON));

        LlmClient.Completion completion = client.complete("system", "transcript", "room_summary", SCHEMA, 800);

        assertThat(completion.content()).isEqualTo("{\"overview\":\"ok\"}");
        assertThat(completion.inputTokens()).isEqualTo(1200);
        assertThat(completion.outputTokens()).isEqualTo(80);
        assertThat(completion.truncated()).isFalse();
        server.verify();
    }

    @Test
    void aBlankReasoningEffortIsLeftOutOfTheRequest() {
        LlmClient client = client("http://ollama:11434/v1", "", "m", "");
        server.expect(requestTo("http://ollama:11434/v1/chat/completions"))
                .andExpect(jsonPath("$.reasoning_effort").doesNotExist())
                .andRespond(withSuccess("""
                        {"choices":[{"message":{"content":"{}"},"finish_reason":"stop"}]}
                        """, MediaType.APPLICATION_JSON));

        client.complete("system", "transcript", "room_summary", SCHEMA, 800);

        server.verify();
    }

    @Test
    void flagsAnswersCutOffByTheTokenLimit() {
        LlmClient client = client("http://llm/v1", "", "m");
        server.expect(requestTo("http://llm/v1/chat/completions")).andRespond(withSuccess("""
                {"choices":[{"message":{"content":"{\\"overview\\":"},"finish_reason":"length"}]}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.complete("s", "u", "n", SCHEMA, 10).truncated()).isTrue();
    }

    @Test
    void timeoutsAndServerErrorsAreRetryable() {
        LlmClient client = client("http://llm/v1", "", "m");
        server.expect(requestTo("http://llm/v1/chat/completions"))
                .andRespond(withException(new SocketTimeoutException("read timed out")));
        assertThatThrownBy(() -> client.complete("s", "u", "n", SCHEMA, 10))
                .isInstanceOfSatisfying(LlmException.class, e -> assertThat(e.isRetryable()).isTrue());

        LlmClient other = client("http://llm/v1", "", "m");
        server.expect(requestTo("http://llm/v1/chat/completions")).andRespond(withServerError());
        assertThatThrownBy(() -> other.complete("s", "u", "n", SCHEMA, 10))
                .isInstanceOfSatisfying(LlmException.class, e -> assertThat(e.isRetryable()).isTrue());
    }

    @Test
    void aRejectedRequestIsNotRetryable() {
        LlmClient client = client("http://llm/v1", "", "m");
        server.expect(requestTo("http://llm/v1/chat/completions")).andRespond(withStatus(HttpStatus.BAD_REQUEST));

        assertThatThrownBy(() -> client.complete("s", "u", "n", SCHEMA, 10))
                .isInstanceOfSatisfying(LlmException.class, e -> assertThat(e.isRetryable()).isFalse());
    }

    @Test
    void aResponseWithoutContentIsAnError() {
        LlmClient client = client("http://llm/v1", "", "m");
        server.expect(requestTo("http://llm/v1/chat/completions"))
                .andRespond(withSuccess("{\"choices\":[]}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.complete("s", "u", "n", SCHEMA, 10)).isInstanceOf(LlmException.class);
    }

    @Test
    void withoutABaseUrlTheClientIsDisabled() {
        LlmClient client = client("", "", "m");

        assertThat(client.isEnabled()).isFalse();
        assertThat(client.status()).isEqualTo(LlmClient.Status.NOT_CONFIGURED);
        assertThatThrownBy(() -> client.complete("s", "u", "n", SCHEMA, 10))
                .isInstanceOfSatisfying(LlmException.class, e -> assertThat(e.isRetryable()).isFalse());
    }

    @Test
    void statusChecksThatTheConfiguredModelIsServed() {
        LlmClient client = client("http://llm/v1", "", "qwen2.5:7b-instruct");
        server.expect(requestTo("http://llm/v1/models")).andRespond(withSuccess("""
                {"data":[{"id":"llama3.1:8b"},{"id":"qwen2.5:7b-instruct"}]}
                """, MediaType.APPLICATION_JSON));
        assertThat(client.status()).isEqualTo(LlmClient.Status.CONNECTED);

        LlmClient missing = client("http://llm/v1", "", "gemma2");
        server.expect(requestTo("http://llm/v1/models")).andRespond(withSuccess("""
                {"data":[{"id":"llama3.1:8b"}]}
                """, MediaType.APPLICATION_JSON));
        assertThat(missing.status()).isEqualTo(LlmClient.Status.MODEL_MISSING);

        LlmClient latest = client("http://llm/v1", "", "gemma2");
        server.expect(requestTo("http://llm/v1/models")).andRespond(withSuccess("""
                {"data":[{"id":"gemma2:latest"}]}
                """, MediaType.APPLICATION_JSON));
        assertThat(latest.status()).isEqualTo(LlmClient.Status.CONNECTED);

        LlmClient down = client("http://llm/v1", "", "m");
        server.expect(requestTo("http://llm/v1/models")).andRespond(withServerError());
        assertThat(down.status()).isEqualTo(LlmClient.Status.UNREACHABLE);
    }
}
