<p align="center">
  <img src="chatclient/public/konnek.svg" alt="Konnek logo" width="96">
</p>

<h1 align="center">Konnek</h1>

<p align="center">
  <strong>A self-hosted communication platform for companies that keep their data on their own servers.</strong>
</p>

<p align="center">
  <a href="https://github.com/codelabr/konnek/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush"><img src="https://github.com/codelabr/konnek/actions/workflows/ci.yml/badge.svg?branch=main&event=push" alt="CI"></a>
  <a href="https://github.com/codelabr/konnek/commits/main"><img src="https://img.shields.io/github/last-commit/codelabr/konnek" alt="Last commit"></a>
  <a href="https://github.com/codelabr/konnek/stargazers"><img src="https://img.shields.io/github/stars/codelabr/konnek?style=flat" alt="GitHub stars"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="License: Apache-2.0"></a>
  <img src="https://img.shields.io/badge/Java-25-ED8B00?logo=openjdk&logoColor=white" alt="Java 25">
  <img src="https://img.shields.io/badge/Spring%20Boot-4.0-6DB33F?logo=springboot&logoColor=white" alt="Spring Boot 4.0">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Docker%20Compose-one%20command-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#engineering-highlights">Engineering highlights</a>
</p>

Konnek brings chat, audio/video calls, group calls, a browser-based SIP phone, file sharing, polls and live location into one web app, with single sign-on, MFA, an audit trail and an admin portal. Every component runs on infrastructure you control, and `docker compose up` starts the whole stack on a single machine.

Konnek runs in the browser (Chrome, Edge, Firefox) and can be installed as a PWA. There is no native mobile app.

> **Status:** in active development, not yet production-ready.

## Why Konnek

- **Your data stays in-house.** Messages, files, identities and call signalling never leave your servers: MySQL, S3-compatible storage (SeaweedFS, encrypted at rest), Keycloak, LiveKit and Meilisearch are all self-hosted. Even map tiles are proxied and cached by your own nginx.
- **The company phone system lives next to the chat.** Users with an extension make and receive SIP calls from the browser (JsSIP over WSS to your PBX) without a desk phone or a separate softphone. Calls are logged and matched against a personal address book.
- **Built for audits.** Administrative actions go to an append-only audit log written in the same transaction as the action. When an admin opens a user's file, the access is recorded. Sensitive columns are encrypted with AES-256-GCM and support key rotation. Message retention and auto-archiving are configurable. Admins must sign in with OTP.
- **Scales out.** API nodes are stateless: STOMP messages fan out through RabbitMQ, while presence, caches, locks and rate limits live in Redis. Background jobs run on separate worker nodes, read-only queries can be routed to a replica, and requests run on Java 25 virtual threads.
- **Secure by default.** Tokens never reach JavaScript; every room, message and file access is checked against room membership; a strict CSP and Origin checks protect against XSS and CSRF; sign-in and uploads are rate-limited through Redis; and `application.yml` contains no default credentials.

## Features

**Messaging**
- Direct messages, group rooms and channels
- Replies, mentions, reactions, forwarding, Markdown, emoji and GIFs
- Editing and "delete for everyone" within admin-defined time windows; "delete for me" and clearing history per user
- Up to 50 pinned messages per room, polls, one-time and live location sharing, link previews
- Read receipts, typing indicators, and presence (online, away, offline), each with privacy settings
- Messages written while offline are queued and resent on reconnect; failed messages can be retried

**Conversations and contacts**
- Pin, mute, mark as unread, hide and archive conversations; organize them under personal labels
- Friend requests, blocking and nicknames; a personal address book for external contacts

**Calls**
- One-to-one audio and video calls, group calls and screen sharing through a self-hosted LiveKit SFU
- A SIP softphone in the browser with call history

**Files**
- Uploads and downloads go directly between the browser and storage through presigned URLs
- Thumbnails and video metadata are extracted in sandboxed FFmpeg processes
- In-app preview of images, video, PDF, Word and Excel files
- Per-file, per-user and global storage limits

**Search**
- Full-text message search with Meilisearch, falling back to SQL when the index is unavailable
- Every hit is re-checked against the database, so a lagging index never shows a message the user can no longer see

**Admin portal**
- Dashboard and analytics (users, messages, rooms, media)
- User management, room and membership management, and a media library with storage usage
- Server settings (limits, edit and delete windows, retention, auto-archiving), SIP configuration, search reindexing, data re-encryption and the audit log

## Architecture

![Konnek architecture: the browser reaches nginx, LiveKit, Keycloak and the company PBX; nginx proxies to the Spring Boot backend nodes, which use SeaweedFS, MySQL, Redis, RabbitMQ and Meilisearch; files move between the browser and SeaweedFS through presigned URLs](.github/assets/architecture.svg)

Files travel between the browser and storage through presigned URLs, so file contents never pass through the backend. SIP calls go straight from the browser to the company PBX; the backend stores only the call log.

