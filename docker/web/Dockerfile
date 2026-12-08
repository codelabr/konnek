# Konnek web: end-user chat client (/webchat/) + admin portal (/) behind one nginx origin.
# nginx also proxies /api and /ws to the backend, so the KONNEK_SESSION cookie stays same-origin.
# Build (from repo root):  docker build -f docker/web/Dockerfile -t konnek-web:local .

# ---- Chat client -------------------------------------------------------------
FROM node:24-slim AS chatclient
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
FROM node:24-slim AS admin
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --legacy-peer-deps --no-audit --no-fund
COPY frontend/ ./
# Empty = same origin (this nginx proxies /api), the default; set only if the API lives on another origin
ARG ADMIN_API_BASE_URL=
ENV VITE_API_BASE_URL=${ADMIN_API_BASE_URL}
# Keycloak links ("My account", "Manage in Keycloak"); env vars override .env.production in Vite
ARG ADMIN_KEYCLOAK_URL=http://keycloak.localhost:8180
ARG ADMIN_KEYCLOAK_REALM=konnek
ENV VITE_KEYCLOAK_URL=${ADMIN_KEYCLOAK_URL} \
    VITE_KEYCLOAK_REALM=${ADMIN_KEYCLOAK_REALM}
RUN npm run build

# ---- nginx -------------------------------------------------------------------
FROM nginx:1.27-alpine
COPY docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=admin /app/dist /usr/share/nginx/html/admin
COPY --from=chatclient /app/dist /usr/share/nginx/html/webchat
EXPOSE 80
