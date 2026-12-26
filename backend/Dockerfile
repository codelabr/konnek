# Konnek backend (Spring Boot 4.0 / Java 25)
# Build:  docker build -t konnek-backend:local backend
# The root docker-compose.yml builds and runs this image with all required env vars.

# ---- Build stage -------------------------------------------------------------
# Runs on the build machine's own platform: the jar is platform-independent (ffmpeg-platform bundles the native
# FFmpeg of every OS/CPU), so a multi-arch build emulates only the runtime stage
FROM --platform=$BUILDPLATFORM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /src

# Resolve dependencies first so source changes don't re-download them
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline

COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q -DskipTests package \
    && cp target/chat-backend-*.jar /src/app.jar

# ---- Runtime stage -----------------------------------------------------------
# Debian/Ubuntu-based JRE (not Alpine): javacv's bundled FFmpeg needs glibc
FROM eclipse-temurin:25-jre

# upgrade: Ubuntu security fixes released after the base image was built (the image scan in CI fails on them).
# curl is only for the compose/Kubernetes healthcheck (/actuator/health/readiness); the 25-jre image ships without it.
# libva-drm2: the linux-arm64 FFmpeg of ffmpeg-platform links against it (the linux-x86_64 build does not).
# Acquire::Retries: retry downloads that fail while an Ubuntu mirror is syncing
# pebble: Ubuntu's service manager, a Go binary outside any package, so apt cannot patch it; nothing here uses it
# SECURITY_UPDATES: CI passes the current date, otherwise a cached layer would keep yesterday's packages forever
ARG TARGETARCH
ARG SECURITY_UPDATES=
RUN echo 'Acquire::Retries "5";' > /etc/apt/apt.conf.d/80-retries \
    && apt-get update && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends curl \
    && if [ "$TARGETARCH" = "arm64" ]; then apt-get install -y --no-install-recommends libva-drm2; fi \
    && rm -f /usr/bin/pebble \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --system konnek && useradd --system --gid konnek --home /app konnek \
    && mkdir -p /app/logs /app/tmp && chown -R konnek:konnek /app

WORKDIR /app
COPY --from=build --chown=konnek:konnek /src/app.jar /app/app.jar

USER konnek
ENV TZ=UTC \
    STORAGE_TEMP_DIR=/app/tmp \
    JAVA_OPTS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"

EXPOSE 8086
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
