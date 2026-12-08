package com.codelabr.chatserver.controller;

import com.codelabr.chatserver.service.AuditService;
import com.codelabr.chatserver.service.MediaService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.convert.ApplicationConversionService;
import org.springframework.core.convert.ConversionService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Admin media routes: ADMIN only (method security), no room membership check, and an audit entry for each
 * opened file (not for grid thumbnails).
 */
@SpringJUnitConfig(AdminMediaControllerTest.Config.class)
class AdminMediaControllerTest {

    @Configuration
    @EnableMethodSecurity
    static class Config {
        // Spring still processes @Value fields on the MediaService mock (e.g. DataSize multipartMaxFileSize);
        // Boot's converters are needed to bind them outside a Boot context
        @Bean
        static ConversionService conversionService() {
            return ApplicationConversionService.getSharedInstance();
        }

        @Bean
        MediaService mediaService() {
            return mock(MediaService.class);
        }

        @Bean
        AuditService auditService() {
            return mock(AuditService.class);
        }

        @Bean
        AdminMediaController adminMediaController(MediaService mediaService, AuditService auditService) {
            return new AdminMediaController(mediaService, auditService);
        }
    }

    @Autowired
    private AdminMediaController controller;
    @Autowired
    private MediaService mediaService;
    @Autowired
    private AuditService auditService;

    private final Jwt jwt = Jwt.withTokenValue("token").header("alg", "none").subject("kc-admin").build();

    @BeforeEach
    void resetMocks() {
        reset(mediaService, auditService);
        when(mediaService.shouldAuditMediaView(anyString(), anyLong(), anyString())).thenReturn(true);
        when(mediaService.presignedDownloadForAdmin(anyLong(), anyBoolean())).thenReturn(Optional.empty());
        when(mediaService.presignedThumbnailForAdmin(anyLong())).thenReturn(Optional.empty());
    }

    @Test
    @WithMockUser(roles = "MODERATOR")
    void moderatorCannotDownloadOrSeeThumbnails() {
        assertThatThrownBy(() -> controller.download(jwt, 7L, "preview")).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> controller.thumbnail(7L)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(auditService);
        verify(mediaService, never()).getMediaForAdmin(anyLong());
    }

    @Test
    @WithMockUser(roles = "USER")
    void regularUserCannotUseAdminRoutes() {
        assertThatThrownBy(() -> controller.download(jwt, 7L, "download")).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminPreviewStreamsInlineAndIsAudited() {
        when(mediaService.getMediaForAdmin(7L)).thenReturn(
                new MediaService.MediaData("photo.jpg", "image/jpeg", new ByteArrayInputStream(new byte[]{1})));

        var response = controller.download(jwt, 7L, "preview");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION)).startsWith("inline");
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        verify(auditService).record(AuditService.MEDIA_VIEWED, "MEDIA", 7L, Map.of("purpose", "preview"));
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminDownloadRedirectsWhenPresignedAndIsAudited() {
        when(mediaService.presignedDownloadForAdmin(7L, false))
                .thenReturn(Optional.of(URI.create("https://storage.example/obj?sig=1")));

        var response = controller.download(jwt, 7L, "download");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FOUND);
        assertThat(response.getHeaders().getLocation()).hasToString("https://storage.example/obj?sig=1");
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        verify(auditService).record(AuditService.MEDIA_VIEWED, "MEDIA", 7L, Map.of("purpose", "download"));
        verify(mediaService, never()).getMediaForAdmin(anyLong());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void repeatedFetchWithinTheWindowIsNotAuditedAgain() {
        when(mediaService.shouldAuditMediaView("kc-admin", 7L, "preview")).thenReturn(false);
        when(mediaService.getMediaForAdmin(7L)).thenReturn(
                new MediaService.MediaData("clip.mp4", "video/mp4", new ByteArrayInputStream(new byte[]{1})));

        controller.download(jwt, 7L, "preview");

        verify(auditService, never()).record(anyString(), anyString(), any(), any());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminThumbnailIsServedWithoutAudit() {
        when(mediaService.getThumbnailForAdmin(7L))
                .thenReturn(new MediaService.MediaData("t.jpg", "image/jpeg", new ByteArrayInputStream(new byte[]{1})));

        var response = controller.thumbnail(7L);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        verifyNoInteractions(auditService);
        verify(mediaService, never()).shouldAuditMediaView(anyString(), eq(7L), anyString());
    }
}
