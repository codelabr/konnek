# Running Konnek on Docker Desktop

The root `docker-compose.yml` brings up the whole Konnek system on one machine: the backend, the two web apps (chat and admin portal) behind one nginx, a dedicated Keycloak with the Konnek theme, and every infrastructure service. This stack is for development and demos on a personal machine; to run Konnek on a server with your own domain and HTTPS, use [docker/server/](server/README.md).

## Requirements

- Docker Desktop (Windows, macOS) or Docker Engine with Compose v2 (`docker compose`, with support for `extends` and `profiles`).
- About 6 GB of RAM for Docker and a few GB of disk (Maven/Node images during the build, MySQL data, attachments).
- Chrome, Edge or Firefox (they resolve `*.localhost` to `127.0.0.1` on their own).
- The following ports free on `127.0.0.1`: `8088` (configurable via `WEB_PORT`), `13306` (configurable via `MYSQL_PORT`), `8180`, `7880`, `7881` and the UDP range `40000-40100`.

No JDK or Node is needed on the machine: the backend builds in the `maven:3.9-eclipse-temurin-25` image and the two web apps build in the `node:24-slim` image.

## Configuring `.env`

```powershell
Copy-Item .env.example .env     # bash: cp .env.example .env
```

Then replace every `CHANGE_ME` value. `.env` is in `.gitignore`; never commit this file. Compose stops immediately with the message `set ... in .env` if a required variable is missing.

| Variable | Meaning |
|---|---|
| `WEB_PORT` | Web port on `127.0.0.1` (default `8088`): chat at `/webchat/`, admin portal at `/` |
| `MYSQL_PORT` | MySQL port exposed on `127.0.0.1` for database tools (default `13306`) |
| `MYSQL_ROOT_PASSWORD` | MySQL root password |
| `DB_USERNAME`, `DB_PASSWORD` | The backend's MySQL account (database `chatdb`) |
| `KEYCLOAK_ADMIN`, `KEYCLOAK_ADMIN_PASSWORD` | Keycloak administrator account (realm `master`), created on Keycloak's first start only |
| `KEYCLOAK_DB_USER`, `KEYCLOAK_DB_PASSWORD` | Keycloak's MySQL account (database `keycloak`, created by `docker/mysql/init/01-keycloak.sh`) |
| `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET` | Confidential client the backend (BFF) uses in realm `konnek` |
| `KONNEK_SEED_PASSWORD` | Shared password of the seed users in the realm |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | LiveKit key pair; the secret is at least 32 characters. The key name must match `webhook.api_key` in `docker/livekit/livekit.yaml` (`konnek-local`) |
| `DATA_ENCRYPTION_KEY` | AES-256 key that encrypts sensitive data in the database (for example SIP passwords): base64 of 32 random bytes, generated with `openssl rand -base64 32` |
| `MEILI_MASTER_KEY` | Meilisearch master key, at least 16 characters |
| `REDIS_PASSWORD` | Redis password |
| `RABBITMQ_USER`, `RABBITMQ_PASSWORD` | RabbitMQ account (STOMP relay and job queues) |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY` | The only key pair SeaweedFS accepts; the backend signs S3 requests with this same pair |
| `KONNEK_ROLES` | Optional, default `api,worker` (see the multiple nodes section) |

## Starting

```powershell
docker compose up -d --build
docker compose ps
```

The first run takes a few minutes (downloading Maven/npm dependencies, Keycloak creating its schema and importing the realm). Health checks decide the startup order: the backend starts once MySQL, Redis, SeaweedFS, RabbitMQ, Meilisearch and Keycloak are healthy; `web` starts once the backend is ready; once Keycloak is healthy, `keycloak-init` runs once and exits (status `Exited (0)` is normal).

## URLs

| URL | Content |
|---|---|
| http://localhost:8088/webchat/ | End-user chat |
| http://localhost:8088/ | Admin portal |
| http://keycloak.localhost:8180/admin | Keycloak Admin Console (sign in with `KEYCLOAK_ADMIN`) |
| `ws://livekit.localhost:7880` | LiveKit signaling (the browser connects automatically during a call) |
| `127.0.0.1:13306` | MySQL for database tools |

