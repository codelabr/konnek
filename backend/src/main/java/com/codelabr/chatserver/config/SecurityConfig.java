package com.codelabr.chatserver.config;

import com.codelabr.chatserver.security.OriginCheckFilter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Value("${spring.security.oauth2.resourceserver.jwt.jwk-set-uri}")
    private String jwkSetUri;

    @Value("${spring.security.oauth2.resourceserver.jwt.issuer-uri}")
    private String issuerUri;

    @Value("${spring.security.oauth2.client.registration.keycloak.client-id}")
    private String clientId;

    private final KeycloakJwtAuthenticationConverter keycloakJwtAuthenticationConverter;
    private final UserCreationFilter userCreationFilter;
    private final CorsProperties corsProperties;
    private final CookieTokenFilter cookieTokenFilter;
    private final OriginCheckFilter originCheckFilter;

    public SecurityConfig(KeycloakJwtAuthenticationConverter keycloakJwtAuthenticationConverter,
                          UserCreationFilter userCreationFilter,
                          CorsProperties corsProperties,
                          CookieTokenFilter cookieTokenFilter,
                          OriginCheckFilter originCheckFilter) {
        this.keycloakJwtAuthenticationConverter = keycloakJwtAuthenticationConverter;
        this.userCreationFilter = userCreationFilter;
        this.corsProperties = corsProperties;
        this.cookieTokenFilter = cookieTokenFilter;
        this.originCheckFilter = originCheckFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .headers(headers -> headers
                        .contentTypeOptions(contentType -> {}) // X-Content-Type-Options: nosniff
                        .frameOptions(frame -> frame.deny()) // X-Frame-Options: DENY
                        .httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .maxAgeInSeconds(31536000)) // Strict-Transport-Security
                        .referrerPolicy(referrer -> referrer
                                .policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .permissionsPolicyHeader(permissions -> permissions
                                .policy("camera=(), microphone=(), geolocation=()"))
                )
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // Auth endpoints - public access for BFF pattern
                        .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers("/api/livekit/webhook").permitAll()
                        // Liveness/readiness probes (only `health` is exposed; nginx does not proxy /actuator)
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        .requestMatchers("/ws/**").permitAll()
                        .requestMatchers("/api/media/room-avatars/**").permitAll()
                        .requestMatchers("/api/media/user-avatars/**").permitAll()
                        .requestMatchers("/api/media/user-covers/**").permitAll()
                        // Media upload/download/thumbnail - any authenticated user (access control in service layer)
                        .requestMatchers("/api/media/upload").authenticated()
                        .requestMatchers("/api/media/upload-url", "/api/media/upload/complete").authenticated()
                        .requestMatchers("/api/media/avatar").authenticated()
                        .requestMatchers("/api/media/cover").authenticated()
                        .requestMatchers("/api/media/*/download").authenticated()
                        .requestMatchers("/api/media/*/thumbnail").authenticated()
                        // Room media endpoints - any authenticated user (access control in service layer)
                        .requestMatchers("/api/media/room/**").authenticated()
                        // User profile endpoints - just need authentication (no specific roles)
                        .requestMatchers("/api/users/me").authenticated()
                        .requestMatchers("/api/users/heartbeat").authenticated()
                        .requestMatchers("/api/users/logout").authenticated()
                        .requestMatchers("/api/users/search").authenticated()
                        // Settings - ADMIN only
                        .requestMatchers("/api/admin/settings/**").hasRole("ADMIN")
                        // Dashboard, Analytics, Media Library - ADMIN, MODERATOR
                        .requestMatchers("/api/admin/dashboard/**").hasAnyRole("ADMIN", "MODERATOR")
                        .requestMatchers("/api/analytics/**").hasAnyRole("ADMIN", "MODERATOR")
                        .requestMatchers("/api/media/**").hasAnyRole("ADMIN", "MODERATOR", "USER")
                        // Chat, Rooms, Messages - any authenticated user
                        .requestMatchers("/api/rooms/**").authenticated()
                        .requestMatchers("/api/messages/**").authenticated()
                        .requestMatchers("/api/users/**").authenticated()
                        // Other authenticated endpoints
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll()
                )
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(keycloakJwtAuthenticationConverter))
                )
                // Add cookie filter to extract token from HttpOnly cookie (before bearer token processing)
                // CSRF: reject state-changing requests from foreign origins before any cookie auth happens
                .addFilterBefore(originCheckFilter, BearerTokenAuthenticationFilter.class)
                .addFilterBefore(cookieTokenFilter, BearerTokenAuthenticationFilter.class)
                // Add filter to ensure user exists after authentication
                .addFilterAfter(userCreationFilter, BearerTokenAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        // Use origins from application.yml (cors.allowed-origins)
        configuration.setAllowedOrigins(corsProperties.getAllowedOrigins());
        // Also allow localhost patterns for development
        configuration.addAllowedOriginPattern("http://localhost:*");
        configuration.setAllowedMethods(corsProperties.getAllowedMethods());
        configuration.setAllowedHeaders(corsProperties.getAllowedHeaders());
        configuration.setAllowCredentials(corsProperties.isAllowCredentials());
        configuration.setMaxAge(corsProperties.getMaxAge());

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /**
     * Besides signature and expiry, a token must come from our realm (iss) and must have been issued to
     * Konnek's own client (azp). Without this, a token any other application in the same realm obtained
     * for its users would be accepted by this API and the WebSocket.
     */
    @Bean
    public JwtDecoder jwtDecoder(RestTemplate restTemplate) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwkSetUri)
                .restOperations(restTemplate)
                .build();

        OAuth2TokenValidator<Jwt> authorizedParty = new JwtClaimValidator<String>(
                "azp", azp -> clientId.equals(azp));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuerUri),
                authorizedParty));
        return decoder;
    }

    /**
     * Prevent UserCreationFilter from being auto-registered as a servlet filter.
     * It's only used within the Spring Security filter chain.
     */
    @Bean
    public FilterRegistrationBean<OriginCheckFilter> disableOriginCheckFilterAutoRegistration() {
        FilterRegistrationBean<OriginCheckFilter> registration = new FilterRegistrationBean<>(originCheckFilter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    public FilterRegistrationBean<UserCreationFilter> disableUserCreationFilterAutoRegistration() {
        FilterRegistrationBean<UserCreationFilter> registration = new FilterRegistrationBean<>(userCreationFilter);
        registration.setEnabled(false);
        return registration;
    }

    /**
     * Prevent CookieTokenFilter from being auto-registered as a servlet filter.
     * It's only used within the Spring Security filter chain.
     */
    @Bean
    public FilterRegistrationBean<CookieTokenFilter> disableCookieTokenFilterAutoRegistration() {
        FilterRegistrationBean<CookieTokenFilter> registration = new FilterRegistrationBean<>(cookieTokenFilter);
        registration.setEnabled(false);
        return registration;
    }
}
