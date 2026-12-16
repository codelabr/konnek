# Running Konnek on a server

`docker/server/compose.yml` runs the whole Konnek system on one Linux server with Docker Compose, on your own domain with HTTPS. Caddy terminates TLS and obtains and renews Let's Encrypt certificates by itself; every other service is reachable only inside the Docker network.

The root `docker-compose.yml` is the local development stack (plain HTTP on `127.0.0.1`, demo users); see [docker/README.md](../README.md).

## Requirements

- A Linux server (x86-64 or ARM64) with a public IP address, Docker Engine and Compose v2. At least 4 vCPU and 8 GB of RAM for a small company; disk for MySQL and attachments.
- Three DNS names, each with an A (and optionally AAAA) record pointing at the server:

  | Variable | Example | Serves |
  |---|---|---|
  | `KONNEK_DOMAIN` | `konnek.example.com` | Chat client at `/webchat/`, admin portal at `/`, REST API `/api`, WebSocket `/ws` |
  | `AUTH_DOMAIN` | `auth.example.com` | Keycloak: login pages, account console, token endpoints |
  | `LIVE_DOMAIN` | `live.example.com` | LiveKit signaling (WebSocket) |

- Firewall: open these ports to the Internet, and nothing else:

  | Port | Used by |
  |---|---|
  | `80/tcp`, `443/tcp`, `443/udp` | Caddy (certificate challenges, HTTPS, HTTP/3) |
  | `7881/tcp` | LiveKit media over TCP (fallback when UDP is blocked) |
  | `40000-40100/udp` | LiveKit media (calls) |

## Getting the files

Each release (`https://github.com/codelabr/konnek/releases`) carries a server bundle, `konnek-server-X.Y.Z.tar.gz`: this folder (`compose.yml`, `Caddyfile`, `.env.example`) together with the Keycloak theme, realm import and `harden-realm.sh`, the MySQL init script and the RabbitMQ plugin list, with `KONNEK_VERSION` already set to that release. The server needs nothing else from this repository:

```bash
VERSION=0.1.0
curl -fLO https://github.com/codelabr/konnek/releases/download/v$VERSION/konnek-server-$VERSION.tar.gz
curl -fLO https://github.com/codelabr/konnek/releases/download/v$VERSION/konnek-server-$VERSION.tar.gz.sha256
sha256sum -c konnek-server-$VERSION.tar.gz.sha256
tar -xzf konnek-server-$VERSION.tar.gz
cd konnek-server-$VERSION/server
```

