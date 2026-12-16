<p align="center">
  <img src="chatclient/public/konnek.svg" alt="Konnek logo" width="96">
</p>

<h1 align="center">Konnek</h1>

<p align="center">
  <strong>Self-hosted chat, calls and a browser phone for companies that keep their data on their own servers.</strong>
</p>

<p align="center">
  <a href="https://github.com/codelabr/konnek/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush"><img src="https://github.com/codelabr/konnek/actions/workflows/ci.yml/badge.svg?branch=main&event=push" alt="CI"></a>
  <a href="https://github.com/codelabr/konnek/releases/latest"><img src="https://img.shields.io/github/v/release/codelabr/konnek" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="License: Apache-2.0"></a>
  <img src="https://img.shields.io/badge/Java-25-ED8B00?logo=openjdk&logoColor=white" alt="Java 25">
  <img src="https://img.shields.io/badge/Spring%20Boot-4.0-6DB33F?logo=springboot&logoColor=white" alt="Spring Boot 4.0">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19">
  <a href="https://github.com/codelabr/konnek/pkgs/container/konnek-backend"><img src="https://img.shields.io/badge/images-ghcr.io-2496ED?logo=docker&logoColor=white" alt="Docker images on ghcr.io"></a>
</p>

<p align="center">
  <a href="#install-on-a-server">Install</a> ·
  <a href="#try-it-locally">Try locally</a> ·
  <a href="#ai-room-summaries">AI summaries</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a>
</p>

Konnek puts chat, audio/video and group calls, a SIP phone in the browser, file sharing, polls and live location into one web app, with single sign-on, MFA, an audit log and an admin portal. AI room summaries come from a model on your own server. Every component, from the database to the call server and the LLM, runs on infrastructure you control.

It runs in Chrome, Edge and Firefox and installs as a PWA; there is no native mobile app.

<p align="center">
  <a href=".github/assets/konnek-demo.mp4"><img src=".github/assets/konnek-demo.gif" alt="Konnek demo at double speed: group chat with pins, reactions and polls, file sharing, real-time messages across nodes, audio calls and screen sharing, and the admin portal" width="900"></a>
  <br>
  <sub>Demo at 2× speed. <a href=".github/assets/konnek-demo.mp4">Watch the full video (MP4, 1 min 38 s)</a>.</sub>
</p>

> **Status:** in active development, not yet production-ready.

## AI room summaries

<p align="center">
  <img src=".github/assets/room-summaries.png" alt="The Release 2.4 group chat in Konnek with the AI summary panel open: an overview of 8 messages, the topics discussed, the decisions taken and a link back to the messages" width="900">
</p>

**Back from a day off with 300 unread messages? Read the summary instead.** Konnek writes short summaries of each conversation with an LLM running on your own server, so catching up takes seconds and no message ever leaves your infrastructure.

- **Private by design.** A local model through Ollama (or any OpenAI-compatible server on your network). No cloud AI service, no API key, no data sent out.
- **More than a paragraph.** Every summary lists the topics, the **decisions**, the **action items with owners and due dates**, and the **open questions**, with a link that jumps to the messages it covers.
- **"You missed 37 messages."** Open a busy room and a card shows what happened while you were away.
- **On a schedule, or right now.** Summaries are written in the background at an interval the admin sets; *Summarize now* gives an instant one, protected by per-user quotas and a per-room cooldown so the model is never flooded.
- **Always in sync with the chat.** Edit or withdraw a message and the summary that covered it is hidden and written again.
- **People stay in control.** Summaries are off until a user turns them on (all rooms, or only direct messages, groups or channels); any room can opt out; admins have a kill switch, retention and a "delete all summaries" button, all audited.
- **One command to run.** `docker compose --profile llm up -d` starts Ollama next to the stack and downloads the model; English, Spanish and Vietnamese summaries out of the box.