| Layer | Technology |
|---|---|
| Backend | Spring Boot 4.0, Java 25 (virtual threads), STOMP over WebSocket, Flyway, ShedLock |
| Chat client | React 19, Vite, TypeScript, Tailwind CSS, Zustand, TanStack Query, stompjs, LiveKit client, JsSIP, Leaflet |
| Admin portal | React 19, Vite, TypeScript, Tailwind CSS, TanStack Query |
| Data | MySQL 8.4 (optional read replica), Redis 7, RabbitMQ 4.1, Meilisearch, SeaweedFS (S3) |
| Identity and media | Keycloak 24 (OIDC, MFA, custom login theme), LiveKit 1.9 |
| Delivery | Docker Compose, nginx, GitHub Actions (tests, lint, `npm audit`, Trivy), Playwright end-to-end tests |

## Engineering highlights

A few problems that a real-time system has to solve, and how Konnek handles them:

- **Presence that survives a crashed node.** Each socket is registered as `{nodeId}:{sessionId}`, and each node refreshes its own short-lived Redis key. A session counts only while its node is alive, so users on a crashed node go offline instead of appearing online indefinitely. A 15-second grace period keeps page reloads and short drops from being shown as "offline".
- **Heartbeats from background tabs.** Browsers throttle timers in background tabs, which makes STOMP heartbeats late and lets the broker drop the connection. The chat client sends heartbeats from a Web Worker instead.
- **Read receipts without a row per message.** Read state is a per-user, per-room watermark advanced with an atomic `GREATEST` upsert, so a tab open on older messages never moves it backwards. Unread counts and "seen by" are derived from the watermarks.
- **Multi-node WebSocket fan-out.** Every node relays STOMP through RabbitMQ. Per-session queues use `x-expires` instead of `auto-delete`, because with `auto-delete` a re-subscribe gets `NOT_FOUND` and the broker closes the whole session.
- **A search index that cannot leak.** Index updates go through a transactional outbox, so they commit or roll back together with the message. Search results are re-checked in the database for membership and deletions before they are returned.
- **Tokens out of the browser.** The backend runs the OAuth flow as a BFF and stores the tokens encrypted (AES-256-GCM) in an HttpOnly cookie. Tokens issued to other clients of the same realm are rejected.
- **Revoking access immediately.** When a member leaves a room, or an account is disabled or logs out, the user's sockets are closed on every node via Redis pub/sub, so existing subscriptions cannot keep receiving messages.

## Quick start

Requirements: Docker Desktop (or Docker Engine with Compose v2) with about 6 GB of RAM. No local JDK or Node.js is needed.

```powershell
Copy-Item .env.example .env   # bash: cp .env.example .env — then replace every CHANGE_ME
docker compose up -d --build
```

The first build takes a few minutes. Then open:

| URL | What |
|---|---|
| http://localhost:8088/webchat/ | Chat |
| http://localhost:8088/ | Admin portal |
| http://keycloak.localhost:8180/admin | Keycloak admin console |

Sign in as `admin` (admin, OTP set up on first sign-in), `bob` (moderator) or `alice` (user), all with the password in `KONNEK_SEED_PASSWORD`. Self-registration is enabled on the sign-in page.

To try the multi-node setup (a second API node plus a dedicated worker):

```powershell
docker compose --profile scale up -d
```

Ports, services, environment variables and troubleshooting are covered in [docker/README.md](docker/README.md).

To run Konnek on a server with your own domain and HTTPS (Caddy with Let's Encrypt), using the published images `ghcr.io/codelabr/konnek-backend` and `ghcr.io/codelabr/konnek-web` (amd64 and arm64), see [docker/server/README.md](docker/server/README.md).

## Repository layout

| Directory | Contents |
|---|---|
| [`backend/`](backend/) | REST API, STOMP WebSocket, login BFF and background jobs (`com.codelabr.chatserver`) |
| [`chatclient/`](chatclient/) | End-user chat app served at `/webchat/`; Playwright end-to-end tests in `chatclient/e2e/` |
| [`frontend/`](frontend/) | Admin portal served at `/` |
| [`docker/`](docker/) | Dockerfiles and configuration for the local stack, the single-server stack ([docker/server/](docker/server/README.md)), the Keycloak login theme ([docker/keycloak/README.md](docker/keycloak/README.md)) and the nginx config for a Linux server |

## Development

Checks before a change is considered done:

| Part | Command |
|---|---|
| Backend | `mvn verify` with JDK 25 (unit and Testcontainers tests); without a local JDK 25, see [backend/CLAUDE.md](backend/CLAUDE.md) for the Docker command |
| Chat client, admin portal | `npm run build` and `npm run lint` |

To rebuild after a code change, run `docker compose up -d --build backend` or `docker compose up -d --build web`. The database schema is managed by Flyway migrations in `backend/src/main/resources/db/migration`.

Coding conventions for each part are in its `CLAUDE.md`: [backend](backend/CLAUDE.md), [chatclient](chatclient/CLAUDE.md), [frontend](frontend/CLAUDE.md).

## License

Konnek is licensed under the [Apache License 2.0](LICENSE).
