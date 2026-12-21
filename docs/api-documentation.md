# ResponLink: API Documentation

REST API served by the Express backend ([app.ts](../backend/src/app.ts)) under `/api`, plus a Socket.IO channel on `/socket.io` ([sockets/index.ts](../backend/src/sockets/index.ts)). In development the frontend reaches both through the Vite proxy, so the base URL from a browser is `http(s)://<host>:5173/api`. The backend itself listens on `http://<host>:4000/api`.

Related: [architecture.md](architecture.md) · [database-design.md](database-design.md)

Example responses marked *(captured)* were recorded from a running demo instance. Tokens and long arrays are shortened.

---

## 1. Conventions

### 1.1 JSON envelope

Every response, success or error, uses one envelope ([utils/http.ts](../backend/src/utils/http.ts), [middleware/errorHandler.ts](../backend/src/middleware/errorHandler.ts)):

```json
{ "success": true, "data": { "...": "..." } }
```

```json
{ "success": false, "error": { "code": "BAD_REQUEST", "message": "Validation failed", "details": [ { "path": "email", "message": "Invalid email address" } ] } }
```

| HTTP | `error.code` | Raised when |
|---|---|---|
| 400 | `BAD_REQUEST` | zod validation failed (`details` = `[{ path, message }]`), or a domain rule such as an unknown category |
| 400 | `BAD_JSON` | Body is not valid JSON |
| 401 | `UNAUTHORIZED` | Missing, invalid or expired access token, wrong credentials, invalid refresh token |
| 403 | `FORBIDDEN` | Wrong role or staff role, organisation not verified, suspended account, no access to the resource |
| 404 | `NOT_FOUND` | Unknown resource, or no route (`"No route for GET /x"`) |
| 409 | `CONFLICT` | State conflict (offer already handled, invalid status transition, duplicate e-mail or call sign, …) |
| 410 | `OFFER_EXPIRED` | Accepting an offer after its response window |
| 413 | `PAYLOAD_TOO_LARGE` | Body larger than 200 kB |
| 422 | `OUTSIDE_COVERAGE` | Location outside the loaded road network |
| 422 | `ROUTING_ERROR` | A `GraphError` from the Dijkstra module |
| 429 | `RATE_LIMITED` | Rate limit exceeded |
| 500 | `INTERNAL_ERROR` | Unexpected error (details are logged server-side only) |
| 502 / 503 | `GEOCODER_UNAVAILABLE` / `GEOCODER_DISABLED` | Address search failed or is turned off |

*(captured)*: `POST /api/auth/login` with `{"email":"x"}`:

```json
{"success":false,"error":{"code":"BAD_REQUEST","message":"Validation failed","details":[{"path":"email","message":"Invalid email address"},{"path":"password","message":"Invalid input: expected string, received undefined"}]}}
```

### 1.2 Authentication

* `Authorization: Bearer <accessToken>`: a JWT with a 15-minute lifetime by default, obtained from login, register or refresh.
* Middleware ([middleware/auth.ts](../backend/src/middleware/auth.ts)):

| Label used below | Meaning |
|---|---|
| **Public** | No token needed |
| **Optional** | A valid token is used if present; otherwise the caller is anonymous |
| **Auth** | Any active account |
| **USER / ADMIN** | That account role |
| **Staff** | A `PROVIDER` account linked to an organisation. `Staff(OWNER, …)` restricts the staff roles allowed. |
| **Verified** | The caller's organisation must be `VERIFIED` (`requireVerifiedOrg`) |

The user is re-loaded from the database on every authenticated request. A suspended account gets `403 FORBIDDEN` ("This account is suspended") even with an unexpired token.

### 1.3 Guest requests: `X-Guest-Token`

People without an account can create a request by including `guest: { name, phone }`. The response contains a one-time `guestToken`, and only its SHA-256 hash is stored. To read or cancel that request later, send:

```
X-Guest-Token: <guestToken>
```

The header applies to `GET /api/requests/:id` and `POST /api/requests/:id/cancel`. Socket clients pass the same value as `guestToken` in `request:subscribe`.

### 1.4 Rate limits

[middleware/rateLimit.ts](../backend/src/middleware/rateLimit.ts): fixed 60-second windows per client IP. Headers follow IETF draft-8 (`RateLimit`, `RateLimit-Policy`).

| Limiter | Default / min | Env variable | Applies to |
|---|---|---|---|
| general | 600 | `RATE_LIMIT_GENERAL_PER_MIN` | every `/api/*` request |
| auth | 30 | `RATE_LIMIT_AUTH_PER_MIN` | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `POST /providers/register` |
| emergency requests | 15 | `RATE_LIMIT_REQUESTS_PER_MIN` | `POST /requests` (message tells the caller to phone the emergency number) |

Limits are off when `NODE_ENV=test` or `RATE_LIMIT_ENABLED=false`. The Vite dev proxy adds `X-Forwarded-For` (`xfwd: true`) and the API trusts it from loopback, so each device is limited separately. Exceeding a limit returns `429` with `{ success:false, error:{ code:'RATE_LIMITED', message } }`.

### 1.5 Validation and sanitisation

Bodies, queries and params are validated with zod ([middleware/validate.ts](../backend/src/middleware/validate.ts)). Shared rules:

| Rule | Definition |
|---|---|
| `cleanText(n)` | trimmed, max *n* chars, control characters and `<` `>` removed |
| `phone` | `^\+?[0-9 ()-]{6,20}$` |
| `lat` / `lng` | numbers (strings are coerced) in −90..90 / −180..180 |
| `latLng` | `{ lat, lng }` |
| `:id` | positive integer |
| `codeList` | array (max 30) of upper-cased codes matching `^[A-Z0-9_]{1,40}$` |
| `password` | 8–128 chars, at least one letter and one digit |

---

