# Project limitations

This document lists the limitations of ResponLink honestly, grouped by theme. Each item was checked against the code. The file or setting it rests on is named in brackets. The list ends with future work.

---

## 1. Scope and status

1. **This is an academic prototype, not an emergency service.** ResponLink is not integrated with **112 / ERSS**, **108** ambulance services, or any government or private dispatch system. It cannot summon real help. Every page shows the emergency numbers in a strip at the top: 112, 108, 101 and 100 for India, configurable by `COUNTRY` (`backend/src/config.ts`, `EmergencyStrip` in `frontend/src/layouts/AppShell.tsx`). The footer states "Academic prototype". When no provider is available, the user is told to call the emergency number.
2. **All demo organisations are fictional.** Hospitals, ambulance operators, fire, police and roadside providers in the seed data are invented. They carry an `is_demo` flag and a "Demo" label in the UI. Names such as "Demo Riverside Hospital — Main Campus" are placeholders and do not refer to real institutions.
3. **There is no clinical function.** The platform does not triage, diagnose or advise treatment. Capability codes such as ALS and BLS are matching labels only.
4. **The system has not been validated in real operations.** All evaluation is computational, loopback or a scripted LAN check (`docs/testing-report.md`). On the evidence criteria of Heidarieh Kohan et al. (2026), ResponLink would rate at most "Partially" for data authenticity and for practical applicability.

## 2. Geographic coverage and road model

5. **Coverage is limited to one box of Pune.** The road graph covers only the bounding box 18.420–18.530 N, 73.815–73.920 E (about 12 × 11 km around VIT Bibwewadi). Requests outside it return 422 OUTSIDE_COVERAGE, so a real phone GPS fix elsewhere needs manual location, or a re-import with your own bounding box through `npm run import:osm`. The larger graph also makes routing slower than on the earlier 5,450-node extract (see performance-results.md).
6. **Speeds are modelled, not measured.** Free-flow speed is the OSM `maxspeed` tag (capped at the class default + 20 km/h) or a road-class default, for example 20 km/h for residential roads and 40 km/h for primary roads (`scripts/import-osm.ts`). 4,088 of the 7,145 edges use the 20 km/h residential default.
7. **Turn restrictions, turn costs, signals and intersection delays are not modelled.** OSM turn-restriction relations are not imported. Every junction can be passed in any legal arc direction at zero cost. Emergency-vehicle privileges, such as using the wrong carriageway or signal priority, are not modelled either.
8. **Access legs are straight lines at 12 km/h.** The distance from a point to its nearest routable junction, and from the last junction to the destination, is a haversine straight line costed at `OFF_NETWORK_SPEED_KMPH` = 12 km/h (`routingEngine.ts`). Near the edge of coverage this leg can be long (the nearest-node search goes up to 12 grid rings, about 5 km) and it ignores buildings and rivers.
9. **Some junctions are not snapping targets.** Only the 20,585 nodes in the largest strongly connected component are used for snapping. The other 125 are routable through, but a point next to one snaps to a slightly farther junction (`scc.ts`).
10. **OSM data quality.** OpenStreetMap is crowd-sourced and can have missing or wrong roads, one-way tags or speed limits. The extract is a snapshot (OSM timestamp 2026-12-19T10:13:51Z) and is not refreshed automatically.

## 3. Traffic

