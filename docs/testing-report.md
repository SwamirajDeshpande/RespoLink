# Testing report

This report records the automated test results as actually run, maps them to the test requirements in section 17 of `project_requirement.md`, summarises the performance benchmark, and records one manual end-to-end check. It ends with a checklist for manual UI testing.

**Date of the automated runs:** 2026-12-19
**Machine:** Windows 10 Pro (10.0.19045), Node v24.16.0
**Test framework:** Vitest 5.1.2 for both the backend and the frontend

---

## 1. Summary

| Check | Command | Result |
|---|---|---|
| Backend tests | `cd backend && npx vitest run --reporter=verbose` | **51 passed / 51**, 4 files, 3.64 s (re-run on 2026-12-19 after the switch to the `pune-vit` graph and the extended seed) |
| Frontend tests | `cd frontend && npx vitest run --reporter=verbose` | **9 passed / 9**, 2 files, 2.60 s (re-run on 2026-12-19) |
| Backend type check | `cd backend && npx tsc --noEmit` | **0 errors** (exit code 0, no output) |
| Frontend type check and build graph | `cd frontend && npx tsc -b` | **0 errors** (exit code 0, no output) |
| Frontend lint | `cd frontend && npx eslint .` | **0 errors, 18 warnings** (exit code 0) |

**About the 18 lint warnings.** All of them come from two rules that `frontend/eslint.config.js` deliberately downgrades from errors to warnings:

- `react-hooks/set-state-in-effect` raises **13 warnings**. They come from the `useEffect(() => { void load() }, [load])` data-loading-on-mount pattern and from resetting UI state on route changes, in `AppContext.tsx`, `useGeolocation.ts`, `AppShell.tsx` (2), `AdminDashboard.tsx` (2), `EmergencyPage.tsx`, `MyRequestsPage.tsx`, `RequestTrackingPage.tsx`, `LiveOperations.tsx`, `ProviderDashboard.tsx` and `ProviderPanels.tsx` (2).
- `react-refresh/only-export-components` raises **5 warnings**: `MapView.tsx` (4) and `ui.tsx` (1). Those files export small helpers next to components. This affects only hot-module reloading during development.

The warnings are visible, not suppressed. They do not affect test results or type safety.

---

## 2. Actual test output

### 2.1 Backend: `npx vitest run --reporter=verbose`

The verbose listing below is from the first run (on the previous `pune-central` graph). A later plain `npx vitest run` on the current `pune-vit` graph and extended seed again gave **4 files passed, 51 tests passed**, in 3.64 s.