## 2. Endpoint index

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/refresh` | Public (refresh token) |
| POST | `/api/auth/logout` | Public (refresh token) |
| GET | `/api/auth/me` | Auth |
| GET / PUT | `/api/users/profile` | Auth |
| PUT | `/api/users/password` | Auth |
| GET | `/api/users/notifications` | Auth |
| POST | `/api/users/notifications/read` | Auth |
| GET | `/api/services/categories` | Public |
| GET | `/api/services/providers` | Public |
| GET | `/api/services/providers/:id` | Public |
| GET | `/api/services/nearby` | Public |
| GET | `/api/services/map-layer` | Public |
| POST | `/api/providers/register` | Public |
| GET | `/api/providers/dashboard` | Staff |
| PUT | `/api/providers/profile` | Staff(OWNER) |
| PUT | `/api/providers/availability` | Staff(OWNER, DISPATCHER, FACILITY_STAFF) |
| GET | `/api/providers/requests` | Staff |
| GET | `/api/providers/staff` | Staff |
| POST | `/api/providers/staff` | Staff(OWNER) |
| PUT | `/api/providers/service-areas` | Staff(OWNER) |
| GET | `/api/facilities` | Staff |
| POST | `/api/facilities` | Staff(OWNER) |
| PUT | `/api/facilities/:id` | Staff(OWNER, FACILITY_STAFF) |
| PUT | `/api/facilities/:id/resources` | Staff(OWNER, FACILITY_STAFF) |
| GET | `/api/units` | Staff |
| POST | `/api/units` | Staff(OWNER, DISPATCHER) |
| PUT | `/api/units/:id` | Staff(OWNER, DISPATCHER) |
| PUT | `/api/units/:id/location` | Staff (operator of the unit) |
| PUT | `/api/units/:id/status` | Staff (operator of the unit) |
| POST | `/api/units/:id/simulate` | Staff (operator) + Verified, demo only |
| POST | `/api/units/:id/return-to-base` | Staff (operator) |
| POST | `/api/requests` | Optional (USER or guest) |
| GET | `/api/requests` | USER |
| GET | `/api/requests/:id` | Optional + access check |
| POST | `/api/requests/:id/cancel` | Optional + owner or admin |
| POST | `/api/requests/:id/accept` | Staff(OWNER, DISPATCHER, FACILITY_STAFF) + Verified |
| POST | `/api/requests/:id/reject` | Staff(OWNER, DISPATCHER, FACILITY_STAFF) + Verified |
| PUT | `/api/requests/:id/status` | Staff + Verified (assigned org) |
| POST | `/api/routes/shortest` | Auth |
| POST | `/api/routes/compare` | Public |
| POST | `/api/routes/optimize-providers` | Public |
| GET | `/api/routes/network` | Public |
| GET | `/api/routes/traffic` | Public |
| GET | `/api/routes/:id` | Auth + access check |
| GET | `/api/admin/providers/pending` | ADMIN |
| GET | `/api/admin/providers` | ADMIN |
| GET | `/api/admin/providers/:id` | ADMIN |
| PUT | `/api/admin/providers/:id/verify` · `/reject` · `/suspend` | ADMIN |
| GET | `/api/admin/users` | ADMIN |
| PUT | `/api/admin/users/:id/status` | ADMIN |
| GET | `/api/admin/requests` | ADMIN |
| GET | `/api/admin/analytics` | ADMIN |
| GET / POST | `/api/admin/categories` | ADMIN |
| PUT | `/api/admin/categories/:id` | ADMIN |
| GET / POST | `/api/admin/traffic` | ADMIN |
| GET | `/api/admin/audit-logs` | ADMIN |
| GET | `/api/meta/config` | Public |
| GET | `/api/meta/geocode` | Public |

All endpoints suggested in [project_requirement.md §10](../project_requirement.md) are implemented at the suggested paths. The extra endpoints above were added for the final design.

---

## 3. Health and meta

### `GET /api/health`: Public
*(captured)*
```json
{"success":true,"data":{"status":"ok","time":"2026-12-19T11:07:42.144Z","roadGraphLoaded":true}}
```

### `GET /api/meta/config`: Public
Runtime configuration for the UI ([metaRoutes.ts](../backend/src/modules/meta/metaRoutes.ts)). *(captured, then updated by hand: the `traffic.snapshot.congestedEdgeCount`, `network` and `mapTiles` values below reflect the current `pune-vit` graph and code; `createdAt` is from the original capture)*
```json
{"success":true,"data":{
  "appMode":"demo","country":"IN",
  "emergencyNumbers":[{"label":"National emergency (ERSS)","number":"112"},{"label":"Ambulance","number":"108"},{"label":"Fire","number":"101"},{"label":"Police","number":"100"}],
  "simulationAllowed":true,"offerTimeoutSeconds":60,
  "traffic":{"mode":"simulated","snapshot":{"id":1,"source":"SIMULATED","label":"Simulated moderate traffic (seed)","params":{"preset":"MODERATE","seed":42,"jitter":0.2,"hotspots":[]},"createdAt":"2026-12-19T10:30:37.576Z","congestedEdgeCount":25339},
             "isSimulated":true,"externalComparisonAvailable":false,"note":"Traffic speeds are SIMULATED for demonstration. They are not live traffic measurements."},
  "network":{"bounds":{"south":18.400564,"west":73.809835,"north":18.540731,"east":73.935758},"nodes":20710,"edges":25339,"name":"pune-vit",
             "attribution":"© OpenStreetMap contributors","license":"ODbL 1.0 — https://opendatacommons.org/licenses/odbl/","osmTimestamp":"2026-12-19T11:50:35Z"},
  "mapTiles":{"provider":"CARTO","url":"https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=<CARTO_API_KEY>",
             "attribution":"&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors (ODbL) &copy; <a href=\"https://carto.com/attributions\">CARTO</a>","maxZoom":20},
  "disclaimer":"ResponLink is an academic prototype. It is not connected to official emergency dispatch services and must not replace them. In an emergency, call the official emergency number."}}
