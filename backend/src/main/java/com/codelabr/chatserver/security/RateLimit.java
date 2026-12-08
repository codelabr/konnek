package com.codelabr.chatserver.security;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface RateLimit {

    int maxRequests() default 30;

    int windowSeconds() default 60;

    String key() default "";

    /**
     * What to do when Redis (the limiter's store) is down: {@code true} rejects the request (use for login,
     * token refresh and uploads, where unlimited abuse is costly), {@code false} lets it through.
     */
    boolean failClosed() default false;
}