Always use `localhost` for the web apps: the Keycloak redirect URIs, the cookies and the backend redirect allow-list are set for it. nginx redirects `http://127.0.0.1:8088/...` to the same path on `localhost`.

The backend (port 8086), RabbitMQ, Meilisearch, Redis and SeaweedFS expose no ports on the host; they are reachable only inside the Docker network. RabbitMQ enables only the `rabbitmq_stomp` plugin (`docker/rabbitmq/enabled_plugins`), with no management UI. OpenAPI (`/v3/api-docs`, Swagger UI) is enabled for the local stack but is also readable only inside the Docker network. Every exposed port is bound to `127.0.0.1`, so other machines on the LAN cannot reach it.

## Services

| Service | Image | Role | Host port |
|---|---|---|---|
| `web` | `konnek-web:local` (built from `docker/web/Dockerfile`, based on `nginxinc/nginx-unprivileged:1.31-alpine`, runs as a non-root user) | Serves chat (`/webchat/`) and the admin portal (`/`); proxies `/api`, `/ws`, `/chat-media/`, `/tiles/` | `127.0.0.1:${WEB_PORT}` → 8080 |
| `backend` | `konnek-backend:local` (built from `backend/Dockerfile`, Spring Boot 4.0 on `eclipse-temurin:25-jre`) | REST API, STOMP WebSocket, background jobs | none (8086 internal) |
| `keycloak` | `quay.io/keycloak/keycloak:26.8.2` | Sign-in (realm `konnek`, theme `docker/keycloak/themes/konnek`), production mode | `127.0.0.1:8180` |
| `keycloak-init` | `quay.io/keycloak/keycloak:26.8.2` | Runs `docker/keycloak/harden-realm.sh` once after every `up` | none |
| `mysql` | `mysql:8.4` | Databases `chatdb` (backend) and `keycloak` | `127.0.0.1:${MYSQL_PORT}` |
| `redis` | `redis:7-alpine` | Sessions, presence, rate limiting, distributed locks; password-protected | none |
| `storage` | `chrislusf/seaweedfs:4.51` | S3-style file storage (bucket `chat-media`), encryption of data at rest | none (8333 internal) |
| `rabbitmq` | `rabbitmq:4.1.4-alpine` | STOMP relay between backend nodes, media extraction queue | none |
| `meilisearch` | `getmeili/meilisearch:v1.13.3` | Full-text message search | none |
| `livekit` | `livekit/livekit-server:v1.9.11` | Voice/video calls (WebRTC) | `127.0.0.1:7880`, `7881/tcp`, `40000-40100/udp` |
| `backend-2` | same as `backend` (profile `scale`) | Second API node | `127.0.0.1:18087` |
| `worker` | same as `backend` (profile `scale`) | Node that runs only background jobs | none |
| `ollama` | `ollama/ollama:0.40.22` (profile `llm`) | Local LLM for room summaries; models in the `ollama_models` volume | none (11434 internal) |
| `ollama-pull` | same as `ollama` (profile `llm`) | One-shot `ollama pull ${LLM_MODEL}` | none |

The browser downloads attachments through presigned URLs pointing at `http://localhost:8088/chat-media/...`; nginx passes them straight to SeaweedFS, keeping the URI and the `Host` header unchanged because both are part of the S3 signature.

## Seed accounts

Realm `konnek` is imported from `docker/keycloak/import/konnek-realm.json` when Keycloak first starts with an empty database:

| User | Role | Used for |
|---|---|---|
| `admin` | `KONNEK_ADMIN` | Admin portal and chat; OTP required |
| `bob` | `KONNEK_MODERATOR` | Admin portal and chat |
| `alice` | `KONNEK_USER` | Chat only |