```

`network.bounds` is the min/max of the imported node coordinates, so it is slightly wider than the import bbox (18.420, 73.815, 18.530, 73.920) because the import keeps nodes of roads that extend past the box edge.

`mapTiles` (`{ provider, url, attribution, maxZoom }`) tells the browser which basemap to load. When the server has `CARTO_API_KEY` set, it is `provider: "CARTO"` with the CARTO Voyager raster URL carrying the key as `?key=…` (shown above as `<CARTO_API_KEY>`) and `maxZoom: 20`. The CARTO key is a public tile key by design (it appears in every tile request), so restrict it to your domains in the CARTO dashboard. Without a key the server returns `{ provider: "OSM", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: <OSM attribution>, maxZoom: 19 }`.

### `GET /api/meta/geocode?q=`: Public
Address search through Nominatim, run server-side. The search is restricted to the network's bounding box, limited to 6 results, throttled to 1 request per second, and cached for 10 minutes.

| Query | Rule |
|---|---|
| `q` | string, 3–120 chars |

Response: `[{ label, lat, lng }]`. Errors: `503 GEOCODER_DISABLED`, `502 GEOCODER_UNAVAILABLE`.

---

## 4. Authentication: `/api/auth`

Source: [authRoutes.ts](../backend/src/modules/auth/authRoutes.ts).

**Session response** (`SessionData`), returned by register, login and refresh:
```ts
{ user: AuthUser, accessToken: string, refreshToken: string, expiresIn: number /* seconds */ }

AuthUser = { id, name, email, phone: string|null, role: 'USER'|'PROVIDER'|'ADMIN', status: 'ACTIVE'|'SUSPENDED',
             staff: null | { orgId, staffRole: 'OWNER'|'DISPATCHER'|'DRIVER'|'FACILITY_STAFF', orgName, orgType, orgVerification } }
```
These endpoints also set the cookie `rl_refresh=<refreshToken>; HttpOnly; SameSite=Lax; Path=/api/auth; Expires=<+7 days>`.

| Endpoint | Body | Success | Notable errors |
|---|---|---|---|
| `POST /register` (Public, auth limiter) | `{ name: cleanText(80) min 2, email (≤120), phone?: phone\|null, password }`. Always creates a `USER`. | `201 SessionData` | `409` email exists, `400` |
| `POST /login` (Public, auth limiter) | `{ email, password (1–128) }` | `200 SessionData` | `401` "Incorrect email or password", `401` account suspended |
| `POST /refresh` (auth limiter) | `{ refreshToken? }`. Falls back to the `rl_refresh` cookie. The token is **rotated**. | `200 SessionData` | `401` "No refresh session", "Refresh token invalid or expired", "Account unavailable" |
| `POST /logout` | `{ refreshToken? }` or cookie. Revokes the token and clears the cookie. | `200 { loggedOut: true }` | |
| `GET /me` (Auth) | | `200 { user: AuthUser }` | `401` |

*(captured)* `POST /api/auth/login` `{"email":"user@responlink.demo","password":"User@1234"}`:
```http
HTTP/1.1 200 OK
RateLimit: "600-in-1min"; r=596; t=59
RateLimit: "30-in-1min"; r=29; t=60
Set-Cookie: rl_refresh=z2jSKAns…; Path=/api/auth; Expires=Sat, 26 Dec 2026 11:07:43 GMT; HttpOnly; SameSite=Lax

{"success":true,"data":{"user":{"id":2,"name":"Priya Sharma (demo user)","email":"user@responlink.demo","phone":"+91 90000 00001","role":"USER","status":"ACTIVE","staff":null},
 "accessToken":"eyJhbGciOiJIUzI1NiIs…","refreshToken":"z2jSKAns…","expiresIn":900}}
```

---

## 5. Users: `/api/users` (Auth)

Source: [userRoutes.ts](../backend/src/modules/users/userRoutes.ts).

| Endpoint | Body | Success | Errors |
|---|---|---|---|
| `GET /profile` | | `{ user: AuthUser }` | |
| `PUT /profile` | `{ name?: cleanText(80) min 2, phone?: phone\|null }` | `{ user: AuthUser }` | `400` |
| `PUT /password` | `{ currentPassword, newPassword: password }`. Revokes all refresh tokens. | `{ changed: true }` | `401` "Current password is incorrect" |
| `GET /notifications` | | `{ unread: number, items: [{ id, requestId, type, title, body, readAt, createdAt }] }` (latest 50) | |
| `POST /notifications/read` | | `{ read: true }`. Marks all as read. | |

---

## 6. Public service catalogue: `/api/services`

Source: [catalogueRoutes.ts](../backend/src/modules/services/catalogueRoutes.ts). Every query filters `verification_status = 'VERIFIED'` in SQL.

### `GET /categories`
Active categories in `sort_order`. *(captured, first item)*
```json
{"id":1,"code":"MEDICAL","name":"Medical emergency","description":"Ambulance response with a suitable hospital destination.","icon":"heart-pulse","color":"#dc2626",
 "dispatchMode":"UNIT","fulfilledBy":"AMBULANCE","needsDestination":true,
 "capabilities":[{"code":"BLS","label":"Basic life support"},{"code":"ALS","label":"Advanced life support"},"…"],"sortOrder":1,"active":true}
