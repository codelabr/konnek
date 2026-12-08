package com.codelabr.chatserver.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Slf4j
@Component
public class KeycloakJwtAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    @Value("${spring.security.oauth2.resourceserver.jwt.client-id:chat-client}")
    private String clientId;

    private final JwtGrantedAuthoritiesConverter defaultGrantedAuthoritiesConverter = new JwtGrantedAuthoritiesConverter();

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        log.debug("JWT Subject: {}", jwt.getSubject());
        log.debug("Client ID configured: {}", clientId);

        Collection<GrantedAuthority> authorities = Stream.concat(
                defaultGrantedAuthoritiesConverter.convert(jwt).stream(),
                extractResourceRoles(jwt).stream()
        ).collect(Collectors.toSet());

        log.debug("Final authorities: {}", authorities);
        return new JwtAuthenticationToken(jwt, authorities);
    }

    private Collection<GrantedAuthority> extractResourceRoles(Jwt jwt) {
        Set<GrantedAuthority> authorities = new HashSet<>();

        // Try extracting from resource_access first (client-specific roles)
        Map<String, Object> resourceAccess = jwt.getClaim("resource_access");
        log.debug("resource_access claim: {}", resourceAccess);

        if (resourceAccess != null) {
            log.debug("Available clients in resource_access: {}", resourceAccess.keySet());
            Map<String, Object> clientResource = (Map<String, Object>) resourceAccess.get(clientId);
            log.debug("Client resource for '{}': {}", clientId, clientResource);

            if (clientResource != null) {
                List<String> clientRoles = (List<String>) clientResource.get("roles");
                log.debug("Client roles found: {}", clientRoles);

                if (clientRoles != null) {
                    clientRoles.stream()
                            .map(this::mapKeycloakRoleToSpringRole)
                            .filter(Objects::nonNull)
                            .map(SimpleGrantedAuthority::new)
                            .forEach(authorities::add);
                }
            }
        }

        // Also extract from realm_access (realm-level roles)
        Map<String, Object> realmAccess = jwt.getClaim("realm_access");
        log.debug("realm_access claim: {}", realmAccess);

        if (realmAccess != null) {
            List<String> realmRoles = (List<String>) realmAccess.get("roles");
            log.debug("Realm roles found: {}", realmRoles);

            if (realmRoles != null) {
                realmRoles.stream()
                        .map(this::mapKeycloakRoleToSpringRole)
                        .filter(Objects::nonNull)
                        .map(SimpleGrantedAuthority::new)
                        .forEach(authorities::add);
            }
        }

        log.debug("Mapped authorities: {}", authorities);
        return authorities;
    }

    private String mapKeycloakRoleToSpringRole(String keycloakRole) {
        return switch (keycloakRole) {
            case "KONNEK_ADMIN" -> "ROLE_ADMIN";
            case "KONNEK_MODERATOR" -> "ROLE_MODERATOR";
            case "KONNEK_USER" -> "ROLE_USER";
            default -> null; // Ignore unmapped roles
        };
    }
}
