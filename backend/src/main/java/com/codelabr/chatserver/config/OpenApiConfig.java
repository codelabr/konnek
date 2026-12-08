package com.codelabr.chatserver.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * OpenAPI metadata (spec served at /v3/api-docs only when OPENAPI_ENABLED=true).
 */
@Configuration
public class OpenApiConfig {

    private static final String SESSION_COOKIE = "sessionCookie";

    @Bean
    public OpenAPI konnekOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Konnek API")
                        .version("v1")
                        .description("REST API of the Konnek backend. Browsers authenticate with the HttpOnly "
                                + "KONNEK_SESSION cookie (BFF); state-changing requests must come from an allowed "
                                + "Origin. Real-time events use STOMP over SockJS at /ws."))
                .components(new Components().addSecuritySchemes(SESSION_COOKIE, new SecurityScheme()
                        .type(SecurityScheme.Type.APIKEY)
                        .in(SecurityScheme.In.COOKIE)
                        .name("KONNEK_SESSION")))
                .addSecurityItem(new SecurityRequirement().addList(SESSION_COOKIE));
    }
}
