package com.codelabr.chatserver.service;

import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SettingsServiceRoleTest {

    @Test
    void reportsTheHighestKonnekRole() {
        assertThat(SettingsService.highestRole(List.of(new SimpleGrantedAuthority("ROLE_USER"),
                new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ROLE_MODERATOR"))))
                .isEqualTo("ADMIN");
        assertThat(SettingsService.highestRole(List.of(new SimpleGrantedAuthority("ROLE_USER"),
                new SimpleGrantedAuthority("ROLE_MODERATOR")))).isEqualTo("MODERATOR");
        assertThat(SettingsService.highestRole(List.of(new SimpleGrantedAuthority("ROLE_USER")))).isEqualTo("USER");
        assertThat(SettingsService.highestRole(List.of(new SimpleGrantedAuthority("SCOPE_openid")))).isNull();
    }
}
