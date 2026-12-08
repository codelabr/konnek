package com.codelabr.chatserver.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Roles of this node ({@code app.cluster.roles}, env KONNEK_ROLES): {@code api} serves REST and WebSocket,
 * {@code worker} runs scheduled jobs, search indexing and queued media extraction. One image, several roles.
 */
@Component
public class ClusterRoles {

    /** SpEL for @ConditionalOnExpression on beans that must only exist on worker nodes. */
    public static final String WORKER_EXPRESSION = "'${app.cluster.roles:api,worker}'.contains('worker')";

    private final Set<String> roles;

    public ClusterRoles(@Value("${app.cluster.roles:api,worker}") String roles) {
        this.roles = Arrays.stream(roles.split(","))
                .map(String::trim)
                .map(String::toLowerCase)
                .filter(r -> !r.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    public boolean isWorker() {
        return roles.contains("worker");
    }

    @Override
    public String toString() {
        return String.join(",", roles);
    }
}