```

### `GET /providers?category=`
Verified organisations, optionally limited to those offering `category` or its `fulfilled_by` category. Item (`OrgSummary`):
`{ id, name, orgType, description, address, lat, lng, phone, operatingHours, verified, availability, availabilityUpdatedAt, isDemo }`.

### `GET /providers/:id`
`OrgSummary` plus `email`, `services[{code,name,capabilities}]`, `facilities[{id,name,facilityType,address,lat,lng,phone,status,hasEmergencyDept,specialties,resources,resourcesUpdatedAt}]`, `units[{id,callSign,unitType,capabilities,status,updatedAt}]` (no unit positions), and `serviceAreas[{lat,lng,radiusKm,label}]`. Returns `404` if the organisation does not exist or is not verified.

### `GET /nearby`
The core "find help" query: filter, route with Dijkstra, rank by travel time.

| Query | Rule |
|---|---|
| `lat`, `lng` | required |
| `category` | required category code (upper-cased) |
| `capabilities` | optional comma-separated codes, e.g. `ALS,OXYGEN` |
| `specialty` | optional, e.g. `CARDIOLOGY` |

Response: `{ category: Category, location: {lat,lng}, explanation, ranked: RankedOption[], excluded: ExcludedOption[] }`

```ts
RankedOption = { key: 'unit:3'|'facility:1', kind: 'UNIT'|'FACILITY', id, orgId, orgName, name, position:{lat,lng}, phone, address,
                 capabilities, specialties, resources, status, availability, verified, isDemo, updatedAt,
                 rank, recommended: boolean, reason: string, straightLineM, etaSeconds, distanceM, via: string[],
                 trafficSnapshotId, computeMs, geometry: [lat,lng][] }
ExcludedOption = { key, name, orgName, position, phone, status, availability, straightLineM, reasons: string[], updatedAt, isDemo }
```

*(captured on the **previous** `pune-central` graph with the earlier, smaller seed; illustrative only; the positions, ETAs and distances differ on the current `pune-vit` graph)* `GET /api/services/nearby?lat=18.514&lng=73.853&category=MEDICAL` (shortened):
```json
{"success":true,"data":{"category":{"code":"MEDICAL","…":"…"},"location":{"lat":18.514,"lng":73.853},
 "explanation":"4 eligible option(s) ranked by estimated road travel time; 1 filtered out.",
 "ranked":[{"key":"unit:3","kind":"UNIT","id":3,"orgId":1,"orgName":"Demo LifeLine Ambulance Services","name":"AMB-103 · Demo LifeLine Ambulance Services",
   "position":{"lat":18.492513,"lng":73.854132},"status":"AVAILABLE","availability":"AVAILABLE","verified":true,"isDemo":true,"rank":1,"recommended":true,
   "reason":"Recommended because it is available, supports the requested service and has the lowest estimated road travel time (6 min, 2.5 km). CC-202 · Demo CityCare Ambulance Network is closer in a straight line but was not eligible: unit is unavailable.",
   "straightLineM":2392,"etaSeconds":382,"distanceM":2546,"via":["Shiv Darshan Road","Veer Baji Pasalkar Path","…"],"trafficSnapshotId":1,"computeMs":3.05,"geometry":["…"]}],
 "excluded":[{"key":"unit:5","…":"…","reasons":["…"]}]}}
```
With `capabilities=ALS`, an excluded item looks like `{"key":"unit:2","name":"AMB-102 · …","straightLineM":2252,"reasons":["Missing required capability: ALS"],"…":"…"}`.

On the current `pune-vit` graph, a MEDICAL search at the VIT Pune (Bibwewadi) campus (`lat=18.46377&lng=73.86821`, measured 2026-12-19 on an in-memory seeded database) ranked RR-303 (2.7 min, 0.7 km), RR-301 (5.7 min, 1.5 km), RR-302 (6.5 min, 2.3 km) and AMB-104 (6.7 min, 1.8 km) first, with 2 candidates excluded, in 54 ms. With `capabilities=ALS`, the order was RR-303, RR-301, AMB-104, AMB-103 (8.4 min, 3.0 km), with 6 excluded.

Errors: `400` unknown or inactive category (`"Unknown or inactive service category \"NOPE\""`), `422 OUTSIDE_COVERAGE`.

### `GET /map-layer`
Everything the public map shows. It contains no request data:
```ts
{ facilities: [{ id, name, facilityType, category, lat, lng, phone, status, hasEmergencyDept, orgId, orgName, isDemo, availability }],
  units:      [{ id, callSign, unitType, category, status, lat, lng, locationSource, updatedAt, orgName, isDemo }] }  // units with status != OFFLINE
