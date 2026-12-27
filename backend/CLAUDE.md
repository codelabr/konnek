# Konnek Backend

Spring Boot 4.0 / Java 25 (virtual threads), package `com.codelabr.chatserver`, port 8086 (REST under `/api`, STOMP at `/ws`). MySQL + Flyway, Redis, RabbitMQ (STOMP relay + jobs), Keycloak OAuth2, S3 (SeaweedFS), Meilisearch, LiveKit. Clients are web only: no Socket.IO, Expo/FCM push or other mobile-only code.

## Build and test

- Needs JDK 25: `mvn verify` (unit + Testcontainers). Without a local JDK 25 (Git Bash: `export MSYS_NO_PATHCONV=1` first):
  `docker run --rm -v "$PWD:/src" -v konnek-m2:/root/.m2 -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal -w /src maven:3.9-eclipse-temurin-25 mvn -B verify`
- Lombok is listed in `annotationProcessorPaths`: JDK 23+ runs only explicitly declared annotation processors.
- JPA slice tests extend `support/AbstractMySqlRepositoryTest` (MySQL 8.4, Flyway, `ddl-auto: validate`). Every new repository query or migration gets a test there.
- No default profile in the jar: the base `application.yml` is the hardened production config, so production leaves `SPRING_PROFILES_ACTIVE` unset and uses env vars only. `mvn spring-boot:run` uses `dev`; dev secrets live in `backend/config/application-dev.yml` (never packaged, never committed; run from `backend/`).

## Schema

- Only new Flyway migrations `src/main/resources/db/migration/V{n}__description.sql`; never edit an applied one. Update the entity in the same change (the repository tests fail on any mismatch).

## Cluster and jobs

- One image, roles via `KONNEK_ROLES` (`api`, `worker`; default both). Every `@Scheduled` method also needs `@SchedulerLock(name, lockAtMostFor)` (ShedLock in Redis) and runs only on workers (`SchedulingConfig`).
- No per-node state other nodes need: STOMP goes through the RabbitMQ relay, socket-close requests through Redis pub/sub (`WebSocketSessionRegistry`), caches/locks/rate limits in Redis.
- Find Redis keys with `RedisKeyScanner.scan` (SCAN), never `RedisTemplate.keys` (KEYS blocks Redis).
- With the relay, server sends to `/queue/...` become `/amq/queue/...` (`WebSocketConfig`). User queues are created by the client's SUBSCRIBE as non-durable queues with `x-expires`, never `auto-delete`: a re-SUBSCRIBE after UNSUBSCRIBE would get `NOT_FOUND` and RabbitMQ drops the session.
- CPU-heavy work goes to workers: media extraction is dispatched after commit by `MediaJobService` (`MEDIA_EXTRACTION_MODE=queue` → `konnek.media.extract`).

## Room summaries (`summary/`)