All three use the password `KONNEK_SEED_PASSWORD`. The sign-in page allows self-registration; new users get the default role `KONNEK_USER`. The sign-in UI defaults to Vietnamese, with English also available.

## Why `keycloak.localhost` and `livekit.localhost`

The backend checks the `iss` claim in the token, so the browser and the backend container must call Keycloak with the same URL: `http://keycloak.localhost:8180`.

- The browser always resolves `*.localhost` to `127.0.0.1`, that is, the published port 8180.
- Inside the Docker network, `keycloak.localhost` is a network alias of the Keycloak container, and Keycloak listens on port 8180 internally (`KC_HTTP_PORT`), so the same URL points to the right container.

LiveKit works the same way: the browser and the backend health check both call `ws://livekit.localhost:7880`. The nginx CSP allows connections to this address.

## Keycloak: production mode and `keycloak-init`

Keycloak runs `start --import-realm` (production mode: optimized configuration, theme caching). Because this stack binds only to `127.0.0.1`, Keycloak uses plain HTTP (`KC_HTTP_ENABLED=true`) with `KC_HOSTNAME=http://keycloak.localhost:8180` and a local single-node cache (`KC_CACHE=local`). The health check calls `/health/ready` on the management port 9000, which is not published.

The administrator account comes from `KC_BOOTSTRAP_ADMIN_USERNAME` / `KC_BOOTSTRAP_ADMIN_PASSWORD` (set from `KEYCLOAK_ADMIN` / `KEYCLOAK_ADMIN_PASSWORD`). Keycloak creates it only when the `master` realm has no administrator yet, and labels it a temporary admin in the Admin Console; changing these variables later has no effect, so change the password in the Admin Console instead (and keep `.env` in step, because `keycloak-init` signs in with it).

Keycloak updates its database schema on the first start of a newer version, and the change cannot be undone: back up the `keycloak` database before changing the image tag (see Backups in [server/README.md](server/README.md)).

The `keycloak-init` service runs `docker/keycloak/harden-realm.sh` with `kcadm.sh` after every `docker compose up`. The script is idempotent and can be run any number of times:

- **Password policy**: at least 12 characters, with uppercase, lowercase and digits, different from the username, not one of the last 3 passwords. Applies when a new password is set; existing passwords still work for sign-in.
- **Brute-force protection**: 5 failed attempts trigger a temporary lockout, with an increasing wait (60 seconds per step, up to 15 minutes), never a permanent lockout. The same lockout applies to the `master` realm, where the Keycloak administrator signs in.
- **Mandatory OTP for `KONNEK_ADMIN`**: the script creates the flow `browser-admin-mfa` (a copy of the `browser` flow) and sets it as the realm's browser flow. Users with the `KONNEK_ADMIN` role must always enter an OTP; on the first sign-in Keycloak asks them to scan a QR code with an authenticator app (Google Authenticator, Microsoft Authenticator...). Other users enter an OTP only if they set one up themselves.

Re-run the script manually against a running Keycloak:

```powershell
docker compose run --rm keycloak-init
# or
docker compose exec -T keycloak bash -s < docker/keycloak/harden-realm.sh
```

## Multiple nodes (profile `scale`)

```powershell
docker compose --profile scale up -d
docker compose --profile scale rm -sf backend-2 worker
```

The `scale` profile adds two nodes that share the backend image:

- `backend-2`: `KONNEK_ROLES=api` (REST and WebSocket), directly reachable at `http://127.0.0.1:18087` for testing.
- `worker`: `KONNEK_ROLES=worker` (scheduled jobs, search index sync, media extraction from the queue).

The nodes share MySQL, Redis and RabbitMQ: realtime messages go through the STOMP relay on RabbitMQ, so they reach users connected to another node; scheduled jobs are guarded by ShedLock so that only one node runs them. Set `KONNEK_ROLES=api` in `.env` to make `worker` the only worker node. The nginx in `web` always proxies to the `backend` service; `backend-2` is for testing direct access.