```

---

## 7. Providers: `/api/providers`

Source: [providerRoutes.ts](../backend/src/modules/providers/providerRoutes.ts).

### `POST /register`: Public, auth limiter
Creates the owner account (`PROVIDER`), the organisation (`PENDING_VERIFICATION`, availability `OFFLINE`), the OWNER staff link, its services and one service area. Emits `admin:activity`.

```jsonc
{
  "organization": {
    "name": "…",                   // cleanText(120), min 3
    "orgType": "AMBULANCE",        // must be an active category code
    "licenseNumber": "…",          // optional, cleanText(60)
    "description": "",             // cleanText(1000), default ''
    "address": "…",                // cleanText(250), min 5
    "lat": 18.51, "lng": 73.85,
    "phone": "+91 …", "email": "ops@example.org",
    "operatingHours": "24x7",      // default
    "coverageRadiusKm": 10,        // 0.5–200, default 10
    "services": [{ "categoryCode": "AMBULANCE", "capabilities": ["BLS"] }],   // 1–10
    "documents": [{ "name": "…", "reference": "…" }]                          // ≤10, default []
  },
  "owner": { "name": "…", "email": "…", "phone": "+91 …", "password": "…" }
}
```
`201 { organizationId, verificationStatus: 'PENDING_VERIFICATION', ...SessionData }` (the refresh cookie is also set). Errors: `400` unknown organisation type or category, `409` e-mail exists.

### Staff endpoints (all require **Staff**)

| Endpoint | Access | Body | Success |
|---|---|---|---|
| `GET /dashboard` | Staff | | `{ organization: OrgView, me: AuthUser, pendingOffers: OfferView[], activeAssignments: [{ assignmentId, requestId, publicCode, status, category, description, location:{lat,lng,address}, createdAt, unit:{id,callSign}\|null, facilityId }], stats: { offers_total, offers_accepted, offers_missed, completed, units, units_available, facilities } }` |
| `PUT /profile` | OWNER | any of `{ name (min 3), description, address, lat, lng, phone, email, operatingHours }` | `OrgView` |
| `PUT /availability` | OWNER, DISPATCHER, FACILITY_STAFF | `{ status: 'AVAILABLE'\|'BUSY'\|'UNAVAILABLE'\|'OFFLINE', note?: cleanText(200) }` | `OrgView`. Writes `availability_records` and emits `org:updated` and `admin:activity`. |
| `GET /requests` | Staff | | Last 200 offers to the org: `[{ offerId, offerStatus, rank, offeredAt, respondedAt, reason, etaSeconds, requestId, publicCode, requestStatus, category, createdAt, closedAt, address /* only if offer ACCEPTED */, unitCallSign, assignmentStatus, completedAt }]` |
| `GET /staff` | Staff | | `[{ id, userId, name, email, phone, staffRole, status, unit /* call sign driven */, createdAt }]` |
| `POST /staff` | OWNER | `{ name, email, phone?, password, staffRole: 'DISPATCHER'\|'DRIVER'\|'FACILITY_STAFF' }` | `201 { userId, staffRole }`. `409` if the e-mail exists. |
| `PUT /service-areas` | OWNER | `{ areas: [{ lat, lng, radiusKm (0.5–200), label? }] }` (1–5). Replaces all areas. | `OrgView` |

`OrgView` = `{ id, name, orgType, licenseNumber, description, address, lat, lng, phone, email, operatingHours, documents, verificationStatus, verificationNote, verifiedAt, availability, availabilityUpdatedAt, isDemo, createdAt, services[{code,name,capabilities}], serviceAreas[{id,lat,lng,radiusKm,label}] }`.

`OfferView` (also the `offer:new` socket payload; [requestService.ts](../backend/src/modules/requests/requestService.ts) `getOfferView`):
```ts
{ offerId, requestId, publicCode, status, category: { code, name, color, icon }, description, requiredCapabilities, specialty,
  incident: { lat, lng, address }, unit: { id, callSign, lat, lng } | null, facility: { id, name, lat, lng } | null,
  rank, etaSeconds, distanceM, routeGeometry: [lat,lng][], offeredAt, expiresAt, requestCreatedAt }
