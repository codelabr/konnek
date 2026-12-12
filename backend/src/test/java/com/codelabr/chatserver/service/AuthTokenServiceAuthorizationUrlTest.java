package com.codelabr.chatserver.service;

import com.codelabr.chatserver.config.AuthProperties;
import com.codelabr.chatserver.security.DataEncryptor;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.web.client.RestTemplate;

import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AuthTokenServiceAuthorizationUrlTest {

    private final ClientRegistrationRepository registrations = mock(ClientRegistrationRepository.class);
    private final AuthTokenService service = new AuthTokenService(new AuthProperties(), registrations,
            mock(RestTemplate.class), new DataEncryptor(Base64.getEncoder().encodeToString(new byte[32])));

    {
        when(registrations.findByRegistrationId("keycloak")).thenReturn(ClientRegistration.withRegistrationId("keycloak")
                .clientId("konnek")
                .clientSecret("secret")
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri("http://localhost/api/auth/callback")
                .scope("openid", "profile")
                .authorizationUri("http://kc/realms/konnek/protocol/openid-connect/auth")
                .tokenUri("http://kc/realms/konnek/protocol/openid-connect/token")
                .build());
    }

    @Test
    void plainLoginHasNoActionOrLocale() {
        String url = service.getAuthorizationUrl("http://app/api/auth/callback", "s1");

        assertThat(url).startsWith("http://kc/realms/konnek/protocol/openid-connect/auth?response_type=code")
                .contains("&client_id=konnek", "&state=s1", "&redirect_uri=http%3A%2F%2Fapp%2Fapi%2Fauth%2Fcallback")
                .doesNotContain("kc_action", "ui_locales");
    }

    @Test
    void changePasswordAsksKeycloakForTheUpdatePasswordActionInTheUsersLanguage() {
        String url = service.getAuthorizationUrl("http://app/api/auth/callback", "s1",
                AuthTokenService.UPDATE_PASSWORD_ACTION, "es");

        assertThat(url).contains("&kc_action=UPDATE_PASSWORD", "&ui_locales=es", "&state=s1");
    }

    @Test
    void unsupportedLanguageIsLeftOut() {
        String url = service.getAuthorizationUrl("http://app/api/auth/callback", "s1",
                AuthTokenService.UPDATE_PASSWORD_ACTION, "fr\"&x=1");

        assertThat(url).contains("&kc_action=UPDATE_PASSWORD").doesNotContain("ui_locales", "x=1");
    }
}