```
 RUN  v5.1.2 C:/Users/Pc/Desktop/clg cp/dm_project_cp/backend

 ✓ tests/matching.test.ts > provider matching > recommends the available provider with the lowest road travel time 7ms
 ✓ tests/matching.test.ts > provider matching > skips a geographically nearest provider that is unavailable 1ms
 ✓ tests/matching.test.ts > provider matching > excludes providers without the required capabilities 1ms
 ✓ tests/matching.test.ts > provider matching > excludes providers whose service area does not cover the incident 1ms
 ✓ tests/matching.test.ts > provider matching > ranks two providers by estimated arrival time, not straight-line distance 1ms
 ✓ tests/matching.test.ts > provider matching > excludes a hospital whose required resource is reported unavailable 1ms
 ✓ tests/matching.test.ts > provider matching > returns an empty ranking with an explanation when no provider is eligible 1ms
 ✓ tests/matching.test.ts > provider matching > drops candidates with no drivable route and never trusts unverified organisations 1ms
 ✓ tests/matching.test.ts > provider matching > applies transparent tie-breaking: equal ETA → shorter distance → more capabilities → key 1ms
 ✓ tests/dijkstra.test.ts > MinHeap > pops in ascending priority with FIFO tie-breaking 6ms
 ✓ tests/dijkstra.test.ts > travel time weight > computes distance / speed in seconds 1ms
 ✓ tests/dijkstra.test.ts > travel time weight > rejects invalid inputs so weights are always finite and non-negative 2ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > finds a simple shortest path 2ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > chooses the cheapest of multiple alternative routes, not the one with fewest roads 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > distinguishes shortest-time from shortest-distance routes 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > reports an unreachable destination 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > handles same source and destination 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > terminates on graphs with cycles 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > rejects negative edge weights at insertion 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > rejects unknown node ids 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > returns a correct cost when several routes tie, with deterministic choice 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > respects directed (one-way) versus bidirectional roads 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > reroutes when traffic factors change edge weights 1ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > reconstructs the path from predecessor links in source → target order 0ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > sums path weights correctly 0ms
 ✓ tests/dijkstra.test.ts > Dijkstra shortest path > matches brute-force shortest distances on a random graph 16ms
 ✓ tests/dijkstra.test.ts > strongly connected components > finds the largest SCC so one-way dead ends are never used for snapping 1ms
 ✓ tests/api.test.ts > authentication > registers, reads profile, refreshes and logs out 41ms
 ✓ tests/api.test.ts > authentication > supports independent per-tab sessions via body refresh tokens (rotation, reuse rejected) 54ms
 ✓ tests/api.test.ts > authentication > rejects duplicate emails, weak passwords and wrong credentials 18ms
 ✓ tests/realtime.test.ts > real-time synchronisation between devices > rejects sockets with an invalid token 45ms
 ✓ tests/api.test.ts > authorisation > blocks anonymous and non-admin access to admin APIs 23ms
 ✓ tests/api.test.ts > authorisation > blocks normal users from provider APIs 11ms
 ✓ tests/api.test.ts > authorisation > validates input and returns consistent error JSON 8ms
 ✓ tests/realtime.test.ts > real-time synchronisation between devices > delivers offer, acceptance and live tracking events to the right devices only 211ms
 ✓ tests/api.test.ts > provider registration and admin verification > keeps new providers hidden until an admin verifies them (enforced by the backend) 70ms
 ✓ tests/api.test.ts > provider registration and admin verification > lets providers update availability (with timestamp history) 13ms
 ✓ tests/api.test.ts > routing APIs > computes a Dijkstra route on the real road graph and records it 39ms
 ✓ tests/api.test.ts > routing APIs > compares straight-line, shortest-distance and fastest-time routes 39ms
 ✓ tests/realtime.test.ts > real-time synchronisation between devices > pushes new offers to the provider dashboard in real time 51ms
 ✓ tests/api.test.ts > routing APIs > rejects locations outside the loaded road network 6ms
 ✓ tests/api.test.ts > routing APIs > nearby search ranks only verified, eligible providers by road ETA 26ms
 ✓ tests/api.test.ts > emergency request workflow > creates a request, offers it to the top provider, and the provider accepts 85ms
 ✓ tests/api.test.ts > emergency request workflow > moves to the next provider after a rejection and after an offer expires 55ms
 ✓ tests/api.test.ts > emergency request workflow > marks NO_PROVIDER when nobody eligible is available 7ms
 ✓ tests/api.test.ts > emergency request workflow > tracks location updates, updates ETA, detects deviation and arrival, then completes 78ms
 ✓ tests/api.test.ts > emergency request workflow > simulates vehicle movement along the route in demo mode 476ms
 ✓ tests/api.test.ts > emergency request workflow > supports guest requests with a private tracking token 33ms
 ✓ tests/api.test.ts > emergency request workflow > does not let other users or unrelated providers see a request 50ms
 ✓ tests/api.test.ts > emergency request workflow > lists a user’s request history 4ms
 ✓ tests/api.test.ts > emergency request workflow > admin can create a simulated traffic snapshot that changes route weights 49ms

 Test Files  4 passed (4)
      Tests  51 passed (51)
   Duration  3.32s (tests 48%, import 39%, transform 12%, worker 1%)
```

Tests per file: `dijkstra.test.ts` 18, `matching.test.ts` 9, `api.test.ts` 21, `realtime.test.ts` 3.

The API and real-time tests run against the real Express app, Socket.IO server and SQLite schema, with the seeded fictional demo data and the **real Pune OSM road graph**. `realtime.test.ts` opens real `socket.io-client` connections that stand in for a phone (the user) and a laptop (the provider) in the same process.

### 2.2 Frontend: `npx vitest run --reporter=verbose`

The listing below is from the first run. A later plain `npx vitest run` again gave **2 files passed, 9 tests passed**, in 2.60 s.

```
 RUN  v5.1.2 C:/Users/Pc/Desktop/clg cp/dm_project_cp/frontend

 ✓ src/test/format.test.ts > format helpers > formats ETAs 3ms
 ✓ src/test/format.test.ts > format helpers > formats distances 0ms
 ✓ src/test/format.test.ts > format helpers > humanizes enum codes 0ms
 ✓ src/test/format.test.ts > format helpers > reports relative time 0ms
 ✓ src/test/format.test.ts > format helpers > builds tel: links without spaces 0ms
 ✓ src/test/ui.test.tsx > UI primitives > labels demo data clearly 42ms
 ✓ src/test/ui.test.tsx > UI primitives > renders request status labels 4ms
 ✓ src/test/ui.test.tsx > UI primitives > renders an empty state 10ms
 ✓ src/test/ui.test.tsx > UI primitives > confirm dialog calls back 51ms

 Test Files  2 passed (2)
      Tests  9 passed (9)
   Duration  3.69s (environment 79%, setup 13%, import 5%, tests 2%, transform 1%)
```