```

---

## 8. Facilities: `/api/facilities` (Staff)

Source: [facilityRoutes.ts](../backend/src/modules/facilities/facilityRoutes.ts). Callers may only change facilities of their own organisation (`403` otherwise, `404` if the facility is unknown).

`Facility` = `{ id, orgId, name, facilityType, address, lat, lng, phone, hasEmergencyDept, specialties, resources:[{code,label,status}], resourcesUpdatedAt, status, updatedAt }`

| Endpoint | Access | Body | Success |
|---|---|---|---|
| `GET /` | Staff | | `Facility[]` of the caller's org |
| `POST /` | OWNER | `{ name (min 3), facilityType, address, lat, lng, phone, hasEmergencyDept?=false, specialties?: codeList, resources?: Resource[] (≤30), status?: 'OPEN'\|'DIVERTING'\|'CLOSED' = 'OPEN' }` | `201 Facility` |
| `PUT /:id` | OWNER, FACILITY_STAFF | any subset of the POST body | `Facility`. Emits `facility:updated`. A status change is written to `availability_records`. |
| `PUT /:id/resources` | OWNER, FACILITY_STAFF | `{ resources: Resource[] }` (≤30) | `Facility`. Updates `resourcesUpdatedAt` and emits `facility:updated`. |

`Resource` = `{ code: ^[A-Z0-9_]{1,40}$, label: cleanText(60), status: 'AVAILABLE'|'LIMITED'|'UNAVAILABLE'|'UNKNOWN' }`.

---

## 9. Units: `/api/units` (Staff)

Source: [unitRoutes.ts](../backend/src/modules/units/unitRoutes.ts).

**Operator rule** (`operableUnit`): the unit must belong to the caller's organisation. `DRIVER` staff may operate only the unit assigned to them, and `FACILITY_STAFF` may not operate vehicles (`403`).

`Unit` = `{ id, orgId, categoryCode, callSign, unitType, capabilities, status, base:{lat,lng}, lat, lng, locationSource, locationUpdatedAt, driverUserId, updatedAt, simulating, activeAssignment: {id, requestId, publicCode, status} | null }`

| Endpoint | Access | Body | Success / errors |
|---|---|---|---|
| `GET /` | Staff | | `Unit[]`. Drivers see only their own unit. |
| `POST /` | OWNER, DISPATCHER | `{ callSign: cleanText(30) min 2, categoryCode, unitType, capabilities?: codeList, baseLat, baseLng, driverUserId?: int\|null }` | `201 Unit`, emits `unit:updated`. `400` if the org does not offer that UNIT category or the driver is not a DRIVER of the org. `409` duplicate call sign. |
| `PUT /:id` | OWNER, DISPATCHER + operator | any of `callSign, unitType, capabilities, baseLat, baseLng, driverUserId` | `Unit`, emits `unit:updated` |
| `PUT /:id/location` | operator | `{ lat, lng, heading?: 0–360, speedMps?: 0–100, accuracyM?: 0–100000, source?: 'GPS'\|'MANUAL' = 'GPS' }` | `{ tracking: TrackingPayload \| null, accepted: true }`. Stores the fix, emits `unit:location`, and, if the unit is on an assignment, emits `tracking:update` (it may reroute and may trigger automatic EN_ROUTE/ARRIVED). A `GPS` fix stops a running simulation. |
| `PUT /:id/status` | operator | `{ status: 'AVAILABLE'\|'UNAVAILABLE'\|'OFFLINE' }` | `Unit`. `409` while the unit has an active assignment. |
| `POST /:id/simulate` | operator + Verified | `{ action: 'start'\|'stop', speedup?: 0.5–30 }` (default `SIMULATION_SPEEDUP`) | `Unit`. `400` if simulation is disabled (`APP_MODE=real`), `409` if the unit has no active assignment or no road route. |
| `POST /:id/return-to-base` | operator | | `Unit` (moves the unit to its base, source `MANUAL`). `409` on an active assignment. |

---

## 10. Emergency requests: `/api/requests`

Source: [requestRoutes.ts](../backend/src/modules/requests/requestRoutes.ts), [requestService.ts](../backend/src/modules/requests/requestService.ts). Lifecycle: [architecture.md §5](architecture.md#5-request-lifecycle).

### `POST /api/requests`: Optional auth, request limiter
Created by a signed-in **USER** or by a guest. Provider and admin tokens are refused with `403`.

```jsonc
{
  "categoryCode": "MEDICAL",
  "location": { "lat": 18.514, "lng": 73.853 },
  "address": "…",                 // optional, cleanText(250)
  "description": "Chest pain",    // cleanText(1000), default ''
  "capabilities": ["ALS"],        // codeList, default []
  "specialty": "CARDIOLOGY",      // optional (≤40)
  "preferredKey": "unit:3",       // optional, ^(unit|facility):\d+$ — offered first if eligible
  "contactPhone": "+91 …",        // optional
  "guest": { "name": "…", "phone": "+91 …" }   // required when not signed in
}
```
`201 { request: RequestView, guestToken: string | null, match: {explanation, ranked, excluded} /* without geometry */ }`

The request is offered immediately to the first eligible candidate (status `OFFERED`), or it ends as `NO_PROVIDER`.

Errors: `400` guest details missing or unknown category, `403` non-USER account, `409` "You already have 3 active requests…", `422 OUTSIDE_COVERAGE`, `429`.

### `GET /api/requests`: USER
The caller's last 100 requests: `[{ id, publicCode, status, category:{code,name,color}, description, createdAt, updatedAt, location:{lat,lng,address}, providerName }]`.

### `GET /api/requests/:id`: Optional + access check
Allowed for: the owner (account, or `X-Guest-Token`), an admin, and a provider organisation with a PENDING or ACCEPTED offer for the request. Everyone else gets `403 "You are not allowed to view this request"`.

`RequestView`:
```ts
{ id, publicCode, status, access: 'OWNER'|'PROVIDER'|'ADMIN',
  category: { code, name, color, icon, dispatchMode, needsDestination },
  description, requiredCapabilities, specialty, location: { lat, lng, address }, isGuest,
  requester: null /* for the owner */ | { name, phone /* only while ACCEPTED…TRANSPORTING */ },
  createdAt, updatedAt, acceptedAt, closedAt, cancelReason,
  pendingOffer: { offerId, orgName, unitCallSign, facilityName, rank, expiresAt, etaSeconds } | null,
  assignment: { id, status, org:{id,name,phone,isDemo},
                unit: { id, callSign, unitType, capabilities, lat, lng, locationSource, locationUpdatedAt } | null,
                facility: { id, name, address, phone, lat, lng } | null, acceptedAt, arrivedAt, completedAt } | null,
  destination: { id, name, address, phone, lat, lng, specialties, resources, resourcesUpdatedAt, reason, etaSeconds, distanceM, geometry } | null,
  facilityRoute: { etaSeconds, distanceM, geometry } | null,
  tracking: TrackingPayload | null,
  offers?: [{ id, status, rank, orgName, offeredAt, respondedAt, reason }],  // absent for the owner; providers see only their own
  timeline: [{ action, message, at }],
  emergencyNumbers: [{ label, number }] }
```

*(captured on the **previous** `pune-central` graph with the earlier seed; owner view of a cancelled demo request, shortened)*
```json
{"id":1,"publicCode":"RL-3W63PW","status":"CANCELLED","access":"OWNER",
 "category":{"code":"MEDICAL","name":"Medical emergency","color":"#dc2626","icon":"heart-pulse","dispatchMode":"UNIT","needsDestination":true},
 "description":"E2E chest pain demo","requiredCapabilities":["ALS"],"specialty":null,
 "location":{"lat":18.514137,"lng":73.8532555,"address":null},"isGuest":false,"requester":null,
 "acceptedAt":"2026-12-19T11:04:37.233Z","closedAt":"2026-12-19T11:04:43.333Z","cancelReason":"E2E test cleanup","pendingOffer":null,
 "assignment":{"id":1,"status":"CANCELLED","org":{"id":1,"name":"Demo LifeLine Ambulance Services","phone":"+91 90000 10001","isDemo":true},
   "unit":{"id":3,"callSign":"AMB-103","unitType":"Critical care ambulance","…":"…"},"facility":null},
 "destination":{"id":1,"name":"Demo Riverside Hospital — Main Campus",
   "reason":"Recommended because it is available, supports the requested service and has the lowest estimated road travel time (3 min, 1.0 km).",
   "etaSeconds":163,"distanceM":1022,"geometry":["…"]},
 "facilityRoute":null,"tracking":null,
 "timeline":[{"action":"REQUEST_CREATED","message":"Medical emergency request created","at":"…"},"…"]}