## Room summaries (profile `llm`)

Room summaries need an LLM. To run Ollama in the stack, set in `.env`:

```
LLM_BASE_URL=http://ollama:11434/v1
LLM_MODEL=qwen2.5:7b-instruct
```

then start with the profile (the first start downloads the model, about 4.7 GB, into the `ollama_models` volume):

```powershell
docker compose --profile llm up -d
docker compose logs -f ollama-pull
```

To use an Ollama already running on this machine instead, skip the profile and set `LLM_BASE_URL=http://host.docker.internal:11434/v1` (and `LLM_MODEL` to a model you have pulled). Then turn the feature on in the admin portal (Settings → Server Configuration → Room Summaries); Integration Settings shows whether the backend reaches the model.

- Ollama runs on the CPU in Docker Desktop unless the GPU block in `docker-compose.yml` is uncommented (NVIDIA only, WSL 2 backend). On CPU, a summary takes minutes: use a smaller model such as `qwen2.5:3b-instruct`.
- The container uses `OLLAMA_CONTEXT_LENGTH` = `LLM_CONTEXT_TOKENS` (default 16384) and keeps the model loaded for 30 minutes between jobs. An Ollama outside the stack needs the same `OLLAMA_CONTEXT_LENGTH`, or long transcripts are cut.
- Reasoning models (qwen3, qwen3.5, deepseek-r1) are called with `reasoning_effort: none` (`LLM_REASONING_EFFORT`), otherwise they think for minutes before answering.

## Common tasks

```powershell
docker compose up -d --build backend     # rebuild and restart the backend
docker compose up -d --build web         # rebuild chat + admin portal
docker compose restart keycloak          # reload the Keycloak theme after editing it
docker compose build backend web         # build images only, do not run
docker compose logs -f backend           # follow the backend logs
docker compose logs --tail=200 keycloak keycloak-init
docker compose ps                        # status and health of each service
docker compose down                      # stop, keep data
```

The nginx in `web` resolves the name `backend` through Docker DNS on every request, so recreating the backend container does not leave `web` pointing at an old IP; just wait for the backend to become healthy.

## Health check

| Service | Check |
|---|---|
| `backend` | `curl -fsS http://127.0.0.1:8086/actuator/health/readiness` inside the container (application started, MySQL and Redis reachable) |
| `keycloak` | `GET /health/ready` on the management port 9000 returns HTTP 200 |
| `mysql` | `mysqladmin ping` |
| `redis` | `redis-cli ping` (password taken from `REDISCLI_AUTH`) |
| `storage` | `GET /healthz` on port 8333 |
| `rabbitmq` | `rabbitmq-diagnostics check_port_connectivity` |
| `meilisearch` | `GET /health` on port 7700 |

View the backend health check result from the host:

```powershell
docker compose exec backend curl -fsS http://127.0.0.1:8086/actuator/health/readiness
docker compose exec backend curl -fsS http://127.0.0.1:8086/actuator/health/liveness
```

## Resetting data

Data lives in volumes prefixed `konnek_`: `konnek_mysql_data` (chat database and Keycloak database), `konnek_redis_data`, `konnek_storage_data` (attachments), `konnek_rabbitmq_data`, `konnek_meili_data`, `konnek_backend_logs`.

```powershell
docker compose down -v                   # stop and DELETE every volume: messages, files, users, realm
docker compose up -d --build
```

After `down -v`, MySQL re-runs the script that creates the Keycloak database, Keycloak re-imports the realm with the current values in `.env`, and Flyway recreates the `chatdb` schema when the backend starts.

Back up attachments (stop `storage` so the data is consistent):

