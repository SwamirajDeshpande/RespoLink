# ResponLink: System Architecture

ResponLink is an academic prototype of an emergency service coordination and smart routing platform. A person asks for help (medical, fire, police, roadside, hospital or blood bank). The platform finds verified providers, ranks them by **road travel time computed with Dijkstra's algorithm**, offers the request to one provider at a time, and then tracks the responding unit live.

> ResponLink is not connected to any official dispatch service. Every organisation in the demo data is fictional (see [database-design.md](database-design.md#5-seed-data)).

Related documents: [database-design.md](database-design.md) · [api-documentation.md](api-documentation.md) · [performance-results.md](performance-results.md)

---

## 1. System context

```mermaid
flowchart LR
  subgraph Devices["Browser clients (same Wi-Fi)"]
    L["Laptop browser<br/>tabs: user / provider / admin"]
    P["Phone browser<br/>(GPS needs HTTPS)"]
  end

  subgraph Laptop["Developer laptop"]
    V["Vite dev server :5173<br/>0.0.0.0, optional HTTPS<br/>serves React SPA"]
    B["Express 5 + Socket.IO :4000<br/>0.0.0.0"]
    DB[("SQLite file<br/>backend/data/responlink.sqlite<br/>node:sqlite DatabaseSync")]
    RN["data/road-network/pune-central.json<br/>(OSM extract, imported once)"]
  end

  EXT1["Nominatim (optional)<br/>address search"]
  EXT2["Mapbox Directions (optional)<br/>ETA comparison only"]
  TILES["OSM map tiles"]

  L -- "HTTP(S): SPA, /api, /socket.io" --> V
  P -- "HTTP(S): SPA, /api, /socket.io" --> V
  V -- "proxy /api (HTTP)" --> B
  V -- "proxy /socket.io (WebSocket)" --> B
  B --> DB
  RN -. "first start: import" .-> DB
  B -. "server-side, cached, 1 req/s" .-> EXT1
  B -. "server-side, MAPBOX_TOKEN" .-> EXT2
  L -.-> TILES
  P -.-> TILES
```

* Browsers only talk to the **Vite dev server**. All API and socket URLs in the frontend are relative (`/api`, `/socket.io`). Vite proxies them to the backend ([vite.config.ts](../frontend/vite.config.ts)), so the same build works on `localhost`, on a LAN IP from a phone, and over HTTPS. The proxy target is `API_PROXY_TARGET` (default `http://localhost:4000`).
* The backend is one Node.js process (Node ≥ 22.13). It runs Express for REST, Socket.IO for real-time events, and SQLite through the built-in `node:sqlite` `DatabaseSync`, so there is no native build step ([database.ts](../backend/src/db/database.ts)).
* The road graph is loaded into memory at startup. Dijkstra runs in process, with no external routing service.
* External services are optional and called **only from the server**: Nominatim for address search ([metaRoutes.ts](../backend/src/modules/meta/metaRoutes.ts)) and Mapbox for an independent ETA comparison ([mapboxComparison.ts](../backend/src/integrations/traffic/mapboxComparison.ts)). Mapbox results are never fed into Dijkstra.

### Technology summary

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router, Leaflet / react-leaflet, axios, socket.io-client, sonner (toasts), lucide-react |
| Backend | Node.js ≥ 22.13, Express 5, Socket.IO 4, zod 4 (validation), jsonwebtoken, bcryptjs, helmet, cors, cookie-parser, express-rate-limit, dotenv, tsx (runs TypeScript directly) |
| Database | SQLite (WAL mode) through `node:sqlite` |
| Tests | Vitest (backend: supertest + socket.io-client; frontend: Testing Library + jsdom) |

---

## 2. Backend structure

```
backend/src/
├── server.ts            HTTP server: bootstrap → createApp → Socket.IO → listen
├── bootstrap.ts         DB, road graph, demo seed, traffic, session/timer recovery
├── app.ts               Express app: helmet, CORS, JSON, cookies, rate limit, routers, error handler
├── config.ts            All environment-driven settings and modes
├── algorithms/          Pure algorithms (no Express, no DB)
├── services/            Cross-cutting domain services
├── modules/<feature>/   Routes (HTTP) + feature services
├── middleware/          auth, validation, rate limits, error handling
├── sockets/             Socket.IO server and the realtime publisher
├── integrations/traffic Simulated traffic model and optional Mapbox comparison
├── db/                  Data-access layer, migrations, seed
├── types/               Express request augmentation (req.user, req.valid)
└── utils/http.ts        AppError, ok() envelope, async handler wrapper
```

### Layering

```mermaid
flowchart TB
  R["modules/*/…Routes.ts<br/>(Express routers: validate → authorise → call service → ok())"]
  S["modules/requests/requestService · matching/matchingService · tracking/trackingService · auth/authService"]
  X["services/ routingEngine · trafficService · notifications · audit · events"]
  A["algorithms/ dijkstra · minHeap · scc · geo"]
  M["modules/matching/matching.ts (pure ranking)"]
  I["integrations/traffic/ simulatedTraffic · mapboxComparison"]
  D["db/database.ts (Database wrapper over DatabaseSync)"]
  RT["sockets/realtime.ts (publisher)"]
  MW["middleware/ auth · validate · rateLimit · errorHandler"]

  MW --> R
  R --> S
  S --> X
  S --> M
  S --> RT
  X --> A
  X --> I
  S --> D
  X --> D
  R --> D
```

| Folder | Responsibility | Key files |
|---|---|---|
| [`algorithms/`](../backend/src/algorithms) | Framework-free graph algorithms. `WeightedGraph` + `shortestPath` (Dijkstra with a binary min-heap and lazy deletion), Kosaraju SCC, haversine geodesy. | [dijkstra.ts](../backend/src/algorithms/dijkstra.ts), [minHeap.ts](../backend/src/algorithms/minHeap.ts), [scc.ts](../backend/src/algorithms/scc.ts), [geo.ts](../backend/src/algorithms/geo.ts) |
| [`services/`](../backend/src/services) | `routingEngine` loads `road_nodes`/`road_edges` into an adjacency list, snaps points to the nearest node of the largest SCC (grid index), runs Dijkstra and returns real OSM geometry. `trafficService` manages traffic snapshots and applies per-edge speed factors. `notifications` persists notifications and pushes them live. `audit` writes the append-only audit log. `events` is an in-process typed `EventEmitter`. | [routingEngine.ts](../backend/src/services/routingEngine.ts), [trafficService.ts](../backend/src/services/trafficService.ts), [notifications.ts](../backend/src/services/notifications.ts), [audit.ts](../backend/src/services/audit.ts), [events.ts](../backend/src/services/events.ts) |
| [`modules/*`](../backend/src/modules) | One folder per feature: `auth`, `users`, `services` (public catalogue), `providers`, `facilities`, `units`, `requests`, `routes`, `matching`, `tracking`, `admin`, `meta`. `*Routes.ts` files are thin routers; the heavier logic lives in `requestService.ts`, `matchingService.ts` / `matching.ts`, `trackingService.ts` and `authService.ts`. | [requestService.ts](../backend/src/modules/requests/requestService.ts), [matchingService.ts](../backend/src/modules/matching/matchingService.ts), [matching.ts](../backend/src/modules/matching/matching.ts), [trackingService.ts](../backend/src/modules/tracking/trackingService.ts) |
| [`middleware/`](../backend/src/middleware) | `optionalAuth`, `requireAuth`, `requireRole`, `requireStaff`, `requireVerifiedOrg`; zod `validate()` (stores parsed data on `req.valid`); three rate limiters; the 404 handler and central error handler. | [auth.ts](../backend/src/middleware/auth.ts), [validate.ts](../backend/src/middleware/validate.ts), [rateLimit.ts](../backend/src/middleware/rateLimit.ts), [errorHandler.ts](../backend/src/middleware/errorHandler.ts) |
| [`sockets/`](../backend/src/sockets) | Socket.IO server (handshake auth, rooms, `request:subscribe`) and `realtime`, a transport-agnostic publisher that services call (`toUser`, `toOrg`, `toRequest`, `toAdmins`). | [index.ts](../backend/src/sockets/index.ts), [realtime.ts](../backend/src/sockets/realtime.ts) |
| [`integrations/traffic/`](../backend/src/integrations/traffic) | Deterministic simulated traffic: per-edge factor f ∈ [0.15, 1] from preset, seed, jitter and hotspots. Optional Mapbox `driving-traffic` ETA used only for comparison. | [simulatedTraffic.ts](../backend/src/integrations/traffic/simulatedTraffic.ts), [mapboxComparison.ts](../backend/src/integrations/traffic/mapboxComparison.ts) |
| [`db/`](../backend/src/db) | `Database` wrapper (cached prepared statements, nested transactions via savepoints, migrations), schema, demo seed. | [database.ts](../backend/src/db/database.ts), [schema.ts](../backend/src/db/schema.ts), [seed.ts](../backend/src/db/seed.ts) |

**Dependency rule.** `algorithms/` and `modules/matching/matching.ts` import nothing from Express or the database, so they can be unit-tested on their own. Services publish events through `sockets/realtime.ts` and never touch Socket.IO directly. When no server is attached (unit tests), emits are recorded in memory instead. Cycles between traffic, tracking and requests are avoided with in-process domain events (`traffic:changed`, `unit:moving`, `unit:arrived`).

---

## 3. Frontend structure

```
frontend/src/
├── main.tsx, App.tsx       Router, lazy-loaded pages, RequireRole guard, Toaster
├── context/AppContext.tsx  Current user, app config, categories, login/register/logout
├── services/api.ts         axios client, per-tab session, token refresh, guest tokens
├── services/socket.ts      One Socket.IO connection per tab, rebuilt on token change
├── hooks/                  useSocket (events, rooms, connection), useGeolocation, useNow
├── layouts/AppShell.tsx    Header/navigation, notification feed, connection indicator
├── pages/                  Landing, auth, emergency, provider, admin, profile
├── components/             ui.tsx primitives, map/MapView.tsx (Leaflet), RequestTimeline
├── types/index.ts          Shared API types
└── utils/format.ts         Formatting helpers (durations, distances, times)
```

| Route | Page | Access |
|---|---|---|
| `/` | [LandingPage](../frontend/src/pages/LandingPage.tsx) | public |
| `/login`, `/register` | [LoginPage](../frontend/src/pages/auth/LoginPage.tsx), [RegisterPage](../frontend/src/pages/auth/RegisterPage.tsx) | public |
| `/emergency` | [EmergencyPage](../frontend/src/pages/emergency/EmergencyPage.tsx): pick category, location, ranked providers, send request | public (guest or USER) |
| `/requests/:id` | [RequestTrackingPage](../frontend/src/pages/emergency/RequestTrackingPage.tsx): live status, map, ETA, timeline, cancel | owner (account or guest token), assigned provider, admin |
| `/my-requests` | [MyRequestsPage](../frontend/src/pages/emergency/MyRequestsPage.tsx) | USER |
| `/provider/register` | [ProviderRegisterPage](../frontend/src/pages/provider/ProviderRegisterPage.tsx) | public |
| `/provider` | [ProviderDashboard](../frontend/src/pages/provider/ProviderDashboard.tsx) with [LiveOperations](../frontend/src/pages/provider/LiveOperations.tsx) and [ProviderPanels](../frontend/src/pages/provider/ProviderPanels.tsx) | PROVIDER |
| `/admin` | [AdminDashboard](../frontend/src/pages/admin/AdminDashboard.tsx) | ADMIN |
| `/profile` | [ProfilePage](../frontend/src/pages/ProfilePage.tsx) | any signed-in role |

* **[AppContext.tsx](../frontend/src/context/AppContext.tsx)** loads `/api/meta/config` and `/api/services/categories` on startup, revalidates the stored user with `/api/auth/me`, and exposes `login`, `register`, `adoptSession` (used after provider registration), `logout`, and `homeFor(user)` (ADMIN → `/admin`, PROVIDER → `/provider`, USER → `/emergency`). `RequireRole` in [App.tsx](../frontend/src/App.tsx) is a UX guard only. Every rule is enforced again by the backend.
* **[api.ts](../frontend/src/services/api.ts)** creates an axios instance with `baseURL: '/api'`, `withCredentials: true` and a 20 s timeout. A request interceptor adds `Authorization: Bearer <accessToken>`. A response interceptor catches a 401 (except on `/auth/*`), runs **one shared** `refreshSession()` call (`POST /api/auth/refresh` with the refresh token in the body), then retries the request once. `get`/`post`/`put` unwrap the `{ success, data }` envelope. `errorMessage()` formats API errors, including zod details. Guest request tokens are kept in `localStorage` (`responlink.guestTokens`) so a guest can reopen the tracking page.
* **[socket.ts](../frontend/src/services/socket.ts)** keeps one connection per tab (`io({ path: '/socket.io', auth: { token } })`). It rebuilds the connection whenever the access token changes. On a `connect_error` of `UNAUTHORIZED` it triggers a token refresh.
* **[hooks/useSocket.ts](../frontend/src/hooks/useSocket.ts)**: `useSocketEvent` keeps handlers attached across socket rebuilds. `useConnectionStatus` drives the live indicator. `useRequestRoom` emits `request:subscribe` on every (re)connect and applies the full request view returned in the ack, so a device that was offline catches up to the latest persisted state.
* **[hooks/useGeolocation.ts](../frontend/src/hooks/useGeolocation.ts)**: `useCurrentPosition` gets a one-shot fix, only after the user presses the button. `useWatchPosition` is the continuous driver GPS, started and stopped explicitly by the driver. Both explain to the user when the page is not a secure context.

---

## 4. Startup sequence

[server.ts](../backend/src/server.ts) calls `bootstrap()` ([bootstrap.ts](../backend/src/bootstrap.ts)), then `createApp()`, wraps it in `http.createServer`, attaches Socket.IO, and listens on `HOST:PORT` (default `0.0.0.0:4000`). It also prints the local and LAN health URLs.

```mermaid
sequenceDiagram
  autonumber
  participant S as server.ts
  participant B as bootstrap()
  participant DB as db/database.ts
  participant RE as routingEngine
  participant SD as seed.ts
  participant TS as trafficService
  participant TR as trackingService
  participant RQ as requestService

  S->>B: await bootstrap()
  B->>DB: getDb() → open SQLite (FK on, WAL) → migrate()
  alt road_nodes is empty
    B->>RE: importRoadNetworkFile(db) (ROAD_NETWORK_FILE)
  end
  B->>RE: load(db): adjacency list, grid index, largest SCC
  alt APP_MODE=demo and users is empty
    B->>SD: seedDemoData(db)
  end
  B->>TS: loadActiveTraffic(): apply active snapshot's edge factors
  B->>TR: resumeActiveSessions(): rebuild tracking for ACTIVE unit assignments
  B->>RQ: restoreOfferTimers(): re-arm (or immediately fire) PENDING offer expiries
  S->>S: createApp(), http.createServer, createSocketServer, listen(HOST, PORT)
```

The last two steps make the system **restart-safe**. Offer deadlines live in the database (`request_offers.expires_at`), so an offer that expired while the server was down is expired at once (delay clamped to 0). An active assignment gets a fresh route (`trigger = 'SERVER_RESTART'`) from the unit's last stored position.

---

## 5. Request lifecycle

States ([requestService.ts](../backend/src/modules/requests/requestService.ts)):

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> OFFERED: offerNext() finds an eligible candidate
  CREATED --> NO_PROVIDER: no candidates
  OFFERED --> OFFERED: reject / expire → next candidate
  OFFERED --> NO_PROVIDER: candidates exhausted
  OFFERED --> ACCEPTED: atomic accept
  ACCEPTED --> EN_ROUTE: unit moves (auto) or manual
  ACCEPTED --> ARRIVED
  EN_ROUTE --> ARRIVED: within ARRIVAL_THRESHOLD_M (auto) or manual
  ARRIVED --> TRANSPORTING: categories with needsDestination
  ARRIVED --> COMPLETED
  TRANSPORTING --> COMPLETED
  CREATED --> CANCELLED
  OFFERED --> CANCELLED
  ACCEPTED --> CANCELLED
  EN_ROUTE --> CANCELLED
  ARRIVED --> CANCELLED
  COMPLETED --> [*]
  CANCELLED --> [*]
  NO_PROVIDER --> [*]
```

Allowed manual transitions (`PUT /api/requests/:id/status`):

| Assignment kind | From → allowed next |
|---|---|
| Unit (vehicle) | `ACCEPTED → EN_ROUTE, ARRIVED`; `EN_ROUTE → ARRIVED`; `ARRIVED → TRANSPORTING, COMPLETED`; `TRANSPORTING → COMPLETED` |
| Facility | `ACCEPTED → ARRIVED, COMPLETED`; `ARRIVED → COMPLETED` |

`TRANSPORTING` is allowed only when the category has `needsDestination` (MEDICAL, AMBULANCE). A request cannot be cancelled while `TRANSPORTING`.

### End-to-end sequence

```mermaid
sequenceDiagram
  autonumber
  actor U as Requester (user or guest)
  participant API as Express /api/requests
  participant RS as requestService
  participant MS as matchingService + Dijkstra
  participant DB as SQLite
  participant RT as realtime (Socket.IO)
  actor P as Provider staff (org room)
  participant TR as trackingService

  U->>API: POST /api/requests {categoryCode, location, ...}
  API->>RS: createRequest()
  RS->>MS: matchProviders(): VERIFIED orgs only, filter, Dijkstra ETA per candidate, rank
  MS-->>RS: ranked candidates
  RS->>DB: INSERT emergency_requests (status CREATED, top MAX_OFFER_ROUNDS candidates in candidates_json)
  RS->>RS: offerNext()
  RS->>DB: tx: INSERT request_offers (PENDING, expires_at = now + OFFER_TIMEOUT_SECONDS), status → OFFERED
  RS->>RT: org:{id} ← offer:new (incident + route preview), then notifications
  API-->>U: 201 {request, guestToken, match}
  U->>RT: request:subscribe {requestId, guestToken}

  alt provider rejects, or timer fires
    P->>API: POST /api/requests/:id/reject
    RS->>DB: offer → REJECTED / EXPIRED
    RS->>RT: org ← offer:closed, then org sockets evicted from request room
    RS->>RS: offerNext(): next still-eligible candidate, or NO_PROVIDER
  end

  P->>API: POST /api/requests/:id/accept
  API->>RS: acceptOffer()
  RS->>DB: BEGIN IMMEDIATE: check offer PENDING and not past expires_at, request OFFERED, unit AVAILABLE
  RS->>DB: UPDATE request_offers SET ACCEPTED WHERE id=? AND status='PENDING' (must change 1 row)
  RS->>DB: INSERT service_assignments (UNIQUE request_id and offer_id, partial UNIQUE on active unit)
  RS->>DB: unit → DISPATCHED, request → ACCEPTED, then COMMIT
  RS->>MS: medical: rankDestinationHospitals() → destination_facility_id
  RS->>RT: org ← offer:closed, unit:updated, then request/user/org/admin ← request:updated
  RS->>TR: startTracking(): Dijkstra unit → incident, record route_calculations

  loop each location fix (driver GPS PUT /units/:id/location or demo simulator)
    TR->>DB: UPDATE emergency_units position, then INSERT vehicle_locations
    TR->>TR: project onto route → remaining distance + ETA, then reroute if off route > ROUTE_DEVIATION_THRESHOLD_M
    TR->>RT: request:{id} + org:{id} ← tracking:update
    TR-->>RS: unit:moving → ACCEPTED becomes EN_ROUTE (auto)
    TR-->>RS: unit:arrived (≤ ARRIVAL_THRESHOLD_M) → ARRIVED (auto)
  end

  opt medical transport
    P->>API: PUT /api/requests/:id/status {TRANSPORTING}
    RS->>TR: startTracking(): Dijkstra incident → destination hospital
  end
  P->>API: PUT /api/requests/:id/status {COMPLETED}
  RS->>DB: tx: request COMPLETED, assignment COMPLETED, unit AVAILABLE
  RS->>TR: stopTracking()
  RS->>RT: request:updated, unit:updated
```

Key points:

* **Matching** ([matching.ts](../backend/src/modules/matching/matching.ts)) filters out candidates that are unverified, unavailable, missing a required capability, specialty or resource, outside the coverage area, or unreachable. It then ranks by **Dijkstra travel time**, with ties broken by road distance and then capability match. The closest-in-a-straight-line candidate is never preferred only for being closest, and the response explains why when it is not recommended. For a unit category the route runs from the vehicle's current position to the incident. For a facility category it runs from the person to the facility.
* **Sequential offers.** Exactly one PENDING offer per request. The partial unique index `uq_offer_one_pending` guarantees this. Before each offer, `candidateStillEligible()` re-checks that the org is still VERIFIED and AVAILABLE, and that the unit is AVAILABLE with no active assignment (or the facility is OPEN). If the requester chose a provider (`preferredKey`), that candidate moves to the front.
* **Timeout.** An in-memory `setTimeout` per offer calls `expireOffer()`. The deadline is also stored in the database and re-armed on restart. An accept that arrives after `expires_at` is answered with `410 OFFER_EXPIRED`, and the request moves on.
* **Atomic accept.** The checks, the conditional `UPDATE … WHERE status = 'PENDING'` and the assignment insert all run in one `BEGIN IMMEDIATE` transaction. The unique constraints on `service_assignments` (`request_id`, `offer_id`, and the partial index on active `unit_id`) are a second line of defence. A UNIQUE violation is turned into `409 CONFLICT`.
* **Automatic transitions** come from tracking through domain events. They are recorded in the timeline with the suffix "(detected automatically from location)".
* **Cancellation** (owner or admin) withdraws a pending offer, cancels an active assignment, frees the unit, stops tracking and notifies the provider staff.

---

## 6. Real-time design

Server: [sockets/index.ts](../backend/src/sockets/index.ts). Publisher: [sockets/realtime.ts](../backend/src/sockets/realtime.ts).

### Handshake and rooms

* The client sends `auth: { token }` (JWT access token) and/or `auth: { guestToken }`. An invalid or expired token, or a suspended or deleted user, rejects the connection with the error message `UNAUTHORIZED`. Without a token the socket connects anonymously (guests).
* On connection the server **automatically** joins:

| Room | Joined when | Used for |
|---|---|---|
| `user:{id}` | any authenticated socket | `notification`, `request:updated` for the user's own requests |
| `org:{id}` | user is provider staff | `offer:new`, `offer:closed`, `unit:updated`, `unit:location`, `tracking:update`, `facility:updated`, `org:updated`, `request:updated` for assigned requests |
| `admin` | role ADMIN | `admin:activity`, `request:updated`, `traffic:updated` |
| `request:{id}` | only through `request:subscribe` after an access check | `request:updated`, `tracking:update` |

* **`request:subscribe`** `{ requestId, guestToken? }` reloads the user from the database, so suspensions apply. It then runs the same `resolveAccess()` as `GET /api/requests/:id`: admin, owner (account or matching guest token hash), or a provider org with a PENDING or ACCEPTED offer for that request. On success the socket joins `request:{id}` and the ack returns the full request view. When an offer is rejected or expires, `evictOrgFromRequest()` removes that org's sockets from the request room.
* **Notify-then-fetch.** `request:updated` carries only a summary (`requestId, publicCode, status, updatedAt, category`). Clients re-fetch `GET /api/requests/:id` with their own permissions. Room payloads therefore never leak fields a member is not allowed to see. `tracking:update` is the exception: it carries the full live position, ETA and remaining route, because it goes only to the request room and the assigned org.

### Events

Server → client (complete list, from `realtime.to*` calls across `backend/src`; payloads in [api-documentation.md](api-documentation.md#13-socketio-events)):

| Event | Rooms | Emitted by |
|---|---|---|
| `notification` | `user:{id}` | [notifications.ts](../backend/src/services/notifications.ts) |
| `request:updated` | `request:{id}`, `user:{owner}`, `org:{assigned}`, `admin` | `broadcastRequest()` in [requestService.ts](../backend/src/modules/requests/requestService.ts) |
| `offer:new` | `org:{id}` | `offerNext()` |
| `offer:closed` | `org:{id}` | expire, accept, reject, cancel |
| `tracking:update` | `request:{id}`, `org:{id}` | [trackingService.ts](../backend/src/modules/tracking/trackingService.ts) |
| `unit:location` | `org:{id}`, `admin` | `handleLocation()` |
| `unit:updated` | `org:{id}` | [unitRoutes.ts](../backend/src/modules/units/unitRoutes.ts), accept/complete/cancel |
| `facility:updated` | `org:{id}` | [facilityRoutes.ts](../backend/src/modules/facilities/facilityRoutes.ts) |
| `org:updated` | `org:{id}` | availability change, admin verification decisions |
| `admin:activity` | `admin` | provider registered, availability changed, verification decisions, request created |
| `traffic:updated` | `admin` | new traffic snapshot |

Client → server: `request:subscribe`, `request:unsubscribe`, `ping:latency` (latency probe, acked with `{ sentAt, serverAt }`).

Socket.IO is configured with `pingInterval` 10 s and `pingTimeout` 8 s. The same CORS origin check as the REST API applies. Notifications are persisted (`notifications` table) before they are pushed, so a reconnecting client can load missed ones with `GET /api/users/notifications`.

---

## 7. Authentication and authorisation

Implementation: [authService.ts](../backend/src/modules/auth/authService.ts), [authRoutes.ts](../backend/src/modules/auth/authRoutes.ts), [middleware/auth.ts](../backend/src/middleware/auth.ts).

| Item | Design |
|---|---|
| Passwords | bcrypt (`BCRYPT_ROUNDS`, default 10). At least 8 characters with a letter and a digit. Login always runs bcrypt, even for unknown emails, to keep timing similar. |
| Access token | JWT HS256, `sub` = user id, `role`, issuer `responlink`, lifetime `ACCESS_TOKEN_TTL_SECONDS` (default **900 s = 15 min**). Sent as `Authorization: Bearer`. |
| Refresh token | 48 random bytes (base64url). **Only its SHA-256 hash is stored** (`refresh_tokens.token_hash`). Lifetime `REFRESH_TOKEN_TTL_DAYS` (default 7). **Rotated** on every refresh: the presented token is revoked and a new one is issued in the same transaction. |
| Delivery | Login, register, provider register and refresh return `{ user, accessToken, refreshToken, expiresIn }` in the **body** **and** set the refresh token as cookie `rl_refresh` (`HttpOnly`, `SameSite=Lax`, `Path=/api/auth`, `Secure` only when `NODE_ENV=production`). `/refresh` and `/logout` accept the token from the body first, then from the cookie. |
| Revocation | Logout revokes the presented token. A password change, or an admin suspending the user, revokes all of the user's refresh tokens. |
| Per-request checks | `requireAuth` **re-loads the user from the database** on every request, so a suspension takes effect immediately (403) even with a valid JWT. `requireRole`, `requireStaff(...staffRoles)` and `requireVerifiedOrg` (operational actions need an admin-verified organisation) build on it. Ownership checks (own facility, own unit, driver's own unit, the request's `resolveAccess`) happen in the handlers and services. |

**Roles:** `USER`, `PROVIDER` (with staff role `OWNER`, `DISPATCHER`, `DRIVER` or `FACILITY_STAFF`), `ADMIN`. Only `USER` accounts and guests can create emergency requests.

### Per-tab sessions (a deliberate tradeoff)

The frontend stores `{ accessToken, refreshToken, user }` in **`sessionStorage`** (key `responlink.session`), which is scoped to a browser tab. This is why the refresh token is also returned in the body: each tab refreshes with its own token. One laptop can then run the user, provider and admin dashboards side by side in different tabs, which is essential for a live demo.

| Benefit | Cost |
|---|---|
| Several roles in one browser, one per tab | Tokens sit in JavaScript-readable storage, so an XSS bug could steal them. Mitigations: React output escaping, `cleanText()` input sanitisation, helmet headers, short access-token lifetime. |
| A closed tab forgets its session | A new tab starts signed out |
| No CSRF exposure for API calls (the bearer header is not sent automatically) | The `rl_refresh` cookie is shared across tabs and always belongs to the most recent sign-in. The frontend therefore always sends its own token in the body, and the cookie is only a fallback. |

In a production deployment you would keep the refresh token **only** in the `HttpOnly; Secure` cookie, keep the access token in memory, and set `secure: true` behind HTTPS (the code comment in [authRoutes.ts](../backend/src/modules/auth/authRoutes.ts) says so).

### Guest access

A guest request returns a one-time `guestToken` (24 random bytes). Only its SHA-256 hash is stored (`emergency_requests.guest_token_hash`). The guest proves ownership with the `X-Guest-Token` header (REST) or `guestToken` (socket subscribe). The frontend keeps guest tokens in `localStorage` per request id.

---

## 8. Simulated vs real modes

All mode decisions live in [config.ts](../backend/src/config.ts) (`config.mode.*`):

| Setting | `APP_MODE=demo` (default) | `APP_MODE=real` |
|---|---|---|
| Demo seed on first start (empty `users` table) | yes | no |
| `TRAFFIC_MODE` default | `simulated`: deterministic congestion snapshots, labelled "SIMULATED" in API and UI | `none`: free-flow speeds |
| `ALLOW_VEHICLE_SIMULATION` default | `true`: `POST /api/units/:id/simulate` drives the unit along its Dijkstra route (`SIMULATION_SPEEDUP`, default 4×), and positions are tagged `SIMULATED` | `false`: the simulate endpoint returns 400 |
| Location source | GPS from the driver's browser, or the simulator | GPS from the driver's browser (or `MANUAL`) |
| External traffic | Optional Mapbox ETA (`MAPBOX_TOKEN`), shown only as a separate comparison in `POST /api/routes/compare` | same |

Every route calculation stores the `traffic_snapshot_id` it used, so results can be reproduced. When a new snapshot is activated (`POST /api/admin/traffic`), every active tracking session is re-routed (`trigger = 'TRAFFIC_UPDATE'`). A real GPS fix (`source: 'GPS'`) automatically stops a running simulation for that unit.

Dispatch tuning (`OFFER_TIMEOUT_SECONDS` 60, `MAX_OFFER_ROUNDS` 5, `ROUTE_DEVIATION_THRESHOLD_M` 60, `ARRIVAL_THRESHOLD_M` 40, `OFF_NETWORK_SPEED_KMPH` 12) and the country emergency numbers (`COUNTRY`: IN default, US, GB, EU) are configured here too. All settings are listed in [backend/.env.example](../backend/.env.example).

---

## 9. LAN deployment (laptop + phone)

| Concern | How it is handled |
|---|---|
| Reachability | The backend binds `HOST=0.0.0.0` ([config.ts](../backend/src/config.ts)) and Vite binds `0.0.0.0:5173` with `strictPort` ([vite.config.ts](../frontend/vite.config.ts)). On startup the backend prints its LAN IPs. The phone opens `http(s)://<laptop-LAN-IP>:5173`, not the API port. |
| One origin for the phone | Vite proxies `/api` and `/socket.io` (`ws: true`) to the backend, so the phone needs only the Vite URL and there are no mixed-content or cross-origin issues. |
| CORS | `isAllowedOrigin()` in [app.ts](../backend/src/app.ts) accepts no-origin requests (curl, same-origin), the `CORS_ORIGINS` list (default `http://localhost:5173,https://localhost:5173`), and, **outside production only**, any `http(s)` origin on `localhost`, `127.0.0.1`, `10.x.x.x`, `192.168.x.x` or `172.16–31.x.x`. Socket.IO uses the same function. |
| GPS on phones | Mobile browsers expose `navigator.geolocation` only in a secure context. `npm run dev:https` (`vite --mode https`) enables `@vitejs/plugin-basic-ssl` (self-signed certificate `responlink-dev`). Accept the certificate warning once on the phone. The UI explains this when the page is not secure. |
| Proxy awareness | `app.set('trust proxy', 'loopback')` so the backend trusts forwarding headers from the local Vite proxy. The proxy entries in `vite.config.ts` set `xfwd: true`, so Vite adds `X-Forwarded-For` and each device gets its own per-IP rate-limit bucket. |

---

## 10. Design decisions

| Decision | Reason |
|---|---|
| **Dijkstra in process, on an imported OSM graph** | Routing is the academic core. A pure, tested [dijkstra.ts](../backend/src/algorithms/dijkstra.ts) with a binary heap gives O((V+E) log V), is easy to explain, and has no external dependency. |
| **Snap only to the largest strongly connected component** | One-way streets make the directed graph not strongly connected. Snapping to the largest SCC ([scc.ts](../backend/src/algorithms/scc.ts)) guarantees a directed path between any two snapped points. |
| **Travel time, not straight-line distance, ranks providers** | The nearest provider in a straight line is often not the fastest by road. Responses explain when the closest candidate was not chosen. |
| **Simulated traffic is deterministic and labelled** | There is no free per-edge live traffic feed. Factors generated from (preset, seed, hotspots) make every route reproducible through its `traffic_snapshot_id`, and the UI never presents them as real measurements. |
| **External traffic (Mapbox) only as a comparison** | Mapbox returns whole-route durations, not per-edge speeds that map onto the OSM edges, so it cannot correctly change Dijkstra weights. |
| **SQLite via `node:sqlite`** | Zero-install, single file, no native compilation. Partial unique indexes and `BEGIN IMMEDIATE` transactions give the integrity guarantees the dispatch flow needs. WAL mode keeps reads concurrent. |
| **One offer at a time, with a timeout** | Avoids several providers racing to the same incident while guaranteeing progress. Constraints in the database, not only application code, prevent double acceptance. |
| **Verification enforced in SQL** | Every public catalogue and matching query filters `verification_status = 'VERIFIED'`. `requireVerifiedOrg` gates accept, reject, status and simulate. Unverified organisations are invisible whatever the frontend does. |
| **Notify-then-fetch over sockets** | Room events carry summaries. Clients re-fetch through the access-checked REST view, so permissions are enforced in one place (`resolveAccess`). |
| **Persist first, push second** | Notifications, offers, routes, locations and timeline events are stored before they are emitted. Reconnecting clients and a restarted server recover the state (`restoreOfferTimers`, `resumeActiveSessions`, the `request:subscribe` ack). |
| **Timeline from the audit log** | Request events are written to `audit_logs` (`entity_type = 'request'`), and the request timeline is read from there. One append-only source serves both auditing and the UI. |
| **Per-tab sessions** | Lets one laptop demo several roles at once (see §7 for the security tradeoff). |
| **Relative URLs + Vite proxy** | One configuration works on localhost, on a LAN IP and over HTTPS, and keeps the API same-origin for the browser. |
| **Demo data is fictional and flagged** | Names start with "Demo", e-mails use the `.demo` domain, and organisations carry `is_demo = 1`, which the UI shows. No real hospital or service is impersonated. |
