package com.codelabr.chatserver.service;

import com.codelabr.chatserver.config.AuthProperties;
import com.codelabr.chatserver.security.DataEncryptor;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.web.client.RestTemplate;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

/** The session cookie carries the refresh token, so only the encrypted format is accepted. */
class AuthTokenServiceCookieTest {

    private final AuthProperties authProperties = new AuthProperties();
    private final AuthTokenService service = new AuthTokenService(authProperties,
            mock(ClientRegistrationRepository.class), mock(RestTemplate.class),
            new DataEncryptor(Base64.getEncoder().encodeToString(new byte[32])));

    private MockHttpServletRequest requestWithCookie(String value) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie(authProperties.getCookie().getName(), value));
        return request;
    }

    @Test
    void encryptedCookieRoundTrips() {
        MockHttpServletResponse response = new MockHttpServletResponse();
        service.setTokenCookie(response, new AuthTokenService.TokenData("access", "refresh", 123L, "Bearer"));
        String value = response.getCookie(authProperties.getCookie().getName()).getValue();

        assertThat(value).startsWith("v2.");
        assertThat(service.getTokenFromCookie(requestWithCookie(value)))
                .hasValueSatisfying(data -> assertThat(data.refreshToken()).isEqualTo("refresh"));
    }

    @Test
    void plainBase64CookieIsRejected() {
        String plain = Base64.getEncoder().encodeToString(
                "{\"accessToken\":\"a\",\"refreshToken\":\"r\",\"expiresAt\":1,\"tokenType\":\"Bearer\"}"
                        .getBytes(StandardCharsets.UTF_8));

        assertThat(service.getTokenFromCookie(requestWithCookie(plain))).isEmpty();
    }
}
