package com.codelabr.chatserver.security;

import com.codelabr.chatserver.config.AuthProperties;
import com.codelabr.chatserver.config.CorsProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class RedirectUrlPolicyTest {

    private final RedirectUrlPolicy policy = createPolicy();

    private static RedirectUrlPolicy createPolicy() {
        AuthProperties auth = new AuthProperties();
        auth.setFrontendUrl("http://localhost:8088/webchat/");
        CorsProperties cors = new CorsProperties();
        cors.setAllowedOrigins(List.of("http://localhost:5173"));
        return new RedirectUrlPolicy(auth, cors);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/webchat/",
            "/rooms?q=x",
            "http://localhost:8088/webchat/room/3",
            "http://localhost:5173/"
    })
    void allowsRelativePathsAndOurOwnOrigins(String url) {
        assertThat(policy.sanitize(url)).isEqualTo(url);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "https://evil.example.com/",
            "//evil.example.com/path",
            "http://localhost:8088@evil.example.com/",
            "http://user@localhost:8088/",
            "/\\evil.example.com",
            "javascript:alert(1)",
            "http://localhost:9999/",
            "https://localhost:8088/"
    })
    void rejectsOtherOriginsAndParserTricks(String url) {
        assertThat(policy.sanitize(url)).isNull();
    }

    @Test
    void rejectsBlankAndOverlongUrls() {
        assertThat(policy.sanitize(null)).isNull();
        assertThat(policy.sanitize(" ")).isNull();
        assertThat(policy.sanitize("/" + "a".repeat(3000))).isNull();
    }

    @Test
    void trustedOriginCheckAcceptsBareOriginsAndFullUrls() {
        assertThat(policy.isTrustedOrigin("http://localhost:8088")).isTrue();
        assertThat(policy.isTrustedOrigin("http://localhost:8088/some/page")).isTrue();
        assertThat(policy.isTrustedOrigin("http://localhost:8089")).isFalse();
        assertThat(policy.isTrustedOrigin(null)).isFalse();
    }
}