```powershell
docker compose stop storage
docker run --rm -v konnek_storage_data:/data -v "${PWD}:/backup" alpine tar czf /backup/storage-backup.tar.gz -C /data .
docker compose start storage
```

## Troubleshooting

- **Changing the realm, `KEYCLOAK_CLIENT_SECRET`, `KONNEK_SEED_PASSWORD` or `WEB_PORT` has no effect.** The realm is imported only when it does not exist yet. Make the change in the Admin Console, or run `docker compose down -v` to import it again. For `KEYCLOAK_CLIENT_SECRET`, the client secret in Keycloak and the backend variable must be identical.
- **Changing the MySQL passwords in `.env` after the first run.** MySQL creates users and databases only when the volume is empty; change the password with SQL or delete the volume.
- **Changing `S3_ACCESS_KEY` / `S3_SECRET_KEY`.** Run `docker compose up -d storage backend` so that both SeaweedFS and the backend pick up the new key pair.
- **The backend does not come up.** Check `docker compose logs backend`. If `DATA_ENCRYPTION_KEY` is missing or is not base64 of 32 bytes, the backend stops right at startup. The backend waits for every infrastructure service to be healthy, so one unhealthy service (usually Keycloak while it creates its schema on the first run) keeps the backend in the `Created` state.
- **The web page returns 502.** The backend is restarting or not healthy yet; wait until `docker compose ps` reports `healthy`.
- **The map does not show.** The chat client loads tiles from `/tiles/{z}/{x}/{y}.png` on the same origin; nginx fetches tiles from `tile.openstreetmap.org` through the public resolvers `1.1.1.1` / `8.8.8.8` and caches up to 1 GB. This works even on networks whose DNS blocks openstreetmap.org, but Docker needs Internet access (HTTPS, and DNS to those two resolvers). The `X-Cache-Status` header shows whether a tile came from the cache or from OSM.
- **Voice/video calls do not connect.** LiveKit advertises the address `127.0.0.1` (`node_ip` in `docker/livekit/livekit.yaml`, TURN disabled), so calls work only between tabs on this machine. The UDP range sits below 49152 because Windows reserves ranges inside its dynamic port range (49152-65535) for Hyper-V, which makes Docker fail with "ports are not available". Check that the UDP range `40000-40100` and port `7881/tcp` are not in use. The LiveKit server must be 1.9 or later to be compatible with the chat client's `livekit-client` 2.16+ (the image in use is `v1.9.11`). `LIVEKIT_API_KEY` must match `webhook.api_key` in `livekit.yaml`, otherwise the backend does not receive call webhooks.
- **`keycloak.localhost` does not open.** Use Chrome, Edge or Firefox; some command-line tools do not resolve `*.localhost`. In that case add `127.0.0.1 keycloak.localhost livekit.localhost` to the hosts file.
- **The admin cannot sign in because of a missing OTP.** That is the policy for `KONNEK_ADMIN`: on the first sign-in Keycloak shows a QR code to set up an authenticator app. To enroll a new OTP device, delete the user's OTP credential in the Admin Console.
- **Keycloak theme changes do not show up.** Production mode caches themes; run `docker compose restart keycloak`.
- **Port conflicts.** Change `WEB_PORT` or `MYSQL_PORT` in `.env`. Ports `8180`, `7880`, `7881` and the LiveKit UDP range are fixed because they appear in the issuer URL, the LiveKit configuration and the CSP.

## Related documents

- Backend testing (JDK 25 in Docker, Testcontainers): [backend/CLAUDE.md](../backend/CLAUDE.md).
- Playwright E2E tests run against this Docker stack: `chatclient/e2e/playwright.config.ts`, which needs `E2E_USERNAME` / `E2E_PASSWORD` of a seed user.
- Server deployment with Docker Compose, Caddy and HTTPS: [docker/server/README.md](server/README.md).
- Deployment without containers for the apps (systemd, host nginx): `docs/deployment.md` (local, not in git) and `docker/production/nginx.conf`.