- Exists only with `LLM_BASE_URL` set (`SummaryProperties.isLlmConfigured()`; the RabbitMQ beans are `@ConditionalOnExpression`). Admin-editable limits and the kill switch are in `server_configuration`; LLM connection values stay in env vars (`LLM_*`).
- `SummaryPlanner` (every 60 s, ShedLock `summary-plan`) and `POST /summaries/refresh` publish `SummaryJob`s to the priority queue `konnek.summary.generate` (manual jobs first; a throwing handler dead-letters to `.dlq`). `RoomSummaryGenerator` consumes with `LLM_MAX_CONCURRENCY` consumers per worker and holds a Redis lock per room.
- Output is one JSON schema, checked by `SummaryOutputValidator`; message text goes into the prompt as data, never as instructions. `ROOM_SUMMARY_UPDATED` events carry ids only.
- Editing or withdrawing a message calls `RoomSummaryInvalidator.messageChanged` (marks the covering segment `STALE`). It uses a bulk JPQL update: entities already loaded are not refreshed, and do not add `clearAutomatically` (it detaches `MessageService`'s entities mid-transaction).
- Any new place that changes message text must call the invalidator too.

## Code conventions

- Entities extend `BaseEntity` (except `ServerConfiguration`); `@Getter @Setter`, never `@Data`; `@Builder.Default` for initialized fields; every `@ManyToOne` / `@OneToOne` and collection is `LAZY`, collections with `@BatchSize(size = 30)`.
- Message content is a JSON column (`Map<String, Object>`). Soft delete via `isDeleted`; per-user delete via `MessageUserDeletion`.
- DTOs end in `DTO`, request bodies are `{Verb}{Entity}Request`; mapped by hand in services (no MapStruct). Always include the entity `id` in DTOs the client matches or updates locally (a missing `id` in `LastMessageDTO` breaks `lastMessage.id === deletedMessageId`).
- Pagination: `CursorPageResponse<T>` for chat history; admin lists use `PageResponseDTO<T>` (0-based `page`, capped `size`).
- Controllers: `@AuthenticationPrincipal Jwt jwt` → `jwt.getSubject()` (never cast `Authentication`); create → `201` with body, delete → `204`, get → `200`; URLs `/api/{plural}`.
- Services: `@Transactional` on writes, `readOnly = true` on reads; constructor injection; business errors are `ChatException` subclasses (`ResourceNotFoundException` 404, `BadRequestException` 400, `AccessDeniedException` 403, `ConflictException` 409, `BusinessRuleException` 422), rendered by `GlobalExceptionHandler` as `{ error, message, timestamp, details }`.
- Repositories: native SQL for complex search; optional params as `(:param IS NULL OR column = :param)`; escape LIKE input with `QueryUtils.escapeLikeWildcards()`. Never load whole tables for stats (`findAll()`); use aggregate queries.
- JSON: Jackson 3 (`tools.jackson.*`; inject Spring's `JsonMapper`, exceptions are the unchecked `JacksonException`), with `spring.jackson.use-jackson2-defaults` so the wire format matches Jackson 2. Annotations stay `com.fasterxml.jackson.annotation.*`. Jackson 2 is on the classpath only for libraries (e.g. swagger-core); never use `com.fasterxml.jackson.databind` in our code.
- Logging: `@Slf4j`, `[Component] Action: context`.

## Messages and read state

- Every query that returns messages for a user filters BOTH deletion mechanisms: `MessageUserDeletion` ("delete for me") and `historyDeletedAtMessageId` ("clear history"). Forgetting one shows stale previews or messages.
- Read receipts are a per-user, per-room watermark `user_room_settings.last_read_message_id`; there is no per-message receipt table. Move it only with `UserRoomSettingsRepository.advanceLastRead` (atomic `GREATEST` upsert); the entity field is not insertable/updatable. `MessageService.applyReadState` derives `readBy`/`readCount`; real-time updates go out as `READ_WATERMARK`.
- Unread count = messages after `max(last_read_message_id, history_deleted_at_message_id)` (index `(room_id, id)`).

## WebSocket (STOMP)

- Room events: `convertAndSend("/topic/room." + roomId, WebSocketMessage)`; new per-room topics keep the `/topic/room.{id}` prefix. Per-user: `convertAndSendToUser(keycloakId, "/queue/<name>", ...)` (queues: `notifications`, `presence`, `calls`, `group-calls`, `group-call-invitations`, `errors`). Everyone: `/topic/settings` (`SETTINGS_UPDATED`).
- Wrap payloads in `WebSocketMessage` with a `MessageType`. Send after commit (`TransactionSynchronization.afterCommit`) when the recipient re-fetches.
- Actions that change only the requester's view (delete for me, clear history, pin, mute) go to all of that user's sessions via `convertAndSendToUser` (see `UserRoomSettingsService.broadcastRoomSettingsChange()`).
- `WebSocketAuthInterceptor`: CONNECT needs a valid JWT and an enabled user; SUBSCRIBE only `/user/queue/**`, `/topic/room.{id}[.suffix]` of rooms you are in, or `/topic/settings`; SEND only `/app/**`.
- SUBSCRIBE is authorized once, so any path that takes a user out of a room calls `WebSocketSessionRegistry.closeUserSessionsAfterCommit` for that user (see `RoomService.applyRemoveMember`, `leaveRoom`).

## Calls (1:1 and group)

- Both sides, the timeout jobs and LiveKit's `participant_left` webhook act on one call at the same moment. Every method that changes the state of a call or its participants loads the call with `findByIdForUpdate` (row lock) before any other call query, in `@Transactional(isolation = READ_COMMITTED)`. Lock first: a call already loaded without the lock fails the version check.
- Send call events after commit (`sendCallEventAfterCommit`, `GroupCallService.sendGroupCallEvent`).
- Leaving a group call twice succeeds: the client disconnects from LiveKit first, so the webhook can mark the user `LEFT` before the request arrives.

## Search (Meilisearch)

- `MessageSearchListener` writes `search_outbox` rows in the same transaction; `MessageSearchIndexer` drains it every 2 s. AUDIO is never indexed.
- Never return index hits without the DB re-check (`MessageRepository.findVisibleIdsForUser`: membership, delete-for-me, cleared history, deleted).
- Empty `MEILI_URL` or a Meilisearch failure → SQL `LIKE` fallback. Admin `POST /api/admin/search/reindex` rebuilds.

## Security

- Roles: `KONNEK_ADMIN` → `ROLE_ADMIN`, `KONNEK_MODERATOR` → `ROLE_MODERATOR`, `KONNEK_USER` → `ROLE_USER`. JWTs must have our realm `iss` and `azp` = Konnek client.
- BFF: HttpOnly AES-GCM encrypted session cookie (`DataEncryptor`, key id in the value: `enc:v2:{kid}:`, cookie `v2.{kid}.`); `CookieTokenFilter` injects the Bearer header. Encrypted columns use `EncryptedStringConverter`; add each new one to `KeyRotationService.ENCRYPTED_COLUMNS`.
- CSRF: `OriginCheckFilter` rejects writes whose Origin/Referer is not one of our apps (`RedirectUrlPolicy` = `FRONTEND_URL` + CORS origins); login/logout redirects go through `RedirectUrlPolicy.sanitize`.
- **Every read or write by room/message/poll/location id checks `roomMembershipService.isMember`** (Redis-cached, invalidated after commit by `RoomMembershipListener`). Never rely on the client only knowing its own ids.
- Other users' profiles go through `UserVisibilityService`. Never accept client-supplied storage URLs (avatars, covers) unless they match the caller's own upload key.
- `@RateLimit` is a Redis token bucket; `failClosed = true` on auth and upload endpoints.
- Administrative actions call `AuditService.record(...)` (append-only `audit_events`); never put secrets in `details`.
- Media: `/download` and `/thumbnail` redirect to presigned URLs when `S3_PUBLIC_ENDPOINT` is set; uploads via `/upload-url` + `/upload/complete` (size and quota re-checked on complete). Per-file limit = stricter of `maxFileUploadSizeMB` and the multipart limit (`413 FILE_TOO_LARGE`); `MediaService.requireWithinUploadLimit` also covers avatars and covers.
- `/api/admin/media/{id}/download|thumbnail` (ADMIN only) skip the membership check; `/download` is audited as `MEDIA_VIEWED` (de-duplicated per admin, file and purpose for 1 min).

## Configuration

- Secrets only from env vars (`${DB_PASSWORD:}`, empty default); never in `src/main/resources/application*.yml`.
- Admin-editable settings (`server_configuration`) are read through `SettingsService.getServerSettings()` (per-node snapshot, reloaded after 30 s); deployment-specific values (origins, broker settings) stay in `application.yml` / env vars.

## Redis keys

```
presence:{userId}          timestamp (TTL: timeout)
session:{userId}           Set<{nodeId}:{sessionId}> (counts only while presence:node:{nodeId} exists)
activity:{userId}          timestamp
user:contacts:{userId}     Set<contactId> (TTL 24 h)
room:members:{roomId}      Set<userId>, "-" = empty (TTL 5 min)
upload:pending:{storageKey} Hash (TTL 15 min)
audit:media-viewed:{keycloakId}:{mediaId}:{purpose}  (TTL 1 min)
ratelimit:{key or Class:method}:{keycloakId or client IP}
ratelimit:summary:manual:hour:{keycloakId} / ratelimit:summary:manual:day:{keycloakId}
summary:lock:{roomId}      job lock per room (TTL: 2 × read timeout + 60 s)
summary:queued:{roomId}    a job is queued (TTL 30 min)
summary:manual-queued      count of queued manual jobs (TTL 30 min)
summary:circuit            circuit breaker open (TTL 5 min)
summary:failures           consecutive LLM failures across rooms (TTL 15 min)
```