11. **Traffic is simulated. There is no live feed.** Dijkstra's traffic factors come only from the deterministic simulator (`integrations/traffic/simulatedTraffic.ts`): presets, a hashed jitter per edge, and admin-placed hotspots. The UI and API label this with *"Traffic speeds are SIMULATED for demonstration. They are not live traffic measurements."* No ETA in ResponLink reflects real road conditions.
12. **Mapbox is used for comparison only, and is optional.** When `MAPBOX_TOKEN` is set, `POST /api/routes/compare` adds a Mapbox `driving-traffic` ETA, labelled with its source and time. It is never fed into Dijkstra, because Mapbox does not return per-edge speeds for our graph. Whether Mapbox has live traffic coverage in Pune was **not verified**. The external call is only made for signed-in users, so anonymous visitors cannot spend Mapbox quota; signed-in users are limited only by the general rate limit.
13. **There is one global snapshot, and it is the same in both directions.** Only one traffic snapshot is active at a time. A two-way road receives the same factor in both directions.
14. **Pending offers are not re-ranked.** When traffic changes, active tracking sessions are re-routed (`recalculateAll('TRAFFIC_UPDATE')`). Requests still in `OFFERED` keep the candidate order and ETAs computed when they were created (`candidates_json`, top `MAX_OFFER_ROUNDS` = 5).

## 4. Data provided by providers

15. **Availability and hospital resources are self-declared.** Organisation availability, unit status, facility status, specialties and resources (AVAILABLE, LIMITED, UNAVAILABLE or UNKNOWN) are whatever the provider last entered. Each value is shown with its `updatedAt` timestamp, and changes are logged in `availability_records`. **No bed counts are invented**, and nothing is checked against a real registry such as the Health Facility Registry (HFR).
16. **Resource requirements are not used when choosing a destination hospital.** The matching code can exclude a facility whose required resource is UNAVAILABLE, and this is unit-tested. However, no API path supplies a resource requirement (`createRequest`, `/api/routes/optimize-providers` and `rankDestinationHospitals` never set `resource`). The destination hospital is therefore chosen on verification, availability, open status, emergency department, specialty, service area and road ETA only. *(Reported as a gap; the code was not changed.)*
17. **Verification is manual.** An administrator marks an organisation as verified. Documents are not checked automatically against any licensing authority.

## 5. Architecture and operations

18. **The backend runs as a single process with in-memory state.** Tracking sessions, the server-side vehicle simulator and offer-expiry timers live in process memory (`trackingService.ts` `sessions`, `requestService.ts` `offerTimers`). On boot they are **restored from the database** (`resumeActiveSessions()`, `restoreOfferTimers()` in `bootstrap.ts`), but a running simulation does not resume. Socket.IO uses no shared adapter. There is **no horizontal scaling**: running two backend instances would split rooms and duplicate timers.
19. **`node:sqlite` is still a release-candidate API.** The data layer uses Node's built-in `node:sqlite` (`db/database.ts`), which is still a release-candidate API in Node 24. It needs Node ≥ 22.13 and may change. SQLite also limits concurrent write throughput.
20. **The HTTPS certificate is self-signed.** `npm run dev:https` uses `@vitejs/plugin-basic-ssl`. Browsers show a certificate warning that must be accepted on every device. HTTPS is needed only because mobile browsers allow GPS only in a secure context.
21. **The main JavaScript chunk is about 675 kB.** `frontend/dist/assets/index-*.js` is 674,626 bytes (minified, before gzip). Page components are already split into separate lazy-loaded chunks, but the first load on a slow mobile connection is still heavy.
22. **Network and dependencies.** Map tiles and the optional address search need internet access. The routing itself works offline.

## 6. Security and privacy

23. **The refresh token is readable by JavaScript.** To allow independent per-tab sessions (for example provider and admin side by side on one laptop), the refresh token is returned in the response body and kept in `sessionStorage` (`frontend/src/services/api.ts`). It is also set as an `httpOnly` cookie. This is a deliberate trade-off. Compared with a cookie-only design, a successful XSS attack could steal the refresh token. Mitigations: short access-token lifetime (15 min), rotation with reuse detection, and the tab-scoped storage.
24. **The refresh cookie is `Secure` only in production.** In development it is not marked `Secure`, so that it also works over the plain-HTTP LAN demo; with `NODE_ENV=production` it is `Secure`, and the deployment must then be served over HTTPS.
25. **There is a development JWT secret fallback.** Without `JWT_SECRET`, a fixed development secret is used. Production mode refuses to start without one (`config.ts`), but demo deployments must set it.
26. **Location precision.** An incident's precise location is shared only with the provider currently offered the request and the assigned provider (tested). It is still stored unencrypted in SQLite.

