# Konnek Admin Portal

Admin SPA at `/`: React 19, TypeScript, Tailwind CSS 4 (`@theme` in `index.css`, no `tailwind.config.ts`), Zustand, React Query, React Router 7. Requires `KONNEK_ADMIN` or `KONNEK_MODERATOR`; the Settings route requires `KONNEK_ADMIN`.

## Build and check

- `npm run build` and `npm run lint` (0 errors). Install with `npm ci --legacy-peer-deps`.
- Dev server: Vite on 5173, proxies `/api` to the backend. `VITE_API_BASE_URL` empty = same origin (the Docker stack); the local `.env` sets `http://localhost:8086` for `npm run dev`.

## Conventions

- Named function components; pages in `pages/`, feature components in `components/{feature}/`, shared UI in `components/common/` (`Button`, `Input`, `DraggableDialog` with `.Header/.Body/.Footer`, `PaginationBar`, `HorizontalScroller`, `Toast`…). Class names through `cn()` (`utils/cn.ts`); path alias `@/` → `src/`.
- Look: Microsoft Fluent (primary `#0078d4`, Segoe UI, `shadow-elevation-*`, `duration-150`). Icons: Lucide first, Fluent UI icons where a Fluent glyph is needed.
- Types live in `types/index.ts`, written by hand to match the backend DTOs. When the UI must list every value of a union, declare a `const` array and derive the union (`AUDIT_ACTIONS` → `AuditAction`).
- Services: plain objects on the shared `apiClient` (`services/api.ts`), named `{entity}Service`. Interceptors: 401 → login, 403 → `/account-disabled`.

## Server state

- Only `authStore` is client state (`hasRole()`, `hasAnyRole()`, `getHighestRole()`; ADMIN > MODERATOR > USER). Everything else is React Query through one hook per entity (`useUsers`, `useRooms`, `useMedia`, …).
- Query keys start with the entity, e.g. `['rooms', 'list', params]`, `['rooms', 'detail', id]`, so prefix invalidation works. Mutations invalidate related keys; actions the server audits also invalidate `AUDIT_LOG_KEY` (`hooks/useAuditLog`).
- Lists (Users, Rooms, Media Library, Audit Log) are filtered and paginated on the server (`PageResponse<T>`, 0-based `page`): debounce search with `useDebounce`, reset the page with `useResettablePage`, use `placeholderData: keepPreviousData`. Never filter a list client-side.
- Dashboard refetches every 30 s. Analytics uses one key per resolved range (`{ from, to, tz }`, presets rounded to the minute), `staleTime` 60 s.
- `useHeartbeat` sends a 60 s presence ping; the portal has no realtime socket.

## Auth and access

- BFF cookie (`KONNEK_SESSION`, `withCredentials: true`), no manual token handling; session refresh every 4 minutes; logout clears the store, then Keycloak SSO logout.
- `/account-disabled` renders outside the authenticated app (no session check, login redirect or heartbeat). If `/api/users/me` fails with anything other than 401/403, `App` shows a retry screen.
- ADMIN-only UI inside shared pages: room delete, opening media files, the SIP extension in `EditUserModal`, the Settings entry in `UserMenu`. The backend enforces the same rules.
- Every page shows loading (spinner + text), error (message + retry) and empty (icon + message + action) states.
