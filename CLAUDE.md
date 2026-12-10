# Konnek

Enterprise platform for internal communication and business operations; chat is one module (plus calls, files, polls, location, SIP). **Web only**: there is no mobile app; do not add mobile-only code (Socket.IO, Expo/FCM push, Firebase). The project is in development; there is no production deployment yet.

## Repository

| Path | What | Conventions |
|---|---|---|
| `backend/` | Spring Boot 4.0 / Java 25 API + STOMP (`com.codelabr.chatserver`) | [backend/CLAUDE.md](backend/CLAUDE.md) |
| `chatclient/` | End-user web chat, served at `/webchat/` (React 19 + Vite); Playwright end-to-end tests against the running stack in `chatclient/e2e/` | [chatclient/CLAUDE.md](chatclient/CLAUDE.md) |
| `frontend/` | Admin portal, served at `/` (React 19 + Vite) | [frontend/CLAUDE.md](frontend/CLAUDE.md) |
| `docker/` + `docker-compose.yml` | Full local stack (MySQL, Redis, SeaweedFS, RabbitMQ, Meilisearch, Keycloak, LiveKit, backend, nginx + both SPAs; profile `scale` = multi-node). `docker/server/`: the same system on one server with a domain, HTTPS via Caddy. The web image takes its deployment URLs from env vars at runtime (`docker/web/default.conf.template`). CI publishes both images to GHCR (`ghcr.io/codelabr/konnek-backend|web`, amd64 + arm64) from `main` (`edge`) and `v*` tags, and attaches the server bundle (`docker/server/make-bundle.sh`: `docker/server` plus the Keycloak, MySQL and RabbitMQ files it mounts) to each release. Also: the Konnek login theme (`docker/keycloak/themes/konnek`) and the nginx config for a Linux server (`docker/production/nginx.conf`) | [docker/README.md](docker/README.md), [docker/server/README.md](docker/server/README.md), [docker/keycloak/README.md](docker/keycloak/README.md) |
| `docs/` | `architecture.md`, `calls.md`, `deployment.md`; local only, ignored by git | — |

**The per-project `CLAUDE.md` files win.** The `/spartan:*` commands in `.claude/commands/` are generic workflows (spec, plan, build, review, debug, QA); where their defaults conflict with this codebase, follow the existing code and the per-project `CLAUDE.md`.

## Running

- Whole stack: `docker compose up -d --build` from the repo root (needs `.env`, copied from `.env.example`). Web at http://localhost:8088/webchat/ and http://localhost:8088/.
- After changing code: `docker compose up -d --build backend` or `... web`.
- Checks before calling a change done:
  - backend: `mvn verify` with JDK 25 (unit + Testcontainers tests); without a local JDK 25 use the `maven:3.9-eclipse-temurin-25` command in backend/CLAUDE.md
  - chatclient / frontend: `npm run build` and `npm run lint` (0 errors)
- The database schema is managed by Flyway (`backend/src/main/resources/db/migration`); Hibernate only validates it. A schema change = a new `V{n}__*.sql`.
- After changing backend DTOs/endpoints, update the matching TypeScript types in `chatclient/src/types/` and `frontend/src/types/`.

## Working rules

- **Reply in the user's language** (Vietnamese when they write Vietnamese), including summaries and questions. Code, identifiers, paths and command names stay as they are.
- **Documentation is in English** (`docs/`, READMEs, `CLAUDE.md`, code comments) and describes the system as it is now: no change history, decision logs, phases or dates. When behaviour changes, edit the description in place.
- **Spec before code for larger work.** Small changes (≤ 3 files, < 30 min): just do them. Bigger: `/spartan:spec` → `/spartan:plan` → `/spartan:build`. Type `/spartan` to find the right command.
- **Tests first where the module has tests.** Write the failing test, then the code.
- **Commit only when asked.** One task per commit, as `type(scope): what changed` (`feat`, `fix`, `test`, `refactor`, `chore`, `docs`). Branches: `feature/{ticket}-{slug}`, `fix/{ticket}-{slug}`; `main` is protected.
- **Secrets:** never commit `.env`, `backend/config/application-dev.yml` or real keys. Secrets come from env vars only, with no insecure defaults in `application.yml`.
- **Confirm first** before destructive actions (deleting files or data, dropping tables, force-push). `/spartan:careful`, `/spartan:freeze <dir>` and `/spartan:guard <dir>` add extra guardrails.
- **Auto mode:** when the user says "auto on", run Spartan workflows without confirmation prompts (still stop for destructive actions); "auto off" restores prompts. Default is off.
- **Context:** when a session gets long, `/compact`; use `/spartan:context-save` to hand off to a fresh session.