## 7. Communication and user experience

27. **Notifications are in-app only.** Notifications are stored in the database and pushed over Socket.IO (`services/notifications.ts`). There is **no SMS, voice or push notification**. A provider who does not have the dashboard open will not see an offer, which then expires after 60 s and moves to the next provider. The dashboard plays a short Web Audio tone.
28. **The public Nominatim service has a usage policy.** Address search calls `nominatim.openstreetmap.org` server-side. Results are cached, the server throttles to about one request per second, and it sends a User-Agent. The public service's usage policy forbids heavy use, so a real deployment needs its own geocoder or a commercial one (`NOMINATIM_URL`, set it to empty to disable).
29. **There has been no accessibility audit and there is no internationalisation.** Some ARIA attributes are present, but no WCAG audit was done. The UI is English-only, and there is no Hindi or Marathi.
30. **Frontend testing is shallow.** There are 9 automated frontend tests (helpers and UI primitives). Page flows, maps and geolocation have no automated browser tests (`docs/testing-report.md`, section 3).

## 8. Evaluation method

31. **The strategy comparison is circular.** In `docs/performance-results.md` §3, every strategy's choice is scored with the same simulated traffic model that the "traffic-adjusted Dijkstra" strategy minimises, so that strategy is optimal **by construction**. The 41 s (7.3 %) difference to straight-line selection describes our model, not real-world response times. No improvement claim beyond this is made.
32. **The 0/500 unreachable result is by design.** The Dijkstra benchmark draws its random pairs from the largest SCC, so 0/500 unreachable is guaranteed and is not an independent measurement. The earlier figure of 5/500 unreachable, measured before SCC snapping, is not reproduced in the current benchmark file.
33. **Latency figures are loopback.** Socket and end-to-end latencies were measured on one machine and exclude Wi-Fi. The scripted provider accepts instantly.
34. **The demo fleet is small.** The comparison uses 5 demo ambulances and 60 random incidents. Results at city scale (hundreds of units) were not measured.

## 9. Research caveats (from `docs/research/`)

35. **Starter paper 6 (Essus, De La Fuente & Venkitasubramanian, 2024) could not be read.** ScienceDirect and SSRN refused automated access, and no abstract is indexed. It is described **only through its summary in the 2026 BMC Emergency Medicine review** by Heidarieh Kohan et al. Its algorithms, dataset and limitations are not reported.
36. **Starter paper 7 (Heidarieh Kohan, Parvaresh & Nasr Isfahani, 2026) has no volume or article number yet** (published online 17 December 2026). The author name order is uncertain. Crossref splits the names as "Kohan, Amir Heidarieh" and "Isfahani, Mehdi Nasr", while `references.md` treats "Heidarieh Kohan" and "Nasr Isfahani" as compound surnames, and `references.bib` follows Crossref. Confirm against the article's "Cite this article" box before submission.
37. **Starter paper 8 (Vijaya Lakshmi et al., 2023) is a conference proceedings chapter** (ICBDS 2022, Atlantis Press), not a journal article. Its author surname order also needs confirming.
38. **Some quoted numbers should be re-checked against the PDFs before submission:**
    - Hao, Wang & Yang (2024), which was read only in part ("Full text (partial)");
    - Alamri (2023), the 0.70 saturation factor;
    - Luan & Jiang (2024): 1.5 km longer, 3.7 min faster, 3.2 min less delay, and the 12 %, 31 % and 21 % ratios.