Summaries are for reading only: there is no chatbot and no prompt box, and message text is passed to the model as data with a fixed JSON output, so a message cannot instruct the model. Setup and sizing: [docker/README.md](docker/README.md#room-summaries-profile-llm) and [docker/server/README.md](docker/server/README.md#room-summaries-optional).

## Why Konnek

- **Your data stays in-house.** MySQL, encrypted S3 storage, Keycloak, LiveKit, Meilisearch and the LLM behind room summaries are all self-hosted; even map tiles are proxied by your own server.
- **The phone system sits next to the chat.** Users with an extension make and take SIP calls in the browser, with call history and a personal address book.
- **Built for audits.** An append-only audit log, AES-256-GCM encrypted columns with key rotation, configurable retention, and mandatory OTP for admins.
- **Secure by default.** Tokens never reach JavaScript, every access is checked against room membership, a strict CSP is in place, and there are no default credentials.
- **Scales out.** Stateless API nodes fan out through RabbitMQ and Redis, background jobs run on worker nodes, and requests use Java 25 virtual threads.

## Install on a server

You need a Linux server (amd64 or arm64, 4 vCPU and 8 GB RAM for a small company) with Docker Engine and Compose v2, and three DNS names pointing at it: one for the app, one for sign-in (Keycloak) and one for calls (LiveKit). Each [release](https://github.com/codelabr/konnek/releases/latest) ships a server bundle that runs the published images from `ghcr.io/codelabr`, with HTTPS from Let's Encrypt through Caddy:

```bash
VERSION=0.1.0
curl -fL https://github.com/codelabr/konnek/releases/download/v$VERSION/konnek-server-$VERSION.tar.gz | tar -xz
cd konnek-server-$VERSION/server
cp .env.example .env

# Random values for every secret
sed -i "s|^DATA_ENCRYPTION_KEY=.*|DATA_ENCRYPTION_KEY=$(openssl rand -base64 32)|" .env
while grep -q '=CHANGE_ME' .env; do
  sed -i "0,/=CHANGE_ME[A-Z0-9_]*$/s//=$(openssl rand -base64 36 | tr -d '/+=')/" .env
done

nano .env          # set KONNEK_DOMAIN, AUTH_DOMAIN, LIVE_DOMAIN, ACME_EMAIL and KEYCLOAK_ADMIN_ALLOWED_IPS
docker compose up -d
```

For AI room summaries, also set `LLM_BASE_URL=http://ollama:11434/v1` in `.env` and start with `docker compose --profile llm up -d` (a GPU is recommended; see [Room summaries](docker/server/README.md#room-summaries-optional)).

Open the ports listed below in the firewall, then go to `https://KONNEK_DOMAIN/` and sign in as `admin` with the `KONNEK_SEED_PASSWORD` from `.env`. You are asked to set up an authenticator app on that first sign-in. Accounts and roles are managed in Keycloak at `https://AUTH_DOMAIN/admin`.

| Ports | Used by |
|---|---|
| `80/tcp`, `443/tcp`, `443/udp` | HTTPS |
| `7881/tcp`, `40000-40100/udp` | Call media (LiveKit) |

Configuration, updates, backups and troubleshooting: [docker/server/README.md](docker/server/README.md).

## Try it locally

With Docker Desktop (about 6 GB of RAM for Docker), from a clone of this repository:

```powershell
Copy-Item .env.example .env   # bash: cp .env.example .env, then replace every CHANGE_ME
docker compose up -d --build
```

The first build takes a few minutes. Then open the chat at http://localhost:8088/webchat/ and the admin portal at http://localhost:8088/. You can sign in as `admin`, `bob` (moderator) or `alice` (user); all three use the `KONNEK_SEED_PASSWORD` you set. `docker compose --profile scale up -d` adds a second API node and a worker; `--profile llm` adds Ollama for AI room summaries (set `LLM_BASE_URL` first, see the Docker guide). Details: [docker/README.md](docker/README.md).

## Features

| Area | What you get |
|---|---|
| Messaging | Direct messages, groups and channels; replies, mentions, reactions, forwarding, Markdown, GIFs; edit and delete windows; pins, polls, live location, link previews; read receipts, typing and presence with privacy settings; offline queue with retry |
| Conversations | Pin, mute, mark as unread, hide, archive, personal labels; friend requests, blocking, nicknames; address book for external contacts |
| Calls | One-to-one and group audio/video calls and screen sharing on a self-hosted LiveKit server; a SIP phone in the browser with call history |
| Files | Direct upload and download through presigned URLs; thumbnails made in a sandbox; preview of images, video, PDF, Word and Excel; storage quotas |
| AI summaries | Room summaries from a local LLM with topics, decisions, action items and open questions; a "you missed" card; scheduled and on-demand with quotas; opt-in per user, opt-out per room |
| Search | Full-text search with Meilisearch and a SQL fallback; every hit is checked again against the database |
| Admin portal | Dashboard and analytics; users, rooms and media; limits, retention and auto-archiving; SIP setup, search reindexing, data re-encryption and the audit log |

## Architecture

![Konnek architecture: the browser reaches Caddy, which terminates HTTPS for the app, Keycloak and LiveKit, and the company PBX directly; the web container (nginx) serves both apps and proxies to the Spring Boot backend nodes, which use SeaweedFS, MySQL, Redis, RabbitMQ and Meilisearch; files move between the browser and SeaweedFS through presigned URLs](.github/assets/architecture.svg)

| Layer | Technology |
|---|---|
| Backend | Spring Boot 4.0, Java 25 (virtual threads), STOMP over WebSocket, Flyway, ShedLock |
| Web apps | React 19, Vite, TypeScript, Tailwind CSS, Zustand, TanStack Query, LiveKit client, JsSIP, Leaflet |
| Data | MySQL 8.4 (optional read replica), Redis 7, RabbitMQ 4.1, Meilisearch, SeaweedFS (S3) |
| Identity and media | Keycloak 26 (OIDC, MFA, Konnek theme), LiveKit 1.9 |
| AI (optional) | Ollama or any OpenAI-compatible server, JSON-schema output, jobs on a RabbitMQ priority queue |
| Delivery | Docker Compose, Caddy or nginx, GitHub Actions (tests, lint, `npm audit`, Trivy), Playwright, images on GHCR for amd64 and arm64 |

<details>
<summary><strong>Engineering highlights</strong></summary>

- **Presence that survives a crashed node.** Sessions are tied to a short-lived Redis key per node, so users on a dead node go offline; a 15-second grace period covers page reloads.
- **Heartbeats from background tabs.** The chat client sends STOMP heartbeats from a Web Worker, which browsers do not throttle.
- **Read receipts without a row per message.** Each user has one read position per room, advanced with an atomic `GREATEST` upsert so it never moves backwards.
- **Multi-node WebSocket fan-out.** STOMP goes through RabbitMQ; per-session queues use `x-expires` instead of `auto-delete`, which would break re-subscribes.
- **A search index that cannot leak.** Index updates go through a transactional outbox, and results are checked against membership and deletions before they are returned.
- **Tokens out of the browser.** The backend runs the OAuth flow and keeps the tokens encrypted in an HttpOnly cookie.
- **Immediate revocation.** Leaving a room, being disabled or logging out closes the user's sockets on every node via Redis pub/sub.

</details>

## Development

| Directory | Contents | Checks |
|---|---|---|
| [`backend/`](backend/) | REST API, STOMP WebSocket, login and background jobs | `mvn verify` with JDK 25 (unit and Testcontainers tests) |
| [`chatclient/`](chatclient/) | Chat app at `/webchat/`, Playwright tests in `e2e/` | `npm run build`, `npm run lint` |
| [`frontend/`](frontend/) | Admin portal at `/` | `npm run build`, `npm run lint` |
| [`docker/`](docker/) | Local stack, server stack ([docker/server](docker/server/README.md)), Keycloak theme ([docker/keycloak](docker/keycloak/README.md)) | — |

Rebuild after a change with `docker compose up -d --build backend` or `... web`. The database schema is managed by Flyway (`backend/src/main/resources/db/migration`). Conventions for each part are in its `CLAUDE.md`.

## License

[Apache License 2.0](LICENSE)