```

### `POST /api/requests/:id/cancel`: Optional, owner or admin
Body `{ reason?: cleanText(300) }`. Guests send `X-Guest-Token`. Withdraws a pending offer, cancels an active assignment and frees the unit. Returns `RequestView`. Errors: `403` not the owner or an admin, `409` already final, `409` while `TRANSPORTING`.

### `POST /api/requests/:id/accept`: Staff(OWNER, DISPATCHER, FACILITY_STAFF) + Verified
`:id` is the **request id**. The caller's organisation must hold the request's PENDING offer. The accept is atomic (see [database-design.md](database-design.md#how-double-acceptance-is-prevented)). For a unit it marks the unit `DISPATCHED`, starts tracking, and for medical categories picks a destination hospital. Returns `RequestView`.

| Error | When |
|---|---|
| `409` | "This request is no longer waiting for your response…" (no pending offer for this org), request not `OFFERED`, unit no longer available, offer already handled, or a UNIQUE violation on the assignment |
| `410 OFFER_EXPIRED` | Response window passed. The request moves to the next provider. |
| `403` | Wrong staff role (DRIVER) or organisation not verified |

### `POST /api/requests/:id/reject`: Staff(OWNER, DISPATCHER, FACILITY_STAFF) + Verified
Body `{ reason?: cleanText(300) }`. Returns `{ offerId, status: 'REJECTED' }`, and the request is offered to the next candidate. Returns `409` if the org has no pending offer.

### `PUT /api/requests/:id/status`: Staff + Verified, assigned organisation only
Body `{ status: 'EN_ROUTE'|'ARRIVED'|'TRANSPORTING'|'COMPLETED', note?: cleanText(300) }`. A `DRIVER` may update only requests served by their own unit. Allowed transitions are listed in [architecture.md §5](architecture.md#5-request-lifecycle). `TRANSPORTING` (only for categories with `needsDestination`) starts the hospital leg of tracking. `COMPLETED` frees the unit. The `note` is added to the timeline and to the requester's notification. Returns `RequestView`. Errors: `403` not the assigned org or not the driver's unit, `409` "This request has no active assignment", `409` "Cannot change status from X to Y", `409` no suitable hospital for `TRANSPORTING`.

---

## 11. Routing: `/api/routes`

Source: [routeRoutes.ts](../backend/src/modules/routes/routeRoutes.ts).

`RouteView` = `{ id?, found, metric: 'time'|'distance', distanceM, durationS, roadDistanceM, access: { startM, endM } /* off-road legs */, nodeCount, settledCount, computeMs, trafficSnapshotId, via: string[], geometry: [lat,lng][] }`

| Endpoint | Access | Body | Success / errors |
|---|---|---|---|
| `POST /shortest` | Auth | `{ from: latLng, to: latLng, metric?: 'time'\|'distance' = 'time' }` | `RouteView` with `id` (stored as `AD_HOC`). `422 OUTSIDE_COVERAGE`. |
| `POST /compare` | Public | `{ from, to }` | `{ straightLineM, shortestDistance: RouteView, fastestTime: RouteView, traffic: TrafficStatus, externalComparison: { provider:'mapbox', profile:'driving-traffic', durationS, distanceM, fetchedAt } \| null }`. Not stored. |
| `POST /optimize-providers` | Public | `{ location, categoryCode, capabilities?: codeList, specialty? }` | Same as `GET /services/nearby`, without `location`. `400`, `422`. |
| `GET /network` | Public | | `{ bounds, nodes, edges, arcs, meta }` (current `pune-vit` graph: `nodes 20710, edges 25339, arcs 46873`, `meta.source "OpenStreetMap via Overpass API"`) |
| `GET /traffic` | Public | | `TrafficStatus` + `congested: [{ id, factor, geometry }]` (edges with factor ≤ 0.7) |
| `GET /:id` | Auth: ADMIN, or a party with access to the linked request | | `{ id, requestId, purpose, metric, found, from, to, fromNode, toNode, distanceM, durationS, nodeCount, settledCount, computeMs, trafficSnapshotId, trigger, createdAt, geometry }`. `403`, `404`. |

`TrafficStatus` = `{ mode: 'simulated'|'none', snapshot: { id, source, label, params, createdAt, congestedEdgeCount } | null, isSimulated, externalComparisonAvailable, note }`.

---

## 12. Administration: `/api/admin` (ADMIN)

Source: [adminRoutes.ts](../backend/src/modules/admin/adminRoutes.ts). Non-admins get `403`.

`AdminOrg` = `{ id, name, orgType, licenseNumber, address, phone, email, verificationStatus, verificationNote, availability, availabilityUpdatedAt, isDemo, createdAt, verifiedAt, documents, lat, lng, ownerName, ownerEmail, units, facilities /* counts */ }`

| Endpoint | Body / query | Success / errors |
|---|---|---|
| `GET /providers/pending` | | `AdminOrg[]` with `PENDING_VERIFICATION` |
| `GET /providers` | `?status=PENDING_VERIFICATION\|VERIFIED\|REJECTED\|SUSPENDED` | `AdminOrg[]` |
| `GET /providers/:id` | | `OrgView`, `404` |
| `PUT /providers/:id/verify` | `{ note?: cleanText(500) }` | `OrgView`. Allowed from PENDING, REJECTED or SUSPENDED. Availability becomes `AVAILABLE`. |
| `PUT /providers/:id/reject` | `{ note? }` | `OrgView`. Allowed from PENDING only. |
| `PUT /providers/:id/suspend` | `{ note? }` | `OrgView`. Allowed from VERIFIED only. |
| | | Reject and suspend set availability `OFFLINE`, withdraw the org's PENDING offers and re-offer those requests. All three decisions notify the org staff and emit `org:updated` and `admin:activity`. A disallowed transition returns `409`. |
| `GET /users` | | `[{ id, name, email, phone, role, status, createdAt, staffRole, orgName }]` |
| `PUT /users/:id/status` | `{ status: 'ACTIVE'\|'SUSPENDED' }` | `{ id, status }`. Suspension revokes refresh tokens. `409` on your own account, `404`. |
| `GET /requests` | `?status=&limit=1–500 (100)` | `[{ id, publicCode, status, category, createdAt, updatedAt, acceptedAt, closedAt, location, isGuest, providerName, unitCallSign, offers }]` |
| `GET /analytics` | | `{ totals: { users, organizations, verified, pending, facilities, units, activeRequests, totalRequests }, byStatus, byCategory, offers, averageAcceptanceSeconds, acceptedRequests, routing: { calculations, avgComputeMs, maxComputeMs, avgSettledNodes }, daily /* last 14 days */, availability: [...] }` |
| `GET /categories` | | All categories, including inactive ones |
| `POST /categories` | `{ code: ^[A-Z0-9_]{2,30}$, name, description?, icon?, color?: #rrggbb, dispatchMode, fulfilledBy? (default = code), needsDestination?, capabilities?: [{code,label}] (≤40), sortOrder?, active? }` | `201 Category`. `409` if the code exists. |
| `PUT /categories/:id` | same fields except `code`, all optional | `Category`, `404` |
| `GET /traffic` | | `TrafficStatus` |
| `POST /traffic` | `{ preset: 'FREE_FLOW'\|'LIGHT'\|'MODERATE'\|'PEAK'\|'TIME_OF_DAY', label?, seed?: 0–1e9, hotspots?: [{ lat, lng, radiusM: 50–5000, factor: 0.15–1, label? }] (≤10) }` | `201` snapshot view. Activates it, re-routes active tracking sessions and emits `traffic:updated`. |
| `GET /audit-logs` | `?limit=1–500 (100)` | `[{ id, actor /* name or 'System' */, action, entityType, entityId, details, createdAt }]` |

*(captured, excerpt, on the **previous** `pune-central` graph with the earlier seed; with the current seed the totals are `organizations 14, verified 13, pending 1, facilities 11, units 23`)* `GET /api/admin/analytics`:
```json
{"totals":{"users":2,"organizations":9,"verified":8,"pending":1,"facilities":6,"units":11,"activeRequests":0,"totalRequests":1},
 "byStatus":[{"status":"CANCELLED","n":1}],"byCategory":[{"code":"MEDICAL","n":1}],"offers":[{"status":"ACCEPTED","n":1}],
 "routing":{"calculations":2,"avgComputeMs":1.34,"maxComputeMs":1.82,"avgSettledNodes":490.5},"daily":[{"day":"2026-12-19","n":1}],"availability":["…"]}
```

---

## 13. Socket.IO events

Connect through the same origin (`/socket.io`, proxied by Vite):

```ts
import { io } from 'socket.io-client'
const socket = io({ path: '/socket.io', auth: { token: accessToken } })   // or auth: {} for guests
```

* **Handshake auth:** `{ token?: string, guestToken?: string }`. A bad token, or a suspended or missing user, fails the connection with `connect_error` message `UNAUTHORIZED` (the frontend then refreshes its token and reconnects).
* **Automatic rooms:** `user:{id}` for every authenticated socket, `org:{orgId}` for provider staff, `admin` for admins. `request:{id}` is joined only through `request:subscribe`.

### Client → server

| Event | Payload | Ack |
|---|---|---|
| `request:subscribe` | `{ requestId: number, guestToken?: string }`. The token falls back to the handshake `guestToken`. | `{ ok: true, request: RequestView }` or `{ ok: false, error: 'FORBIDDEN' \| 'ERROR' }`. Uses the same access rule as `GET /api/requests/:id`. |
| `request:unsubscribe` | `{ requestId }` | none |
| `ping:latency` | `sentAt: number` | `{ sentAt, serverAt }` |

### Server → client

| Event | Room(s) | Payload |
|---|---|---|
| `request:updated` | `request:{id}`, `user:{owner}`, `org:{assigned org}`, `admin` | `{ requestId, publicCode, status, updatedAt, category }`. A summary only: re-fetch `GET /api/requests/:id`. |
| `tracking:update` | `request:{id}`, `org:{id}` | `TrackingPayload` (below) |
| `offer:new` | `org:{id}` | `OfferView` (§7) |
| `offer:closed` | `org:{id}` | `{ offerId, requestId, status: 'ACCEPTED'\|'REJECTED'\|'EXPIRED'\|'WITHDRAWN' }` |
| `unit:location` | `org:{id}`, `admin` | `{ unitId, lat, lng, source: 'GPS'\|'SIMULATED'\|'MANUAL', updatedAt }` |
| `unit:updated` | `org:{id}` | Either a full `Unit` (unit routes) or `{ unitId, status }` (accept, complete, cancel) |
| `facility:updated` | `org:{id}` | `Facility` |
| `org:updated` | `org:{id}` | `{ availability, availabilityUpdatedAt }` or `{ verificationStatus }` |
| `notification` | `user:{id}` | `{ id, userId, requestId?, type, title, body?, createdAt }` |
| `admin:activity` | `admin` | `{ type: 'PROVIDER_REGISTERED'\|'AVAILABILITY_CHANGED'\|'REQUEST_CREATED'\|'PROVIDER_VERIFIED'\|'PROVIDER_REJECTED'\|'PROVIDER_SUSPENDED', orgId?, requestId?, name?, status?, category?, at }` |
| `traffic:updated` | `admin` | Traffic snapshot view `{ id, source, label, params, createdAt, congestedEdgeCount }` |

```ts
TrackingPayload = {
  requestId, assignmentId, phase: 'TO_INCIDENT' | 'TO_DESTINATION',
  unit: { id, callSign, lat, lng, heading: number | null, source, updatedAt },
  etaSeconds, remainingDistanceM, routeGeometry: [lat, lng][],   // remaining route, starting at the unit
  routeCalculationId, trafficSnapshotId,
  trigger: 'ACCEPTED' | 'LOCATION_UPDATE' | 'REROUTED_DEVIATION' | 'TRAFFIC_UPDATE' | 'TRANSPORT_STARTED' | 'SERVER_RESTART' | 'RESTORED',
  simulated: boolean, simulationRunning: boolean, updatedAt }
```
(`RESTORED` appears only in the `tracking` field of `RequestView` when the view is rebuilt from the database after a restart.)

Socket.IO settings: `pingInterval` 10 s, `pingTimeout` 8 s. CORS uses the same origin rule as the REST API ([app.ts](../backend/src/app.ts) `isAllowedOrigin`).
