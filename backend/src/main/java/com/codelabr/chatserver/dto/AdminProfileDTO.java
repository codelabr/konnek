package com.codelabr.chatserver.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;

/**
 * The signed-in administrator. {@code role} is the highest Konnek role of the session (ADMIN, MODERATOR or USER);
 * {@code signedInAt} is when the user last authenticated at Keycloak (the token's auth_time), omitted if unknown.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AdminProfileDTO(
        String displayName,
        String email,
        String username,
        String avatarUrl,
        String role,
        Instant signedInAt,
        String keycloakId
) {
}