The frontend tests cover formatting helpers and UI primitives only. **No page-level or browser end-to-end tests are automated** (for example, there is no Playwright or Cypress suite).

### 2.3 Type checks and lint

```
backend$  npx tsc --noEmit     → (no output) exit 0
frontend$ npx tsc -b           → (no output) exit 0
frontend$ npx eslint .         → ✖ 18 problems (0 errors, 18 warnings)  exit 0
```

---

## 3. Coverage of the specification's test requirements (section 17)

Key: **Covered** means a test asserts the behaviour directly. **Partial** means it is tested, but with a caveat stated in the notes. **Not covered** means no automated test exists.

### 3.1 Dijkstra tests

| Spec requirement | Test(s) (`backend/tests/…`) | Status |
|---|---|---|
| Simple shortest path | `dijkstra.test.ts` › finds a simple shortest path | Covered |
| Multiple alternative routes | › chooses the cheapest of multiple alternative routes, not the one with fewest roads | Covered |
| Shortest time vs shortest distance | › distinguishes shortest-time from shortest-distance routes; `api.test.ts` › compares straight-line, shortest-distance and fastest-time routes | Covered |
| Unreachable destination | › reports an unreachable destination | Covered |
| Same source and destination | › handles same source and destination | Covered |
| Cycles | › terminates on graphs with cycles | Covered |
| Negative edge rejection | › rejects negative edge weights at insertion; › rejects invalid inputs so weights are always finite and non-negative; › reroutes when traffic factors change edge weights (rejects factor −1) | Covered |
| Invalid node IDs | › rejects unknown node ids | Covered |
| Equal-cost routes | › returns a correct cost when several routes tie, with deterministic choice; `MinHeap` › pops in ascending priority with FIFO tie-breaking | Covered |
| Directed and undirected edges | › respects directed (one-way) versus bidirectional roads; strongly connected components › finds the largest SCC… | Covered |
| Traffic-weight updates | › reroutes when traffic factors change edge weights; `api.test.ts` › admin can create a simulated traffic snapshot that changes route weights | Covered |
| Correct path reconstruction | › reconstructs the path from predecessor links in source → target order | Covered |
| Correct summation of path weights | › sums path weights correctly; › matches brute-force shortest distances on a random graph; › computes distance / speed in seconds | Covered |

### 3.2 Provider-selection tests