39. **Several claims about the product and government landscape were not verified:**
    - the content of the ERSS web pages (the MHA pages returned HTTP 403 or redirects, and the ERSS 2.0 guidelines PDF was located but not read);
    - whether 108 or ERSS offer callers live tracking of responder vehicles;
    - whether the Health Facility Registry (HFR) exposes real-time bed or resource availability;
    - whether Mapbox has live traffic coverage in Pune.

    `existing-solutions-comparison.md` marks each of these "not verified". That means it could not be confirmed, not that the feature is absent.
40. **The search was narrow.** The literature search used Crossref keyword search (top 15 per query, journal articles only). Four papers were assessed from abstracts only. Relevant studies have very likely been missed (`research-methodology.md` §7).

**Consistency check of `docs/research/*.md`.** The headline figures agree across `literature-review.md`, `research-gap.md`, `research-methodology.md` and `references.md`: 78 studies; 6 of 78 (7.7 %) in live use; 12.8 % substantive validation; 7 destination-selection studies; 35 % of papers optimising both legs; 8 starter papers plus 8 additional papers; 4 abstract-only papers plus 1 secondary-only paper. One wording issue was found and fixed: section 1 of `literature-review.md` was headed "Starter papers (verified)" although entry 1.6 (Essus et al.) is secondary-only. It is now headed "Starter papers (bibliographic metadata verified)".

---

### Known minor issues (open)

- **Drivers see offers.** `offer:new` goes to every staff member of the organisation, including drivers. Drivers therefore see the incident location of offers they cannot accept, although they are staff of the organisation being offered the request.
- **Category can't be changed after creation.** `PUT /api/units/:id` accepts `categoryCode` but does not change it. A vehicle's service category is fixed once the vehicle is created.
- **Two payload shapes for `unit:updated`.** The event sometimes carries a full unit view and sometimes only `{ unitId, status }`. The frontend just reloads on either shape.
- **Project structure differs from the spec's suggestion.** It does not follow the layout suggested in spec §19 (`frontend/src/features/`, `integrations/maps`, `integrations/notifications`). The spec allows adapting it, and the equivalent code lives in `pages/`, `components/map/` and `services/notifications.ts`.

## 10. Future work

1. **Real traffic:** use a provider that exposes per-segment speeds that can be matched to OSM ways (for example a probe-data or traffic-tile service with map matching), so that real data can become Dijkstra weights under the same validation. Keep the snapshot id on every route.
2. **Official integration:** explore interfaces with 112 / ERSS and 108 operators, which would need formal agreements, and with the Health Facility Registry for verified facility data.
3. **Wider coverage:** support multi-city graphs, automated OSM refresh, and loading graphs by region. Model turn restrictions with an edge-based graph and add junction costs.
4. **Faster routing at scale:** use A\* with a travel-time-admissible heuristic, or contraction hierarchies, for large graphs. Use a multi-source Dijkstra (one reverse search from the incident) instead of one search per provider.
5. **Use resource requirements end to end:** pass required resources (ICU, blood group and so on) from the request form into provider and destination-hospital matching, and re-rank pending offers when traffic or availability changes.
6. **Scalability:** move to PostgreSQL with PostGIS, use a Socket.IO Redis adapter, and keep timers and sessions in a shared store so the backend can run as several instances.
7. **Notifications:** add SMS or WhatsApp and web-push notifications for offers and status changes.
8. **Security hardening:** use cookie-only refresh tokens with a CSRF token, set `Secure` cookies behind HTTPS, add a Content-Security-Policy review, and commission a third-party penetration test.
9. **Quality:** run a WCAG 2.2 accessibility audit, add Hindi and Marathi localisation, write Playwright end-to-end tests across phone and laptop viewports, and split the main JS bundle.
10. **Evaluation:** run a field trial with recorded GPS traces, and compare predicted and observed travel times against an independent ground truth rather than the model itself.
11. **Research:** re-check quoted figures against the PDFs, obtain the full text of Essus et al., confirm the author name orders, and widen the search to Scopus, IEEE Xplore and conference proceedings.
