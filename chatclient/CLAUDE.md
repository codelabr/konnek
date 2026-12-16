# Konnek Web Chat Client

End-user chat SPA at `/webchat/` (Vite base): React 19, TypeScript, Tailwind CSS 4, Zustand, React Query, STOMP over WebSocket, LiveKit, Leaflet, i18next: English (default), Spanish, Vietnamese; the list and its Intl/date-fns locales live in `LANGUAGES` (`src/i18n/index.ts`), mirrored by the backend `SupportedLanguages`.

## Build and check

- `npm run build` and `npm run lint` (0 errors; only the known `exhaustive-deps` warning backlog may remain). Install with `npm ci`: `.npmrc` sets `legacy-peer-deps` because `@emoji-mart/react` declares a React ≤18 peer.
- Dev server: Vite on 5173, proxies `/api` to `http://localhost:8086`.
- End-to-end tests: `e2e/` (own Playwright project, runs against the Docker stack; needs `E2E_USERNAME` / `E2E_PASSWORD` of a seed user). They rely on `data-testid="message-input"`, `"file-input"`, `"image-input"`, `[data-message-id]` on bubbles and `[data-index]` rows in the room list: keep them when refactoring; prefer roles/test ids over translated text.

## Structure rules

- Single route; navigation is Zustand state (`uiStore`, `chatStore`). Feature components live in their domain folder under `components/`, shared primitives in `components/common/`.
- No `@/` alias (relative imports); `clsx` for class names (there is no `cn()`).
- Types live in `types/`, re-exported from `types/index.ts`. They are written by hand to match the backend DTOs. Message `content` is `MessageContent` (`types/message.ts`), the single sanctioned loose type.
- Brand colour: the `brand-*` utilities (Konnek blue, `@theme` in `src/index.css`; `brand-600` is the primary action colour). Never use `indigo-*` for brand UI. Violet marks channels and emerald marks groups; teal is for presence.
- Tailwind v4: `tailwind.config.js` is not loaded; theme changes go in CSS. No CSS Modules or styled-components. Scrollbars use the hover-to-show pattern (`.scrollbar-hover-container` + `.is-hovering`); modals animate from the click origin in `uiStore.dialogOrigin`.
- Public assets are relative to the Vite base: use `soundUrl()` (`utils/soundUrl.ts`), never `'/sounds/...'`.
- Map tiles come from `VITE_MAP_TILE_URL` / `VITE_MAP_TILE_ATTRIBUTION` (`utils/mapTiles.ts`; default `tile.openstreetmap.org`).

## Real-time

- STOMP over a plain WebSocket to `/ws/websocket` (`services/websocketService.ts`, singleton: subscriptions, reconnect with backoff). Never add `sockjs-client`: it registers an `unload` listener that Chrome's Permissions Policy blocks. The backend has no Socket.IO.
- STOMP heartbeats tick from a Web Worker (`TickerStrategy.Worker`) so background tabs are not dropped by RabbitMQ.
- Offline sends queue in `usePendingMessagesStore` and retry on reconnect; errors from `/user/queue/errors` mark the message failed, and a 4xx is never retried.
- Contacts' presence is reloaded on every (re)connect; incoming and active calls are re-checked on connect. Missed broadcasts are not replayed: anything that shows server state reloads it in `websocketService.onReconnect` (the room list in `useRooms`, the open room's latest page in `useMessages`).
- Enforce server limits everywhere text or files are produced: `maxMessageLength` (composer incl. edits, forward) and the effective upload limit (`utils/fileValidation.ts`). Server settings come from `useSettingsStore` (read via `utils/serverSettings.ts`).
- Room summaries: `ROOM_SUMMARY_UPDATED` carries ids only; `useWebSocket` updates the room's `summariesDisabled` and fires the `room-summary-updated` window event, and `useRoomSummaries` reloads the panel on it and on reconnect. Summary text is plain text from an LLM: render it as text, never as markdown or HTML.
- Uploads go through `mediaApi.uploadFile` only (presigned flow with multipart fallback); never post to `/api/media/upload` directly.

## Auth

- BFF: HttpOnly `KONNEK_SESSION` cookie, `withCredentials: true`, no token in JS; 401 → login redirect; session refresh every 4 minutes.
- Change password: Keycloak's page via `GET /api/auth/change-password` (UPDATE_PASSWORD action; `authService.changePassword`), never a password form in the app. Keycloak returns through the callback with `?passwordChange=success|cancelled|error`, which `App.tsx` turns into a toast and removes from the URL.
- No logout beacon on page unload: closing one tab must not mark the user offline everywhere. Offline comes from the socket close (backend grace period) or the heartbeat timeout; `POST /api/users/logout` is sent only on explicit logout.

## Bundle size

- Never import statically from main-chunk code: `livekit-client` (via `services/livekitLoader.ts`; type-only imports are fine), `jssip` (inside `sipService.initialize()`), `pdfjs-dist`, `xlsx`, `mammoth`, `jszip` (dynamic `import()` in previews), `leaflet`/`react-leaflet` (only in lazy location components), `emoji-mart`, `react-markdown`. Do not import from the `components/location` barrel: it re-exports leaflet modules.
- App-level dialogs are `React.lazy` + `MountWhenOpened`; `App.tsx` prefetches them when idle (`utils/prefetch.ts`).
- The room list is virtualized (`VirtualRoomList`); the message list is intentionally not (scroll anchoring, bottom pinning, scroll-to-message and read tracking need real DOM).

## Third-party content

- Never load third-party scripts into the app origin. Embeds use the provider's iframe page with `sandbox` (`XEmbed`, `FacebookEmbed`); `postMessage` handlers check both `event.origin` and `event.source`.
- The service worker (`public/sw.js`) handles same-origin requests only: a `fetch()` inside it is checked against its own CSP, so intercepting cross-origin requests (map tiles) breaks them.

## Lint conventions

- Never call `setState` synchronously in an effect body (`react-hooks/set-state-in-effect`). Instead:
  - derive values during render;
  - adjust state during render on a transition: `const [prev, setPrev] = useState(x); if (prev !== x) { setPrev(x); ... }`;
  - use event handlers for user-triggered work;
  - fetch inside the effect with a `cancelled` flag and set state only in the async callback;
  - pass one-off events to a child through an imperative handle (see `MessageComposerHandle`), never "event prop + effect + reset";
  - use a lazy `useState` initializer for values read once at mount.
- Never `any`: caught errors are `unknown`; read them with `getHttpStatus` / `getServerErrorMessage` / `getErrorMessage` (`utils/apiError.ts`). Unused bindings start with `_`; an unused caught error is `catch {`.
- A `.tsx` file exports components only (Fast Refresh): context + `useX` hook go in a sibling `*ContextValue.ts`, helpers in `utils/`.
- Custom `window` events are declared in `types/windowEvents.ts`; missing DOM APIs in `types/*.ts` `declare global` blocks.
- Hooks are never called after an early `return`. "Latest ref" assignments (`ref.current = value`) go inside `useEffect`, never in render; to use a DOM node during render, keep it in state via a callback ref.
- Effects that create long-lived observers or listeners never list callback props as dependencies (recreating the observer drops its observations and pending timers). Use the latest-ref pattern:

```typescript
const onCallbackRef = useRef(onCallback);
useEffect(() => { onCallbackRef.current = onCallback; });

useEffect(() => {
  const observer = new IntersectionObserver((entries) => onCallbackRef.current(entries), { threshold });
  return () => observer.disconnect();
}, [threshold]);
```