| Spec requirement | Test(s) | Status |
|---|---|---|
| Nearest available provider | `matching.test.ts` › recommends the available provider with the lowest road travel time; `api.test.ts` › nearby search ranks only verified, eligible providers by road ETA | Covered ("nearest" is interpreted as lowest road ETA, as the spec's section 5.E requires) |
| Geographically nearest but unavailable provider | › skips a geographically nearest provider that is unavailable | Covered |
| Provider without required capabilities | › excludes providers without the required capabilities | Covered |
| Provider outside its service area | › excludes providers whose service area does not cover the incident | Covered |
| Two providers with different ETAs | › ranks two providers by estimated arrival time, not straight-line distance | Covered |
| Hospital with unavailable required resources | › excludes a hospital whose required resource is reported unavailable | **Partial.** The pure function `evaluateCandidates()` is tested with a `resource` requirement. **No API path passes a resource requirement**: `createRequest`, `/api/routes/optimize-providers` and `rankDestinationHospitals` never set it. In the running application, a hospital whose declared resource is UNAVAILABLE is therefore not excluded on that basis. See section 6. |
| No eligible provider | › returns an empty ranking with an explanation when no provider is eligible; `api.test.ts` › marks NO_PROVIDER when nobody eligible is available | Covered |
| Provider rejection and next-provider selection | `api.test.ts` › moves to the next provider after a rejection and after an offer expires | Covered |
| *(extra)* Transparent tie-breaking | › applies transparent tie-breaking: equal ETA → shorter distance → more capabilities → key | Covered |
| *(extra)* Unverified organisations and no-route candidates | › drops candidates with no drivable route and never trusts unverified organisations | Covered |

### 3.3 Full application tests

| Spec requirement | Test(s) | Status |
|---|---|---|
| User registration | `api.test.ts` › registers, reads profile, refreshes and logs out; › rejects duplicate emails, weak passwords and wrong credentials | Covered |
| Provider registration | › keeps new providers hidden until an admin verifies them (enforced by the backend) | Covered |
| Admin verification | same test (`PUT /api/admin/providers/:id/verify`); › blocks anonymous and non-admin access to admin APIs | Covered |
| Login and logout | › registers, reads profile, refreshes and logs out (logout, then the refresh is rejected with 401); › supports independent per-tab sessions…; › rejects … wrong credentials; login is also used by every other API test | Covered |
| Request creation | › creates a request, offers it to the top provider, and the provider accepts; › supports guest requests with a private tracking token | Covered |
| Provider acceptance | same test (a second accept returns 409); `realtime.test.ts` › delivers offer, acceptance… | Covered |
| Live status updates | `realtime.test.ts` › delivers offer, acceptance and live tracking events to the right devices only (`request:updated`, `notification`); › pushes new offers to the provider dashboard in real time | Covered |
| Location updates | `api.test.ts` › tracks location updates, updates ETA, detects deviation and arrival, then completes; › simulates vehicle movement along the route in demo mode; `realtime.test.ts` (the phone sees the vehicle move) | Covered |
| Route calculation | › computes a Dijkstra route on the real road graph and records it; › rejects locations outside the loaded road network | Covered |
| Request cancellation | › supports guest requests… (guest cancel); `realtime.test.ts` (the provider device receives CANCELLED); › does not let other users… (cancel by a stranger returns 403) | Covered |
| Unauthorized access | › blocks anonymous and non-admin access to admin APIs; › blocks normal users from provider APIs; › does not let other users or unrelated providers see a request; `realtime.test.ts` › rejects sockets with an invalid token, and the stranger's subscription is refused | Covered |
| Mobile and laptop synchronisation | `realtime.test.ts` › delivers offer, acceptance and live tracking events to the right devices only | **Partial.** Two socket clients in one process stand in for the devices. Real devices over Wi-Fi were exercised only in the manual check in section 5, which used a Node script, not real browsers. |

### 3.4 Performance evaluation requirements

| Spec requirement | Where measured | Status |
|---|---|---|
| Dijkstra execution time | `docs/performance-results.md` §1 | Measured |
| Provider matching response time | §2 | Measured |
| Route calculation time | §2 | Measured |
| Socket event delivery | §4 (loopback) | Measured, loopback only |
| End-to-end request → acceptance | §4 (loopback, instant scripted accept) | Measured, system latency only |
| Compare the four selection strategies | §3 | Measured inside the simulated model (see section 4) |

**Requirements not covered by automated tests:**

- Real-browser UI behaviour: map rendering, geolocation permission prompts, responsive layout, and HTTPS on a phone.
- The `resource` requirement through the API (see section 3.2).
- Behaviour of in-memory offer timers and tracking sessions across a server restart (`restoreOfferTimers`, `resumeActiveSessions`). This code exists but no test exercises it.
- The Mapbox comparison call. No token is configured in tests, so `externalComparison` is always `null`.

---

## 4. Performance results (summary of `docs/performance-results.md`)

The figures below are copied from `docs/performance-results.md`, which was regenerated by `npm run bench` after the default road network changed to `pune-vit`.

**Environment:** generated 2026-12-19T11:54:16Z on an Intel Core i7-6700T @ 2.80 GHz (8 logical cores), Node v24.16.0, win32. The road graph was `pune-vit`: |V| = 20,710, |E| = 25,339 roads (46,873 directed arcs), with a largest SCC of 20,585 nodes.

| Measurement | Runs | Mean | Median | p95 |
|---|---|---|---|---|
| Dijkstra point-to-point (early exit) | 500 | 11.86 ms | 11.45 ms | 23.12 ms |
| Dijkstra full single-source | 100 | 23.61 ms | 22.90 ms | 32.85 ms |
| Full provider matching (load, filter, Dijkstra per candidate, rank) | 60 | 130.90 ms | 135.83 ms | 212.82 ms |
| One route calculation (nearest-node lookup and geometry included) | 555 | 14.09 ms | 14.57 ms | 23.97 ms |
| Socket.IO round trip (loopback) | 100 | 0.31 ms | 0.25 ms | 0.60 ms |
| HTTP create request → provider receives `offer:new` | 20 | 67.15 ms | 61.92 ms | 112.06 ms |
| Create → offer → accept → user receives ACCEPTED | 20 | 76.88 ms | 67.04 ms | 136.68 ms |

Nodes settled per point-to-point query: a mean of 10,590 (median 10,870) out of 20,710. Unreachable pairs: 0/500. The pairs are drawn from the SCC, so 0/500 is what SCC snapping guarantees by design.

**Strategy comparison** (60 random incidents, 11 demo ambulances, simulated PEAK snapshot with seed 7):

| Strategy | Mean modelled response (s) | Median (s) | p95 (s) | Choice differs from strategy 4 |
|---|---|---|---|---|
| 1. Straight-line nearest | 1019 | 901 | 2075 | 18/60 |
| 2. Shortest road distance | 899 | 818 | 1603 | 2/60 |
| 3. Fastest free-flow time | 902 | 818 | 1603 | 5/60 |
| 4. Fastest traffic-adjusted time | 897 | 818 | 1603 | 0/60 |

**How to read the comparison.** Every strategy's chosen unit is scored with the **same simulated traffic-adjusted model** that strategy 4 optimises. Strategy 4 is therefore **optimal by construction**: it cannot lose under this evaluation, and its 0/60 "differs" count is guaranteed. The 122 s (12.0 %) gap to straight-line selection shows how often, and by how much, simpler heuristics pick a slower unit **inside our model**. It is **not** evidence of real-world response-time improvement, because no real traffic or real dispatch data was used.

The loopback figures exclude Wi-Fi latency. The end-to-end row uses a script that accepts instantly, so it measures system latency, not human response time.

---

## 5. Manual end-to-end check (2026-12-19)

> **Note:** this check was performed on the **previous** default road graph, `pune-central` (|V| = 5,450), with the earlier, smaller seed. The positions, ETAs and distances below therefore come from that graph and will differ on the current `pune-vit` graph. It has not been repeated on `pune-vit`.

**Setup:** the backend and Vite dev server ran on the development laptop. The check went through the **LAN address via the Vite proxy**, `http://192.168.31.162:5173`, so all `/api` and Socket.IO traffic took the same path a phone on the same Wi-Fi would use. A Node script played **two devices**: the user, and the provider's dispatcher. Each had its own login and its own Socket.IO connection.

| # | Step | Observed result |
|---|---|---|
| 1 | The user searched category **MEDICAL** with capability **ALS** at the centre of the (previous `pune-central`) road network | Ranked list: **AMB-103 (385 s, 2,558 m)** above **AMB-101 (674 s, 4,636 m)** |
| 2 | The user created the request | Status **OFFERED**. The dispatcher's socket received **`offer:new`** for AMB-103 with an ETA of **385 s** |
| 3 | The dispatcher accepted | Status **ACCEPTED**. The destination was set to **"Demo Riverside Hospital — Main Campus"** (a fictional demo facility). The tracking ETA was **385 s** |
| 4 | The server simulation was started at **30×** speed | The user's socket received **6 `tracking:update` events in 6 s**. The last showed an ETA of **235 s** and **1,631 m** remaining. The status moved **ACCEPTED → EN_ROUTE** |
| 5 | Clean-up | The request was cancelled |
| 6 | HTTPS mode | `npm run dev:https` (`vite --mode https`) served `/api/health` and `/emergency` over **https** on the LAN IP, with a self-signed certificate |

**What this check shows:** the ranking order is by road ETA, the tracking ETA at acceptance equals the ranking ETA, offers and tracking events cross the LAN through the proxy, and the simulated vehicle's ETA counts down. The movement and traffic were **simulated**. The organisations and units are fictional.

**What it does not show:** no person used a real phone browser, GPS permission prompts were not exercised, and the map UI was not inspected visually during this run.

### 5.1 Ranking check at VIT Pune on the current graph (2026-12-19)

On the current `pune-vit` graph, the ranking was checked at the VIT Pune (Bibwewadi) campus (18.46377, 73.86821) using an in-memory database with the seeded demo data. No request was created and no devices were involved.

| Search | Result (ETA / road distance) | Excluded | Time |
|---|---|---|---|
| MEDICAL | RR-303 2.7 min / 0.7 km, RR-301 5.7 min / 1.5 km, RR-302 6.5 min / 2.3 km, AMB-104 6.7 min / 1.8 km | 2 | 54 ms |
| MEDICAL + ALS | RR-303, RR-301, AMB-104, AMB-103 8.4 min / 3.0 km | 6 | |
| FIRE | FIRE-3 6.2 min | | |
| POLICE | PATROL-3 5.9 min | | |
| ROADSIDE | TOW-3 7.8 min | | |
| HOSPITAL | Demo Lakeview Medical Centre 2.7 min / 0.8 km | | |
| BLOOD_BANK | Demo LifeStream Blood Centre 3.5 min | | |

All of these organisations and units are fictional. In this check the recommended unit, RR-303, was also the straight-line-nearest eligible ambulance, so the example does not show road ETA overturning straight-line order.

---

## 6. Defects and gaps found while preparing this report

Items 2–3 were fixed in code after this report was drafted; items 1 and 4 remain open:

1. **The resource requirement is never supplied (functional gap).** `eligibilityReasons()` in `matching.ts` supports `req.resource`, but no caller sets it: not `createRequest`, not `/api/routes/optimize-providers`, and not `rankDestinationHospitals`. As a result, the destination-hospital choice ignores declared resource statuses such as an ICU reported UNAVAILABLE. It filters only on verification, availability, open status, emergency department, specialty and service area.
2. **Fixed after this report:** the misleading comments in `startTracking()` and on `POST /api/routes/compare` were corrected (a phase change deliberately does not resume simulation; the compare endpoint returns straight-line, shortest-distance and fastest-time routes). The compare endpoint now calls Mapbox only for signed-in users, and the refresh cookie is `Secure` when `NODE_ENV=production`. All 51 backend tests still pass.
3. **Fixed** (see item 2).
4. **Minor:** `compareRanked()` treats ETAs within 1 s as equal. A tolerance-based comparator is not strictly transitive, so with three or more candidates within about 1 s of each other the sort order could depend on input order. This has no practical effect at the scale of the demo.

---

## 7. Manual UI test checklist

This checklist is for a person testing in real browsers (a laptop and a phone on the same Wi-Fi). **These items have not all been verified in a real browser.** Tick them during the demo rehearsal.

**Setup**

- [ ] Backend running (`cd backend && npm run dev`). Frontend running (`cd frontend && npm run dev:https`).
- [ ] The phone opens `https://<laptop-LAN-IP>:5173` and the self-signed certificate warning is accepted.
- [ ] The landing page shows the **academic prototype** disclaimer and the **112** emergency strip (with 108, 101 and 100).

**User (phone)**

- [ ] Register a new user account. Log out and log back in.
- [ ] Open "Get help" and choose MEDICAL. The browser asks for location permission. Allowing it centres the map, and denying it falls back to manual map selection.
- [ ] A location outside the Pune coverage area shows the "outside the road network" message and the emergency number.
- [ ] The provider list shows ETA, distance, the recommendation reason, a **Demo** label and an "updated" timestamp. Excluded providers show their reasons.
- [ ] The simulated-traffic label is visible wherever traffic affects an ETA.
- [ ] Create a request. Its status shows "Offered" with a countdown or waiting state.
- [ ] A guest request (not logged in) works and the private tracking link opens on another device.

**Provider (laptop, separate tab or browser)**

- [ ] Log in as a demo provider owner or dispatcher. The new offer appears **without a page refresh**, with a sound or visual alert.
- [ ] Reject the offer. On the user's phone, the request moves to the next provider.
- [ ] Accept the next offer. The user's phone switches to "Accepted" within about 1–2 s and shows the unit and destination hospital.
- [ ] Start the simulation. The unit marker moves along the road and the ETA counts down on **both** devices, labelled "Simulated".
- [ ] Share real GPS from a phone logged in as the driver. The simulation stops, and the source shows GPS.
- [ ] Move off the route (or place the unit manually away from it). The route is redrawn (re-routed).
- [ ] Arrival is detected near the incident. Mark "Transporting" and then "Completed".
- [ ] Update facility resources. The new timestamp is shown to users.

**Admin**

- [ ] A new provider registration appears as pending, and is hidden from users until verified.
- [ ] Create a traffic snapshot (PEAK plus a hotspot). The congestion overlay appears, and an active route's ETA changes, with the trigger "traffic update".
- [ ] The audit log shows verification and traffic actions.

**General**

- [ ] Layout works at phone width (about 375 px) and laptop width.
- [ ] Two tabs on one laptop can hold different roles at the same time (per-tab sessions).
- [ ] Cancelling a request frees the unit and notifies the provider.
- [ ] Keyboard navigation and focus are visible on the main forms. No formal accessibility audit has been done.