The bundle has the layout of `docker/` in this repository, so a clone works the same way (`cd docker/server`); a clone is also what `docker compose up -d --build` needs to build the images from source. `docker/server/make-bundle.sh VERSION` builds a bundle locally; CI builds the release ones (see [Images and bundle](#images-and-bundle)).

## Configuring

```bash
cp .env.example .env
```

Set the three domains, `ACME_EMAIL` (Let's Encrypt notices) and every `CHANGE_ME` secret. `.env` is git-ignored; never commit it. Compose stops with `set ... in .env` when a required value is missing.

| Variable | Meaning |
|---|---|
| `KONNEK_DOMAIN`, `AUTH_DOMAIN`, `LIVE_DOMAIN` | Public hostnames, without `https://` |
| `ACME_EMAIL` | E-mail address of the Let's Encrypt account |
| `MYSQL_ROOT_PASSWORD`, `DB_USERNAME`, `DB_PASSWORD` | MySQL root and the backend's account (database `chatdb`) |
| `KEYCLOAK_ADMIN_ALLOWED_IPS` | Public IPs or CIDR ranges (space-separated) allowed to open the Keycloak admin console; all others get 403 |
| `KEYCLOAK_ADMIN`, `KEYCLOAK_ADMIN_PASSWORD` | Keycloak administrator (realm `master`, `https://AUTH_DOMAIN/admin`), created on Keycloak's first start only; later changes go through the admin console, with `.env` kept in step for `keycloak-init` |
| `KEYCLOAK_DB_USER`, `KEYCLOAK_DB_PASSWORD` | Keycloak's MySQL account (database `keycloak`) |
| `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET` | Confidential client the backend signs in with |
| `KONNEK_SEED_PASSWORD` | Initial password of the first Konnek administrator, user `admin` |
| `REGISTRATION_ALLOWED` | `true` lets anyone create an account on the login page (role `KONNEK_USER`); default `false` |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | LiveKit key pair; the secret is at least 32 characters |
| `DATA_ENCRYPTION_KEY` | AES-256 key for sensitive columns (SIP passwords): `openssl rand -base64 32`. Never change it in place, or the encrypted values become unreadable |
| `MEILI_MASTER_KEY` | Meilisearch master key, at least 16 characters |
| `REDIS_PASSWORD`, `RABBITMQ_USER`, `RABBITMQ_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Internal service credentials |
| `KONNEK_VERSION` | Tag of the Konnek images (see below): a release such as `0.1.0`, or `edge` for the latest build of `main` |

## Starting

```bash
docker compose up -d
docker compose ps
```

The first start pulls the images, creates the databases and imports the realm. Caddy starts last, once the web app is up, and requests the certificates; `keycloak-init` runs once and exits with code 0.

Then open `https://KONNEK_DOMAIN/` (admin portal) or `https://KONNEK_DOMAIN/webchat/` (chat) and sign in as `admin` with `KONNEK_SEED_PASSWORD`. Keycloak asks the administrator to enrol an authenticator app (OTP is mandatory for `KONNEK_ADMIN`). Change the password afterwards in "My account".

Konnek has no user-creation screen of its own: administrators create accounts and assign roles in the Keycloak admin console (`https://AUTH_DOMAIN/admin`, realm `konnek`), signed in as `KEYCLOAK_ADMIN` from an address in `KEYCLOAK_ADMIN_ALLOWED_IPS`.

## What the server stack sets up

- **TLS and headers.** Caddy serves the three hostnames with HTTPS, redirects HTTP to HTTPS and adds `Strict-Transport-Security`. The web container adds the CSP and the other security headers.
- **Keycloak exposure.** On `AUTH_DOMAIN` Caddy serves only what browsers need: `/realms/*` (login pages, account console, token endpoints), `/resources/*`, `/js/*` and `/robots.txt`. The admin console and admin REST API (`/admin`) and the `master` realm answer only to `KEYCLOAK_ADMIN_ALLOWED_IPS` and return 403 to everyone else; all other paths return 404. The `master` realm also gets brute-force lockout.
- **Keycloak** runs in production mode behind Caddy (`KC_PROXY_HEADERS=xforwarded`) with `KC_HOSTNAME=https://AUTH_DOMAIN`, which is also the token issuer. The backend calls the token, userinfo and JWK endpoints directly at `http://keycloak:8180` (`KC_HOSTNAME_BACKCHANNEL_DYNAMIC=true`). Health checks use the management port 9000 inside the container.
- **Realm settings**, applied by `keycloak-init` after every `up` (`docker/keycloak/harden-realm.sh`): password policy, brute-force lockout and mandatory OTP for `KONNEK_ADMIN`, as on the local stack, plus:
  - "Require SSL" set to external requests;
  - self-registration set from `REGISTRATION_ALLOWED`;
  - the client's redirect URIs, web origins and post-logout redirect URIs limited to `https://KONNEK_DOMAIN` (a changed domain is applied on the next `up`);
  - the demo users `alice` and `bob` disabled.
- **Web image settings** come from the container's environment, so the same image works on any domain: `KEYCLOAK_URL` and `KEYCLOAK_REALM` (served as `/config.js` for the admin portal's Keycloak links) and `LIVEKIT_URL` (allowed in the CSP).
- **LiveKit** gets its whole configuration from `LIVEKIT_CONFIG` in `compose.yml` and finds the server's public IP via STUN (`use_external_ip`). There is no TURN server: participants on networks that block both UDP and port 7881 cannot join calls.
- **Media files** are encrypted at rest by SeaweedFS and reach browsers through presigned URLs on `https://KONNEK_DOMAIN/chat-media/`.

## Room summaries (optional)

Room summaries need an LLM. The `llm` profile runs Ollama next to the stack, on the Docker network only (Caddy never routes to it). Set in `.env`:

```
LLM_BASE_URL=http://ollama:11434/v1
LLM_MODEL=qwen2.5:7b-instruct
```

and start with `docker compose --profile llm up -d`; the one-shot `ollama-pull` downloads the model into the `ollama_models` volume. Use `--profile llm` on every later `up` as well. Then turn the feature on in the admin portal (Settings → Server Configuration → Room Summaries).

- **GPU.** Uncomment the `deploy` block of `ollama` in `compose.yml` on a host with an NVIDIA GPU and the NVIDIA Container Toolkit. The model must fit in GPU memory (about 5–6 GB for a 7B model at Q4).
- **CPU only.** Expect several minutes per summary with a 7B model; use `qwen2.5:3b-instruct` or a 60-minute summary interval.
- **An LLM elsewhere.** Point `LLM_BASE_URL` at any OpenAI-compatible server reachable from the backend (and `LLM_API_KEY` if it needs one) and skip the profile. Keep it on a private network.

## Images and bundle

CI (`.github/workflows/ci.yml`, job `images`) publishes the backend and web images for `linux/amd64` and `linux/arm64` after the tests and the image scans pass:

| Image | Tags |
|---|---|
| `ghcr.io/codelabr/konnek-backend` | `X.Y.Z`, `X.Y` and `latest` for each release tag `vX.Y.Z`; `edge` for the latest commit on `main`; `sha-<commit>` for every published build |
| `ghcr.io/codelabr/konnek-web` | the same tags |

`KONNEK_VERSION` selects the tag of both images. Pin a release in production; `X.Y` follows that release's patch updates. To run your own changes, build the images from a clone of this repository instead: `docker compose up -d --build` (the built images get the same names locally).

After the images, job `server-bundle` runs `docker/server/make-bundle.sh` and attaches `konnek-server-X.Y.Z.tar.gz` and its `.sha256` to the GitHub Release of each tag `vX.Y.Z` (it creates the release, with generated notes, when the tag has none). Other runs keep the bundle as a workflow artifact, with `KONNEK_VERSION=edge`.

## Common tasks

```bash
docker compose logs -f backend          # follow a service's log
docker compose pull && docker compose up -d   # update after changing KONNEK_VERSION (Flyway migrates the database at startup)
docker compose run --rm keycloak-init   # re-apply the realm settings
docker compose restart keycloak         # after changing the Keycloak theme
```

To update to a new release, back up first (see below), extract its bundle next to the current one, copy `.env` into the new `server/` folder, set `KONNEK_VERSION` to the new release in it, and run `docker compose up -d` there. The project name is always `konnek-server`, so the new folder takes over the same containers and volumes; compare the new `.env.example` with your `.env` for added settings.

## Backups

All state lives in the named volumes of project `konnek-server`: `mysql_data` (chat and Keycloak databases), `storage_data` (attachments), `meili_data` (search index, can be rebuilt), `redis_data` (sessions), `rabbitmq_data` (queues) and `caddy_data` (certificates). Back up at least MySQL and the storage, together with `.env`, which holds `DATA_ENCRYPTION_KEY`:

```bash
docker compose exec -T mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --databases chatdb keycloak' > konnek-db.sql
```

Take a backup before every update: Flyway (chat database) and Keycloak (its own database, when a new Keycloak version starts for the first time) change the schema in ways that cannot be rolled back, so going back to an older version means restoring the backup.

## Troubleshooting

- **No certificate / browser warning.** Check that all three DNS names resolve to this server and that ports 80 and 443 are open, then read `docker compose logs caddy`. Let's Encrypt rate-limits repeated failures; fix DNS first.
- **403 on the Keycloak admin console.** Your public IP is not in `KEYCLOAK_ADMIN_ALLOWED_IPS`. Add it to `.env` and run `docker compose up -d caddy`.
- **"Invalid redirect uri" on sign-in.** `KONNEK_DOMAIN` changed after the realm was created: run `docker compose run --rm keycloak-init`.
- **401 on every API call after login.** The token issuer must equal `https://AUTH_DOMAIN/realms/konnek`; check `AUTH_DOMAIN` and restart the backend.
- **Calls do not connect.** Open `7881/tcp` and `40000-40100/udp` in every firewall in front of the server (cloud security groups included). `docker compose logs livekit` shows the public IP LiveKit advertises.
