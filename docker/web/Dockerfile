# Konnek web: end-user chat client (/webchat/) + admin portal (/) behind one nginx origin.
# nginx also proxies /api and /ws to the backend, so the KONNEK_SESSION cookie stays same-origin.
# The same image runs on any domain: deployment-specific URLs are env vars read at container start (see the
# ENV block at the end).
# Build (from repo root):  docker build -f docker/web/Dockerfile -t konnek-web:local .

# ---- Chat client -------------------------------------------------------------
# Both SPA builds run on the build machine's own platform (their output is static files), so a multi-arch build
# emulates only the nginx stage
FROM --platform=$BUILDPLATFORM node:24-slim AS chatclient
WORKDIR /app
COPY chatclient/package.json chatclient/package-lock.json ./
# @emoji-mart/react still declares a React <=18 peer dependency
RUN --mount=type=cache,target=/root/.npm npm ci --legacy-peer-deps --no-audit --no-fund
COPY chatclient/ ./
# Empty = same-origin relative /api calls (env vars override .env.production in Vite)
ARG CHAT_API_BASE_URL=""
ENV VITE_API_BASE_URL=${CHAT_API_BASE_URL}
RUN npm run build

# ---- Admin portal ------------------------------------------------------------
FROM --platform=$BUILDPLATFORM node:24-slim AS admin
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --legacy-peer-deps --no-audit --no-fund
COPY frontend/ ./
# Empty = same origin (this nginx proxies /api), the default; set only if the API lives on another origin
ARG ADMIN_API_BASE_URL=
ENV VITE_API_BASE_URL=${ADMIN_API_BASE_URL}
# The Keycloak URL and realm are not built in: nginx serves them as /config.js at runtime
RUN npm run build

# ---- nginx -------------------------------------------------------------------
# Unprivileged variant: runs as uid 101 and listens on 8080 (ports below 1024 need root). Mainline: nginx
# recommends it for general use, and it gets security fixes first
FROM nginxinc/nginx-unprivileged:1.31-alpine
# Pick up Alpine security fixes released after the base image was built. CI passes the current date as
# SECURITY_UPDATES, otherwise a cached layer would keep yesterday's packages forever
ARG SECURITY_UPDATES=
USER root
RUN apk upgrade --no-cache
# Rendered into /etc/nginx/conf.d/default.conf at container start, with the env vars below filled in
COPY docker/web/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=admin /app/dist /usr/share/nginx/html/admin
COPY --from=chatclient /app/dist /usr/share/nginx/html/webchat
# Back to the base image's nginx user (uid 101)
USER 101
# Runtime settings; the defaults match the local Docker stack (docker-compose.yml)
#   KEYCLOAK_URL    browser-facing Keycloak: the admin portal's "My account" / "Manage in Keycloak" links
#   KEYCLOAK_REALM  realm of those links
#   LIVEKIT_URL     LiveKit's http(s) origin, allowed in the CSP connect-src (ws: and wss: are always allowed)
ENV KEYCLOAK_URL=http://keycloak.localhost:8180 \
    KEYCLOAK_REALM=konnek \
    LIVEKIT_URL=http://livekit.localhost:7880
EXPOSE 8080
