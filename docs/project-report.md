# ResponLink: Emergency Service Coordination and Smart Routing over a Real Road Graph

**Project report: Discrete Mathematics / Graph Theory course project**

| | |
|---|---|
| **Students** | `[Student name 1]` (Roll No. `[ ]`), `[Student name 2]` (Roll No. `[ ]`), `[Student name 3]` (Roll No. `[ ]`), `[Student name 4]` (Roll No. `[ ]`) |
| **Class / Division** | `[ ]` |
| **Guide** | `[Guide name, designation]` |
| **Department** | `[Department]` |
| **Institution** | `[Institution name]` |
| **Academic year** | `[ ]` |
| **Date of submission** | `[ ]` |

> **Academic prototype disclaimer.** ResponLink is an academic prototype built for a Discrete Mathematics course. It is **not** an emergency dispatch system and must not be relied on in a real emergency. Every organisation, hospital, vehicle and account in the demonstration data is **fictional** and is marked "Demo". Road traffic is **simulated**. The system is not connected to ERSS-112, the 108 ambulance services or any hospital. **In an emergency in India, call 112.**

Companion documents (written separately, with more detail): [architecture.md](architecture.md), [database-design.md](database-design.md), [api-documentation.md](api-documentation.md), [algorithm-explanation.md](algorithm-explanation.md), [testing-report.md](testing-report.md), [project-limitations.md](project-limitations.md), [performance-results.md](performance-results.md), and the research folder [research/](research/).

---

## Table of contents

1. [Abstract](#1-abstract)
2. [Introduction](#2-introduction)
3. [Problem statement](#3-problem-statement)
4. [Existing system](#4-existing-system)
5. [Proposed system](#5-proposed-system)
6. [Objectives](#6-objectives)
7. [Scope](#7-scope)
8. [Literature review](#8-literature-review)
9. [Research gap](#9-research-gap)
10. [Proposed contribution and uniqueness](#10-proposed-contribution-and-uniqueness)
11. [Functional requirements](#11-functional-requirements)
12. [Non-functional requirements](#12-non-functional-requirements)
13. [Graph Theory concepts](#13-graph-theory-concepts)
14. [Mathematical graph representation](#14-mathematical-graph-representation)
15. [Dijkstra algorithm](#15-dijkstra-algorithm)
16. [Pseudocode](#16-pseudocode)
17. [Algorithm complexity](#17-algorithm-complexity)
18. [System architecture](#18-system-architecture)
19. [Database design](#19-database-design)
20. [API design](#20-api-design)
21. [Traffic and location integration](#21-traffic-and-location-integration)
22. [System workflow](#22-system-workflow)
23. [UI screenshots placeholders](#23-ui-screenshots-placeholders)
24. [Test cases](#24-test-cases)
25. [Performance evaluation](#25-performance-evaluation)
26. [Limitations](#26-limitations)
27. [Future scope](#27-future-scope)
28. [Conclusion](#28-conclusion)
29. [References](#29-references)

---

## 1. Abstract

During an emergency, the person in need usually has to decide who to call, and the responding organisation has to decide which vehicle to send and by which road. ResponLink is a web platform that brings these decisions into one workflow for six kinds of provider: ambulance operators, hospitals, fire and rescue, police and public safety, roadside assistance, and blood banks. Provider organisations register and are verified by an administrator. They then declare their availability and, separately, their capabilities. A person reporting an emergency chooses a category and a location, and the platform ranks only verified, available and capable providers by **estimated road travel time**.

The routing core is an in-house implementation of **Dijkstra's shortest-path algorithm** (Dijkstra, 1959) with a binary min-heap and lazy deletion. It runs over a directed, weighted road graph of south-central Pune, roughly centred on the VIT Pune (Bibwewadi) campus, extracted from OpenStreetMap (|V| = 20,710 intersections, |E| = 25,339 road segments stored as 46,873 directed arcs). The weight of a road segment is its travel time, w(e) = length(e) / (speed(e) × trafficFactor(e)). One-way streets are modelled as single arcs. Kosaraju's strongly-connected-components algorithm restricts location snapping to the largest strongly connected component (20,585 nodes), so every snapped pair of points is mutually reachable. Requests are offered to providers one at a time in ETA order over Socket.IO, and an accepted unit is tracked live on laptops and phones on the same local network. The tracking uses browser GPS or a server-side movement simulation, and the remaining route is recomputed with Dijkstra when the vehicle deviates or the traffic changes.

On the development machine, a point-to-point Dijkstra query on the Pune graph took a mean of 11.86 ms (p95 23.12 ms), and full provider matching took a mean of 130.90 ms. All 51 backend and 9 frontend automated tests passed. Traffic is simulated, so the strategy comparison in this report measures behaviour **inside the simulated model only**; it is not evidence about real-world response times.

## 2. Introduction

Response time matters in medical, fire and safety emergencies. Two parts of the delay can be studied with discrete mathematics: choosing **which** responder to send, and choosing **which route** it should drive. Both reduce to questions about a weighted graph. The road network is a graph whose vertices are intersections and whose edges are road segments. "Which responder arrives first?" is a shortest-path question asked once for each candidate, and "which route?" is the shortest path itself.

A common shortcut is to pick the responder that is closest in a straight line. On a real street network this can be wrong: rivers, one-way streets, missing links and congested arterial roads all make the road distance and the travel time differ from the straight-line distance. Recent literature makes the same point. Travel time rather than distance is the dominant edge cost in emergency-vehicle routing studies (Hao et al., 2024), and under congestion the fastest route can be longer than the shortest one (Luan & Jiang, 2024).

ResponLink is a product-oriented application of these ideas. A user sees "ambulance in 7 minutes", not "Dijkstra". Underneath, every ETA, ranking and live route comes from a Dijkstra implementation written from first principles over a real OpenStreetMap road graph. This report describes the product, the graph model, the algorithm and its complexity, and the system around it, and it evaluates the routing core with measurements taken on the project itself.

## 3. Problem statement

Design and build a platform that, for a reported emergency at a location *p* inside a bounded urban area, does the following:

1. identifies the provider organisations that are **verified**, **currently available**, **capable** of the requested service (required capabilities, specialty, or resource) and whose **service area covers** *p*;
2. ranks them by **estimated road travel time** to (or from) *p*, computed on a directed, weighted road graph whose weights reflect road speed and the current traffic condition;
3. offers the request to the best-ranked provider, and moves to the next one if it declines or does not answer in time;
4. for ambulance responses, also selects a destination hospital whose **declared** specialties match the incident, again ranked by road travel time;
5. lets the requester, the provider and the administrator follow the response **live**, with ETAs recomputed as the vehicle moves.

The shortest-path computation must be implemented in-house, must reject invalid (negative, infinite or non-numeric) weights, and must handle one-way streets, unreachable nodes and ties correctly.

## 4. Existing system

ResponLink sits alongside several existing systems. The comparison below summarises [research/existing-solutions-comparison.md](research/existing-solutions-comparison.md). It is about **positioning, not criticism**: "not verified" means a capability could not be confirmed from an accessible source, not that it is absent.

| System | What its own sources document | Relationship to ResponLink |
|---|---|---|
| **ERSS – Dial 112 (India)** | A single emergency number that "will combine Police, Fire, Health and other helplines through an Emergency Response Centre in the State", with "computer aided dispatch of field resources to the location of distress", reachable by call, SMS, e-mail and the 112 India app (PIB, 2019a, 2019b). | Government call-centre integration. ResponLink does not integrate with it; its 112 fallback is a static safety message. |
| **108 ambulance services** | EMRI Green Health Services coordinates emergencies "through a toll free number 108/112" in PPP mode (EMRI Green Health Services, n.d.). In Maharashtra, MEMS runs 937 ambulances (233 ALS, 704 BLS) from an Emergency Response Centre at Aundh Chest Hospital, Pune, with a target average response time of 20 minutes urban and 30 minutes rural (Sabnis, 2022). | Large, centrally dispatched, single-operator fleets. ResponLink does not replace or compete with them. |
| **Google Maps / Waze** | Directions with estimated traffic and alternative routes, a traffic layer, and real-time location sharing (Google, n.d.-a, n.d.-b, n.d.-c). Waze uses crowd-sourced, real-time traffic information (Waze, n.d.). | Mature consumer navigation. Provider registration, availability and request acceptance are not documented features. |
| **Private aggregator (example: RED.Health)** | Marketing claims of instant ambulance booking, "Live ambulance tracking", and partnered hospitals (RED.Health, n.d.). Not independently verified. | Single-company booking. |
| **ABDM Health Facility Registry** | A registry of "verified healthcare facilities such hospitals, clinics, pharmacies, blood banks etc.", with 5.36 lakh facilities registered as of 20 July 2026 (PIB, 2026a, 2026b). | Verified national registry. Real-time resource availability and dispatch integration were not verified. |
| **Mapbox Directions (`driving-traffic`)** | A routing API whose traffic profile "factors in current and historic traffic conditions" (Mapbox, n.d.). | Used by ResponLink **only** as an optional comparison ETA, never as the router. |

**Observed limitation of the existing landscape.** The sources reviewed do not document, in one publicly described workflow, the full chain of heterogeneous provider registration, verification, separate availability and capability declarations, travel-time ranking with a transparent algorithm, provider acceptance and live tracking. That is a statement about public documentation, not a claim that such integration exists nowhere.

## 5. Proposed system

ResponLink is a full-stack web application with three roles:

- **User (requester).** Picks an emergency category (Medical, Ambulance, Fire & rescue, Police & public safety, Roadside, Hospital / emergency facility, Blood bank), sets the location by GPS, address search or a map click, and sees eligible providers ranked by road ETA, each with its route drawn on the map. The user can send a request, signed in or as a guest with a private tracking token, and follow the responder live.
- **Provider.** Registers an organisation (pending verification), sets availability (AVAILABLE, BUSY, UNAVAILABLE, OFFLINE), declares capabilities, service areas, facilities, specialties and resources, manages units and staff, and receives incoming offers in real time with a countdown to accept or decline. A driver's phone can share GPS during a response.
- **Administrator.** Verifies, rejects or suspends providers, manages service categories and users, views analytics and audit logs, and controls the **simulated** traffic snapshot (presets and congestion hotspots).

The core is a routing engine that loads the OSM road graph into an adjacency list, applies the active traffic snapshot to the edge weights, snaps coordinates to the nearest routable road node, and runs Dijkstra. A matching module filters candidates, routes each one, and ranks them. A request module offers the request to one provider at a time, and a tracking module projects live positions onto the current route and re-runs Dijkstra on deviation or traffic change.

**Technology.** Backend: Node.js, TypeScript, Express 5, Socket.IO, Zod validation, JWT authentication with bcrypt password hashing, and SQLite through Node's built-in `node:sqlite`. Frontend: React 19, TypeScript, Vite, Tailwind CSS, Leaflet with OpenStreetMap tiles, and the Socket.IO client. Tests: Vitest.

## 6. Objectives

1. Model a real urban road network as a directed, weighted graph, and explain the model with standard graph-theory concepts.
2. Implement Dijkstra's algorithm from first principles, with a binary min-heap priority queue, weight validation and path reconstruction, and verify it with automated tests that include a brute-force cross-check.
3. Use travel time, adjusted by a clearly labelled traffic factor, rather than straight-line distance to rank emergency providers.
4. Build a working multi-organisation workflow: registration, administrator verification, availability, capability matching, request offers, acceptance and completion.
5. Support two-leg ambulance responses (unit to incident, then incident to a suitable hospital) with the same routing engine.
6. Demonstrate live, multi-device tracking with ETA re-computation over a local network.
7. Measure the routing core's performance on the real graph and report the results honestly, including their caveats.

## 7. Scope

**In scope**

- A bounded area of Pune roughly centred on the VIT Pune (Bibwewadi) campus: bounding box 18.420–18.530 °N, 73.815–73.920 °E (about 12.2 km × 11.1 km), from an OSM extract dated 2026-12-19 (`data/road-network/pune-vit.json`).
- Six provider types and seven service categories, with fictional demonstration data.
- Dijkstra routing by time (default) or distance; Kosaraju SCC for snapping.
- Real-time offers, acceptance and tracking over Socket.IO on localhost or a LAN, with HTTPS on the dev server so phones can use GPS.
- Simulated, deterministic traffic snapshots; an optional external ETA for comparison.

**Out of scope**

- Real emergency dispatch, and integration with ERSS-112, 108 or hospital information systems.
- Live traffic feeds as routing input; time-dependent shortest paths.
- Signal pre-emption and priority control (see Alruwaili et al., 2025, and Hao et al., 2024, for that branch of research).
- Bed counts or live hospital capacity. Only provider-declared resources and their declared status are used.
- Rural and underserved settings (see §9, dimension 10).

## 8. Literature review

A **structured (not systematic)** literature review was carried out for this project in December 2026. Its method, counts and limitations are in [research/research-methodology.md](research/research-methodology.md) and the full entries are in [research/literature-review.md](research/literature-review.md). Ten Crossref keyword searches screened 143 title records (134 unique DOIs). The final set is 8 starter papers, 8 additional peer-reviewed papers (7 from the searches, 1 by backward citation), 2 foundational references, and 11 web or official documents used only for the existing-solutions comparison. The review did not follow PRISMA 2020: there was a single reviewer, no registered protocol and no risk-of-bias tool.

### 8.1 Routing with time-based weights on OSM graphs

- **Alamri (2023)** builds network Voronoi catchments around 30 EMS stations in Riyadh on an OSM road network and ranks candidate units with a time-based Dijkstra whose weights combine "length, velocity, and saturation flow". Saturation was fixed at 0.70 for the simulation, and the author notes that it "constantly changes from time to time". This is the closest methodological precedent for ResponLink's routing core, and ResponLink shares its limitation of a scenario-level traffic factor.
- **Almalki, Aldhahri and Aljojo (2025)** rank Jeddah EMS centres by Dijkstra routing time on an OSM graph and then filter them by a "service availability" metric. This is very close to ResponLink's two-step logic (rank by travel time, filter by capability). The authors list OSM errors, missing roads and random accident generation among their limitations.
- **Luan and Jiang (2024)** use a MILP with semi-soft time windows and a much richer traffic model (BPR with LSTM-estimated parameters, queueing at intersections). For one incident, the proposed route was 1.5 km longer but reduced travel time by 3.7 minutes. It shows clearly why distance is a poor proxy under congestion.

### 8.2 Reviews and surveys

- **Hao, Wang and Yang (2024)** review emergency-vehicle route optimisation and priority control. Most studies use travel time as the edge cost, and "dynamic" routing is usually repeated static re-planning, the approach ResponLink adopts.
- **Heidarieh Kohan, Parvaresh and Nasr Isfahani (2026)** is a PRISMA 2020 systematic review of 78 EMS operational studies. Only 9 address routing and traffic navigation and 7 hospital destination selection. Only 12.8% had substantive model validation, and only 6 of 78 (7.7%) documented use in live operations. The authors conclude that these decisions "are not consistently integrated". The review also notes that real road data does not by itself make simulated performance authentic.
- **Vijaya Lakshmi et al. (2023)** split ambulance routing into Type 1 (depot to incident) and Type 2 (incident to hospital) and report that only 35% of surveyed papers optimised both. This supports ResponLink's two-leg model.
- **Tluli et al. (2024)** survey machine learning in ambulance services. They identify real-time data integration and the gap between theory and practical implementation as open problems. Their illustrative experiment uses straight-line travel at 60 km/h.

### 8.3 Two-leg assignment, destination selection and capability

- **Azarnoush and Nemati (2026)** formulate a two-phase ILP (ambulance to patient, patient to hospital) for Amol, Iran, re-solved when conditions change. They state that they did **not** build the application "due to technical, technological, internet, and budget restrictions".
- **Xu et al. (2024)** forecast ED and ICU bed availability for 10 hospitals in central Taiwan and recommend destinations using Google Maps distance. Real-time testing "was not conducted". They also caution that capacity-driven recommendation can itself overload hospitals.
- **Rahmani, Sahebi and Jalilvand-Nejad (2026)** (abstract only) integrate dispatch and specialty-aware hospital allocation in a multi-objective MILP for eastern Tehran.
- **Sutherland and Chakrabortty (2023)** (abstract only) route ambulances in a simulation that considers patient severity.

### 8.4 Real-time tracking and coordination

- **Huang et al. (2024)** (abstract only) deployed beacon tracking with data-driven dispatch inside a hospital and report overtime delay falling from 41.0% to 26.5%. It is a rare real-world evaluation, though not of road EMS.
- **Balaban, Sacala and Petrescu-Nita (2025)** (abstract only) describe a federated EMS–ambulance–hospital platform around 112, evaluated on 10,000 synthetic records.
- **Essus, De La Fuente and Venkitasubramanian (2024)** is known **only from a secondary description** in Heidarieh Kohan et al. (2026): real-time relocation and dispatch with ride-hailing outsourcing for low-severity calls. It is cited here only for that secondary description.
- **Alruwaili et al. (2025)** detect ambulances by audio and vision for signal control (99% fused accuracy). Their evaluated contribution is detection, not route computation.

### 8.5 Indian context

**Sabnis (2022)** describes MEMS 108 in Maharashtra, whose Emergency Response Centre is in Pune. A large, centrally dispatched public ambulance system already operates in ResponLink's demonstration city. ResponLink explores how *independent* organisations could share one coordination workflow **alongside** it, not instead of it.

### 8.6 Foundations

Dijkstra (1959) is the algorithm implemented here. The road data are © OpenStreetMap contributors under the ODbL 1.0 (OpenStreetMap Foundation, n.d.; Open Data Commons, n.d.), and the application displays this attribution.

**Caveats carried over from the review.** Four papers were assessed from the abstract only (Rahmani et al.; Sutherland & Chakrabortty; Huang et al.; Balaban et al.) and one from a secondary source only (Essus et al.). Three summaries (Hao et al.; Alamri; Luan & Jiang) came from automated HTML extraction and were not cross-checked line by line against the PDF. Heidarieh Kohan et al. (2026) had no volume or article number at the time of review.

## 9. Research gap

The gap is framed as an **implementation-and-evaluation gap**, not a novelty claim. The full analysis is in [research/research-gap.md](research/research-gap.md). It is anchored on Heidarieh Kohan et al. (2026).

| # | Dimension | What remains insufficiently integrated or validated | ResponLink's response (scope only) |
|---|---|---|---|
| 1 | Single service vs multi-organisation coordination | Most models assume one operator and one fleet. | One workflow shared by six independent provider types. |
| 2 | Proximity vs traffic-aware travel time | Traffic is often a constant (Alamri's 0.70) or one time slice (Azarnoush & Nemati). | Weight = length / (speed × traffic factor); the factor is **simulated and labelled**. The limitation is inherited, not resolved. |
| 3 | Availability vs capability | Capability data are usually assumed, scraped or modelled by researchers. | Availability is declared separately from capability by verified providers; bed numbers are never invented. |
| 4 | Dispatch vs destination | Only 35% of the papers surveyed by Vijaya Lakshmi et al. address both legs. | Leg 1 and leg 2 both use the same Dijkstra engine, computed sequentially and **not co-optimised**. |
| 5 | Route optimisation vs live communication | Azarnoush & Nemati did not build the application. | Real-time offer, acceptance and status over Socket.IO. |
| 6 | Static vs dynamic traffic | Live traffic for Indian cities is not freely available. | Periodic re-computation on a static graph with refreshed weights; Mapbox is used for comparison only. |
| 7 | Verification and onboarding | Not modelled in the research systems reviewed. | Registration, then admin verification; only verified providers are matched. |
| 8 | Reproducible end-to-end implementation | Rarely published as a runnable system. | Runnable local deployment with documented OSM extraction. |
| 9 | Real-time vs purely simulated evaluation | Only 7.7% of studies documented live use. | Live multi-device demonstration. **This is not operational validation.** |
| 10 | Urban vs underserved settings | Thinly represented. | **Not addressed.** The prototype covers a bounded urban area of Pune. |

**Gap statement** (from `research-gap.md`): recent systematic evidence shows that EMS dispatch, routing and hospital destination selection are rarely integrated, are mostly evaluated computationally, and are seldom shown working in live operation (6 of 78 studies). OSM-based time-weighted Dijkstra (Alamri, 2023; Almalki et al., 2025) and two-phase assignment models (Azarnoush & Nemati, 2026) establish the algorithmic basis but stop short of a running multi-organisation workflow. ResponLink addresses this implementation-and-evaluation gap **at prototype scale**, with simulated traffic and demonstration data, and without validation in real EMS operations.

**Threats to validity.** The search was narrow (Crossref only, top 15 results per query, journal articles only), several papers were read from abstracts only, many field-level statements rest on one review, and commercial systems may have undocumented capabilities.

## 10. Proposed contribution and uniqueness

ResponLink is **not** claimed to be the first system of its kind or better than published methods or operational services. Its contribution is the combination, in one small reproducible system, of:

1. **A transparent, self-implemented routing core.** Dijkstra with a binary heap and lazy deletion over an adjacency list built from real OSM data, with explicit weight validation, deterministic tie-breaking, and a brute-force cross-check in the test suite. No routing API is used as the router.
2. **Graph-theoretic handling of real-data problems.** One-way streets become single directed arcs. Kosaraju's SCC algorithm guarantees that snapped origins and destinations are mutually reachable, which is why 0 of 500 random benchmark pairs were unreachable.
3. **Travel-time ranking with explanations.** Each recommendation states why it was chosen. If the straight-line-nearest provider was not chosen, the explanation says whether its road route was slower or it was ineligible, and why.
4. **A separation of availability from capability**, both declared by **verified** organisations, with verification enforced in the backend query rather than the UI.
5. **Two-leg ambulance routing**, with the destination hospital filtered by declared specialty and emergency department and ranked by Dijkstra ETA from the incident.
6. **A live multi-device workflow**: sequential offers with timeouts, race-free acceptance (a database transaction plus partial unique indexes), live tracking with route-deviation re-routing, and traffic-triggered re-computation.
7. **Honest labelling.** Simulated traffic, simulated movement and demonstration data are labelled in the database, the API and the UI. Every route calculation records the traffic snapshot it used, so results can be reproduced.

## 11. Functional requirements

| ID | Requirement | Where implemented |
|---|---|---|
| FR-1 | Register, log in, refresh and log out with role-based access (USER, PROVIDER, ADMIN; staff roles OWNER, DISPATCHER, DRIVER, FACILITY_STAFF). | `modules/auth`, `modules/users` |
| FR-2 | Providers register an organisation, which stays hidden until an administrator verifies it. | `modules/providers`, `modules/admin` |
| FR-3 | Admin verifies, rejects or suspends providers; manages users and service categories; views analytics and audit logs. | `modules/admin` |
| FR-4 | Providers set availability with a timestamped history, and declare capabilities, service areas, facilities, specialties and resources. | `modules/providers`, `modules/facilities`, `modules/units` |
| FR-5 | Users browse categories and see verified, eligible providers ranked by road ETA, with route geometry and reasons for exclusion. | `modules/services`, `modules/routes` (`/optimize-providers`), `modules/matching` |
| FR-6 | Users create an emergency request (signed in or as a guest); it is offered to one provider at a time in ETA order. | `modules/requests` |
| FR-7 | Providers accept or decline offers in real time; an unanswered offer expires after 60 s (configurable) and the next candidate is offered, up to 5 rounds; otherwise the request becomes NO_PROVIDER. | `requestService.ts`, `config.ts` |
| FR-8 | For ambulance responses, a destination hospital is chosen from verified hospitals with an emergency department and the required specialty, ranked by Dijkstra ETA from the incident. | `rankDestinationHospitals` |
| FR-9 | Live tracking: location updates from GPS, simulation or manual placement update the remaining distance and ETA; deviation beyond 60 m triggers a Dijkstra re-route; arrival is detected within 40 m. | `modules/tracking` |
| FR-10 | Admin creates simulated traffic snapshots (presets, time-of-day, hotspots); active routes are recalculated. | `trafficService.ts`, `simulatedTraffic.ts` |
| FR-11 | Route APIs: shortest path by time or distance; comparison of straight-line, shortest-distance and fastest-time routes, with an optional external ETA. | `modules/routes` |
| FR-12 | Emergency numbers (112, 108, 101, 100 for India) are shown, configurable by country. | `config.ts` |

## 12. Non-functional requirements

| Category | Requirement and how it is met |
|---|---|
| **Correctness** | Weights are validated on insertion and on traffic update (finite, distance ≥ 0, speed > 0, factor in (0, 1.5]), and checked again during relaxation. Dijkstra results are cross-checked against brute force in tests. |
| **Performance** | Interactive latency: a point-to-point route has a mean of 11.86 ms and full matching a mean of 130.90 ms on the test machine (§25). |
| **Consistency under concurrency** | Acceptance runs in a transaction. A partial unique index allows at most one PENDING offer per request, and another prevents a unit from holding two ACTIVE assignments. |
| **Security** | JWT access tokens with rotating refresh tokens (reuse is rejected), bcrypt password hashes, Zod input validation, rate limiting, and access checks on Socket.IO handshakes and request rooms. Guest requests use a private hashed token. |
| **Privacy** | Request rooms are restricted to the requester, the assigned organisation and admins. A provider whose offer expires is removed from the request room. |
| **Transparency** | Simulated data are labelled in the UI (`SimulatedBadge`, `DemoBadge`). Each route calculation stores its traffic snapshot id. |
| **Portability** | Runs on one laptop; Vite binds to 0.0.0.0 and proxies the API and websocket, so a phone on the same Wi-Fi needs only the Vite URL; `dev:https` serves a self-signed certificate. |
| **Maintainability** | The algorithm modules import nothing from Express, the database or the frontend. Versioned SQL migrations. TypeScript throughout. |
| **Licensing** | OSM data under the ODbL, with attribution shown. |

## 13. Graph Theory concepts

The application is product-oriented, but every routing decision rests on the following concepts.

| Graph Theory concept | Meaning in ResponLink | Where in the code |
|---|---|---|
| **Vertex (node)** | A road intersection, junction or way end point from OSM. | `road_nodes`; `WeightedGraph.addNode` |
| **Directed edge (arc)** | A road segment between two junctions. A two-way road {u, v} is stored as the two arcs (u, v) and (v, u). A one-way road is stored as a single arc in the legal direction; OSM `oneway=-1` ways are reversed on import. | `road_edges.oneway`; `WeightedGraph.addEdge` (`bidirectional`) |
| **Edge weight** | Travel time in seconds: length / (free-flow speed × traffic factor). Distance in metres is available as an alternative metric. | `computeTravelTimeSeconds`, `arcWeight` |
| **Weighted directed graph** | G = (V, E, w) built from the OSM extract. | `WeightedGraph` |
| **Path** | A sequence of arcs from a responder's snapped node to the incident's snapped node; drawn on the map using the real OSM way geometry. | `reconstructPath`, `RoutingEngine.route` |
| **Path weight / shortest path** | The sum of arc weights; the shortest path minimises it. It gives the ETA used for ranking. | `shortestPath` |
| **Reachability** | v is reachable from u if a directed path exists. One-way streets make reachability asymmetric. An unreachable candidate is excluded with the reason "No drivable road route found". | `dijkstra` (absent `dist` = ∞) |
| **Connectivity (weak)** | On import, only the largest **weakly** connected component is kept (85 smaller components dropped). | `scripts/import-osm.ts` |
| **Strongly connected component** | A maximal set of vertices in which every vertex reaches every other. Kosaraju's algorithm (two iterative DFS passes, O(V + E)) finds the largest SCC (20,585 of 20,710 nodes). Coordinates are snapped only to SCC nodes, so every pair of snapped points is mutually reachable. | `scc.ts`, `RoutingEngine.nearestNode` |
| **Degree / sparsity** | Mean out-degree = 46,873 / 20,710 ≈ 2.26. The graph is very sparse: \|E\| is O(\|V\|), not O(\|V\|²). | — |
| **Adjacency list** | `Map<NodeId, Arc[]>`: each vertex lists its outgoing arcs. Space O(V + E). | `WeightedGraph.adjacency` |
| **Cycles** | Road networks are full of cycles (blocks, roundabouts). Dijkstra terminates on them because each node is settled once. | tested in `dijkstra.test.ts` |
| **Priority queue (binary heap)** | A complete binary tree with the heap property, used to extract the minimum tentative distance in O(log n). | `minHeap.ts` |
| **Shortest-path tree** | The `prev` map of predecessor arcs forms a tree rooted at the source. | `DijkstraResult.prev` |
| **Nearest-neighbour search** | A uniform grid index (~440 m cells) maps a coordinate to the nearest routable vertex. | `RoutingEngine.nearestNode` |
| **Graph update** | A traffic snapshot changes edge weights, not structure. The graph is re-weighted and active routes are recomputed. | `setTrafficFactor`, `recalculateAll` |

### 13.1 Why an adjacency list and not an adjacency matrix

Using the real counts from the OSM extract metadata and the benchmark (|V| = 20,710, |E| = 25,339 roads = 46,873 directed arcs):

| Measure | Adjacency matrix | Adjacency list (used) |
|---|---|---|
| Storage cells | \|V\|² = 20,710² = **428,904,100** | \|V\| + \|arcs\| = 20,710 + 46,873 = **67,583** entries |
| Memory at 8 bytes per weight | ≈ 3.43 GB for the weights alone | A few MB including arc objects (order of magnitude) |
| Fraction of cells that hold a real arc | 46,873 / (20,710 × 20,709) ≈ **0.011%** | 100% (only real arcs stored) |
| Enumerate neighbours of u | O(\|V\|) = 20,710 checks | O(deg(u)), on average ≈ 2.26 |
| Dijkstra running time | O(\|V\|²) ≈ 4.29 × 10⁸ basic steps (array-scan version) | O((\|V\| + \|E\|) log \|V\|) ≈ 67,583 × log₂ 20,710 ≈ 67,583 × 14.3 ≈ 9.7 × 10⁵ |
| Edge-existence query (u, v) | O(1) | O(deg(u)) |

The operation counts are asymptotic estimates for comparison, not measurements. The matrix's one advantage, O(1) edge lookup, is not needed by Dijkstra, which only iterates over neighbours. For a sparse road graph with an average out-degree of about 2, the adjacency list is the right structure in both space and time.

## 14. Mathematical graph representation

**Definition.** The road network is a finite, directed, weighted graph

  **G = (V, E, w)**

where

- **V** is the set of road nodes (intersections and way end points), |V| = 20,710;
- **E ⊆ V × V** is the set of directed arcs. A two-way road segment {u, v} contributes (u, v) and (v, u); a one-way segment contributes one arc. Here |E| = 46,873 arcs, from 25,339 road segments (21,534 two-way and 3,805 one-way, since 2 × 21,534 + 3,805 = 46,873);
- **w : E → ℝ≥0** is the weight function.

**Edge weight (travel time).** For an arc e with length ℓ(e) in metres, free-flow speed s(e) in km/h and traffic factor f(e):

  **w(e) = length(e) / (speed(e) × trafficFactor(e))**

which in the implementation, with unit conversion to seconds, is

  w(e) [s] = ℓ(e) / ( (s(e) / 3.6) × f(e) )

with the constraints enforced in code: ℓ(e) ≥ 0, s(e) > 0, 0 < f(e) ≤ 1.5, all finite. A factor of 1 is free flow; 0.5 means traffic halves the speed. The simulated traffic model generates factors in [0.15, 1]. Therefore **w(e) ≥ 0 for every arc**, which is the precondition for Dijkstra's correctness.

**Speed model.** s(e) comes from the OSM `maxspeed` tag, capped at the road-class default + 20 km/h, or else a road-class default urban free-flow speed: motorway 60, trunk 45, primary 40, secondary 35, tertiary 30, unclassified 25, residential 20, living street 10 km/h, with lower values for link roads.

**Distance metric.** Alternatively w_d(e) = ℓ(e), used for the "shortest distance" comparison.

**Path and cost.** A path P = (v₀, v₁, …, v_k) with (v_{i−1}, v_i) ∈ E has cost

  w(P) = Σᵢ₌₁ᵏ w(v_{i−1}, v_i),

and the shortest-path distance is δ(s, t) = min { w(P) : P is a path from s to t }, or ∞ if t is not reachable from s.

**Snapping and the routable set.** Let C ⊆ V be the vertex set of the largest strongly connected component (|C| = 20,585). A geographic point p is mapped to snap(p) = argmin_{v ∈ C} haversine(p, v). Because C is strongly connected, δ(snap(p), snap(q)) < ∞ for all points p and q.

**End-to-end ETA.** For an origin p and a destination q:

  ETA(p, q) = d(p, snap(p)) / v_off + δ(snap(p), snap(q)) + d(snap(q), q) / v_off,

where d is the haversine distance and v_off = 12 km/h is the configured speed for the short off-road access legs.

**Ranking.** For an incident location x and the eligible candidate set K (verified, available, capable, covering x), units are ranked by ETA(position(k), x). Facilities are ranked by ETA(x, position(k)), because the person travels to the facility. Ties (|Δt| < 1 s) are broken by shorter road distance, then more matched capabilities, then a stable key.

**Example (small graph).**

```
        A ──4 min──▶ B
        │            │
      2 min        1 min
        ▼            ▼
        C ──5 min──▶ D        (all one-way arcs)
```

δ(A, D) = min(4 + 1, 2 + 5) = 5 via A → B → D, although A → C is the cheaper first arc. D cannot reach A (no arc leaves D), so δ(D, A) = ∞. {A}, {B}, {C} and {D} are each their own SCC, which shows why snapping to the largest SCC matters on real one-way networks.

## 15. Dijkstra algorithm

**Idea.** Dijkstra's algorithm (Dijkstra, 1959) computes shortest-path distances from a source s in a graph with non-negative weights. It keeps a tentative distance d[v] for every vertex and a set S of **settled** vertices whose distances are final. At each step it settles the unsettled vertex with the smallest tentative distance and **relaxes** its outgoing arcs: if d[u] + w(u, v) < d[v], it lowers d[v] and records u as v's predecessor.

**Implementation choices in ResponLink** (`backend/src/algorithms/dijkstra.ts`, `minHeap.ts`):

1. **Adjacency list:** `Map<NodeId, Arc[]>`. Each `Arc` caches its travel time, so the weight lookup is O(1).
2. **Binary min-heap** keyed on tentative distance, with a sequence number for FIFO tie-breaking. Equal-cost paths are therefore resolved deterministically.
3. **Lazy deletion instead of decrease-key.** When d[v] improves, a new heap entry is pushed. Stale entries are skipped when popped (`if settled.has(u) continue`). This keeps the heap simple, and the heap holds at most |E| + 1 entries.
4. **Early exit:** when a target is given, the search stops as soon as the target is settled, because its distance can no longer improve. The benchmark shows that this settles on average 10,590 of 20,710 nodes per query.
5. **Infinity by absence:** an unreached vertex is simply absent from `dist`, so an unreachable target returns `found: false` instead of a fake route.
6. **Validation:** an unknown source or target throws `UnknownNodeError`. Negative, NaN or infinite weights are rejected when the edge is inserted, again when a traffic factor is set, and defensively during relaxation (`InvalidWeightError`).
7. **Two metrics:** `time` (default, travel time) and `distance` (metres).
8. **Path reconstruction:** follow `prev` arcs from the target back to the source, then reverse. The path's total distance and total time are summed along the arcs.

**Correctness intuition (the greedy invariant).** Invariant: *when a vertex u is popped and settled, d[u] = δ(s, u).* Suppose not. Take the true shortest path from s to u, and let y be the first vertex on it that is not yet settled, with x its settled predecessor. When x was settled, the arc (x, y) was relaxed, so d[y] ≤ δ(s, x) + w(x, y) = δ(s, y). Since all weights are **non-negative**, the rest of the path from y to u adds no negative cost, so δ(s, y) ≤ δ(s, u) < d[u]. Then d[y] < d[u], so the heap would have produced y before u, a contradiction. Hence every settled distance is final, and the predecessor arcs form a shortest-path tree.

**Why non-negative weights are essential.** With a negative arc, a vertex settled early could later be reached more cheaply through a path that passes the negative arc, and the invariant breaks. Travel times are physically non-negative, and the code enforces this, so the precondition always holds. A test asserts that a negative distance is rejected at insertion.

**Why lazy deletion is still correct.** A stale entry (v, d_old) with d_old > d[v] is popped only after the fresh entry (v, d[v]), because the heap pops in priority order. By then v is settled, and the stale entry is skipped.

## 16. Pseudocode

The pseudocode mirrors `dijkstra()`, `reconstructPath()` and `shortestPath()` in `backend/src/algorithms/dijkstra.ts`.

```
WEIGHT(arc, metric):
    if metric = TIME:     return arc.travelTimeS     // = distanceM / ((speedKmph/3.6) × trafficFactor)
    else:                 return arc.distanceM

DIJKSTRA(G, source, target = NONE, metric = TIME):
    if source ∉ V(G):                    raise UnknownNodeError
    if target ≠ NONE and target ∉ V(G):  raise UnknownNodeError

    dist ← { source: 0 }                 // missing key means ∞
    prev ← { }                           // node → arc used to reach it
    settled ← ∅
    H ← empty binary min-heap
    H.push(source, 0)

    while H not empty:
        (u, du) ← H.popMin()
        if u ∈ settled: continue         // stale entry (lazy deletion)
        settled ← settled ∪ {u}
        if u = target: break             // target distance is final

        for each arc a in G.adj[u]:
            w ← WEIGHT(a, metric)
            if not (w ≥ 0 and w is finite): raise InvalidWeightError
            v ← a.to
            if v ∈ settled: continue
            candidate ← du + w
            if v ∉ dist or candidate < dist[v]:
                dist[v] ← candidate
                prev[v] ← a
                H.push(v, candidate)     // no decrease-key; old entry becomes stale

    return (dist, prev, |settled|)

RECONSTRUCT-PATH(source, prev, target):
    if target = source: return [ ]
    if target ∉ prev:   return NONE      // unreachable
    arcs ← [ ]; node ← target
    while node ≠ source:
        a ← prev[node]; append a to arcs; node ← a.from
    return reverse(arcs)

SHORTEST-PATH(G, s, t, metric):
    (dist, prev, settledCount) ← DIJKSTRA(G, s, t, metric)
    arcs ← RECONSTRUCT-PATH(s, prev, t)
    if arcs = NONE: return { found: false }
    nodes ← [s] + [a.to for a in arcs]
    totalDistance ← Σ a.distanceM ;  totalTime ← Σ a.travelTimeS
    return { found: true, nodes, arcs, totalDistance, totalTime, settledCount }
```

Provider ranking (`evaluateCandidates` in `modules/matching/matching.ts`):

```
RANK-PROVIDERS(candidates, requirements, incident, routeFn):
    ranked ← [ ]; excluded ← [ ]
    for c in candidates:
        reasons ← ELIGIBILITY(c, requirements, incident)
            // not verified | organisation not AVAILABLE | unit not AVAILABLE or already assigned
            // | facility not OPEN | missing capability / specialty / emergency dept
            // | resource missing or UNAVAILABLE | incident outside every service area
        if reasons ≠ ∅: excluded.add(c, reasons); continue
        r ← routeFn(c)                    // RoutingEngine.route → snap + SHORTEST-PATH (time)
        if not r.found: excluded.add(c, "No drivable road route found"); continue
        ranked.add(c, r)
    sort ranked by (ETA, then road distance if |ΔETA| < 1 s, then more matched capabilities, then key)
    explain rank 1; if the straight-line-nearest candidate is not rank 1, say why
    return ranked, excluded
```

Largest strongly connected component (`scc.ts`, Kosaraju):

```
LARGEST-SCC(G):
    build reverse adjacency Gᵀ
    pass 1: iterative DFS on G over all vertices; push each vertex onto `order` when finished
    pass 2: for v in order, from last finished to first:
                if v unassigned: DFS on Gᵀ from v, collecting unassigned vertices → one SCC
    return the largest SCC found
```

## 17. Algorithm complexity

Let n = |V| and m = |E| (directed arcs).

| Operation | Time | Space | Notes |
|---|---|---|---|
| Build the adjacency list | O(n + m) | O(n + m) | One pass over `road_nodes` and `road_edges`. |
| `MinHeap.push` / `pop` | O(log h) | O(h) | h ≤ m + 1 heap entries with lazy deletion. |
| **Dijkstra (binary heap, lazy deletion)** | **O((\|V\| + \|E\|) log \|V\|)** | O(\|V\| + \|E\|) | Each arc is relaxed at most once (from its settled tail), so there are ≤ m pushes and ≤ m + 1 pops, each O(log m). Since m ≤ n², log m ≤ 2 log n, so O(log m) = O(log n). |
| Path reconstruction | O(k) | O(k) | k = number of arcs on the path. |
| Kosaraju SCC | O(\|V\| + \|E\|) | O(\|V\| + \|E\|) | Two DFS passes plus building Gᵀ; iterative, so no recursion-depth limit. Run once at load. |
| Apply traffic snapshot | O(\|E\|) | O(\|E\|) | Re-weights every road once. |
| Nearest routable node | O(points in the nearby grid cells) in practice | O(n) | Ring search over ~440 m cells with an early stop. |
| Provider matching | O(k × (\|V\| + \|E\|) log \|V\|) | O(\|V\| + \|E\|) | k = eligible candidates; one Dijkstra per candidate, then O(k log k) sorting. |
| Adjacency-matrix Dijkstra (for comparison) | O(\|V\|²) | O(\|V\|²) | See §13.1. |

On the Pune graph, (n + m) log₂ n ≈ 67,583 × 14.3 ≈ 9.7 × 10⁵ elementary steps in the worst case, consistent with the measured millisecond-scale timings in §25. The early exit roughly halves the work in practice (mean 10,590 nodes settled out of 20,710). Its worst case is unchanged.

**Possible improvements, not implemented:** a single reverse Dijkstra from the incident on the reversed graph could rank all unit candidates in one search instead of k searches; A\* with an admissible haversine/max-speed heuristic, or contraction hierarchies, would reduce the nodes settled. At the current scale (k ≤ 11 ambulances, about 131 ms for full matching) these were not needed.

## 18. System architecture

The detailed description is in [architecture.md](architecture.md). Summary:

```mermaid
flowchart LR
  subgraph Clients["Browsers on the same LAN"]
    U["Requester<br/>(laptop / phone)"]
    P["Provider dashboard<br/>+ driver phone (GPS)"]
    A["Admin dashboard"]
  end

  subgraph FE["Frontend: React + Vite (0.0.0.0:5173, optional HTTPS)"]
    UI["Pages: Landing, Emergency, Tracking,<br/>Provider, Admin, Auth, Profile"]
    MAP["Leaflet map<br/>(OSM tiles)"]
    GEO["Geolocation hook<br/>(watchPosition, HTTPS required on phones)"]
  end

  subgraph BE["Backend: Node.js + Express 5 + Socket.IO (:4000)"]
    API["REST API /api/*<br/>Zod validation, JWT, rate limits"]
    SOCK["Socket.IO rooms<br/>user:{id} · org:{id} · request:{id} · admin"]
    REQ["Request service<br/>(offers, timeouts, acceptance)"]
    MATCH["Matching<br/>(filter → route → rank)"]
    TRACK["Tracking<br/>(ETA projection, deviation re-route,<br/>movement simulator)"]
    RE["Routing engine<br/>(adjacency list, grid snap, SCC)"]
    ALG["algorithms/<br/>dijkstra · minHeap · scc · geo"]
    TR["Traffic service<br/>(SIMULATED snapshots)"]
    MB["Mapbox comparison<br/>(optional, ETA only)"]
  end

  DB[("SQLite (node:sqlite)<br/>users, providers, units, facilities,<br/>requests, offers, assignments,<br/>vehicle_locations, road graph,<br/>traffic_snapshots, route_calculations")]
  OSM[["OSM extract<br/>pune-vit.json"]]

  U & P & A --> UI
  UI --> MAP
  UI --> GEO
  UI -- "HTTP via Vite proxy" --> API
  UI <-- "WebSocket via Vite proxy" --> SOCK
  API --> REQ & MATCH & TRACK & TR
  REQ --> MATCH
  REQ --> TRACK
  MATCH --> RE
  TRACK --> RE
  TR -- "edge factors" --> RE
  RE --> ALG
  API -. "/routes/compare only" .-> MB
  REQ & TRACK & TR --> SOCK
  API & REQ & TRACK & TR & RE --> DB
  OSM -- "import (npm run import:osm / seed)" --> DB
```

**Layering.**

- `algorithms/` is pure TypeScript, with no Express, database or UI imports. This makes the Discrete Mathematics core testable and explainable on its own.
- `services/routingEngine.ts` bridges the database and the algorithm. It loads the graph, applies traffic, snaps points, runs Dijkstra and converts arcs back to real OSM geometry, with cumulative distance and time per point for the live ETA.
- `modules/*` holds the feature modules (auth, users, providers, facilities, units, services catalogue, matching, requests, routes, tracking, admin, meta).
- `sockets/` holds the Socket.IO server (handshake authentication, room membership) and a thin `realtime` publisher used by the domain services.
- `config.ts` centralises every "simulated or real" decision (`APP_MODE`, `TRAFFIC_MODE`, `ALLOW_VEHICLE_SIMULATION`, `MAPBOX_TOKEN`), together with the dispatch thresholds and emergency numbers.

## 19. Database design

The full schema, ER diagram and constraints are in [database-design.md](database-design.md). The schema is created by versioned migrations (`db/schema.ts`) in SQLite. It has 21 domain tables plus `schema_migrations`.

| Group | Tables | Purpose |
|---|---|---|
| Identity | `users`, `refresh_tokens` | Accounts (role USER / PROVIDER / ADMIN, status ACTIVE / SUSPENDED); hashed rotating refresh tokens. |
| Catalogue | `service_categories` | Seven categories, each with a dispatch mode (UNIT or FACILITY), the provider type that fulfils it, a destination flag and its capability list. |
| Providers | `provider_organizations`, `provider_staff`, `provider_services`, `service_areas`, `availability_records` | Verification status (PENDING_VERIFICATION, VERIFIED, REJECTED, SUSPENDED); availability (AVAILABLE, BUSY, UNAVAILABLE, OFFLINE) with timestamped history; staff roles; offered services; circular service areas; `is_demo` flag. |
| Assets | `facilities`, `emergency_units` | Facilities: emergency department flag, specialties, resources with declared status, OPEN / DIVERTING / CLOSED. Units: capabilities, status, current position and `location_source` (BASE, GPS, SIMULATED, MANUAL). |
| Workflow | `emergency_requests`, `request_offers`, `service_assignments` | Request lifecycle (CREATED … COMPLETED, CANCELLED, NO_PROVIDER) with ranked candidates and the traffic snapshot id; offers with expiry; assignments with the destination hospital and its reason. |
| Tracking | `vehicle_locations` | Every position fix with its source (GPS, SIMULATED, MANUAL). |
| Road graph | `road_nodes`, `road_edges`, `road_network_meta` | V and E of the graph: `distance_m ≥ 0`, `speed_kmph > 0`, `oneway`, road class, name, OSM way id, geometry; licence and attribution metadata. |
| Traffic and routing | `traffic_snapshots`, `route_calculations` | Snapshot parameters (preset, seed, hotspots) that regenerate the factors deterministically; every route computed, with its metric, nodes, settled count, compute time, geometry, snapshot id and trigger. |
| Audit | `notifications`, `audit_logs` | User notifications; administrative and security events. |

**Integrity rules expressed in the schema.**

- `CHECK (distance_m >= 0)` and `CHECK (speed_kmph > 0)` on `road_edges`, so a negative weight cannot even be stored.
- `uq_offer_one_pending`: at most one PENDING offer per request.
- `uq_assignment_active_unit`: a unit can never hold two ACTIVE assignments.
- `uq_traffic_active`: exactly one active traffic snapshot.
- `CHECK (user_id IS NOT NULL OR guest_token_hash IS NOT NULL)` on requests.

## 20. API design

The full endpoint reference with request and response bodies is in [api-documentation.md](api-documentation.md). All endpoints are under `/api` and return consistent JSON with error codes.

| Base path | Main endpoints | Access |
|---|---|---|
| `/api/auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me` | public / authenticated |
| `/api/users` | `GET`/`PUT /profile`, `PUT /password`, `GET /notifications`, `POST /notifications/read` | authenticated |
| `/api/services` | `GET /categories`, `GET /providers`, `GET /providers/:id`, `GET /nearby`, `GET /map-layer` | public |
| `/api/providers` | `POST /register`, `GET /dashboard`, `PUT /profile`, `PUT /availability`, `GET /requests`, `GET`/`POST /staff`, `PUT /service-areas` | provider staff |
| `/api/facilities` | `GET /`, `POST /`, `PUT /:id`, `PUT /:id/resources` | provider staff |
| `/api/units` | `GET /`, `POST /`, `PUT /:id`, `PUT /:id/location`, `PUT /:id/status`, `POST /:id/simulate`, `POST /:id/return-to-base` | provider staff |
| `/api/requests` | `POST /`, `GET /`, `GET /:id`, `POST /:id/cancel`, `POST /:id/accept`, `POST /:id/reject`, `PUT /:id/status` | user / guest token / assigned provider / admin |
| `/api/routes` | `POST /shortest`, `POST /compare`, `POST /optimize-providers`, `GET /network`, `GET /traffic`, `GET /:id` | mixed |
| `/api/admin` | `GET /providers/pending`, `GET /providers`, `GET /providers/:id`, `PUT /providers/:id/verify|reject|suspend`, `GET /users`, `PUT /users/:id/status`, `GET /requests`, `GET /analytics`, `GET`/`POST /categories`, `PUT /categories/:id`, `GET`/`POST /traffic`, `GET /audit-logs` | admin |
| `/api/meta` | `GET /config`, `GET /geocode` | public |

**Real-time events (Socket.IO).** The handshake carries a JWT or a guest token. Clients join `user:{id}`, `org:{id}` and `admin` automatically, and join `request:{id}` through `request:subscribe`, which applies the same access check as `GET /api/requests/:id`. Server events: `offer:new`, `offer:closed`, `request:updated`, `tracking:update`, `unit:location`, `unit:updated`, `org:updated`, `facility:updated`, `traffic:updated`, `notification`. A `ping:latency` acknowledgement is used to measure round-trip time.

## 21. Traffic and location integration

This section states plainly what is real and what is simulated.

### 21.1 Traffic is SIMULATED

- In demo mode (`TRAFFIC_MODE=simulated`), the traffic factor of each edge comes from a **deterministic simulated model** (`integrations/traffic/simulatedTraffic.ts`), not from live measurements:

  f(e) = classBase(roadClass(e)) × (1 − jitter × h(seed, e)) × Π hotspotFactor(e), clamped to [0.15, 1],

  where h is an FNV-1a hash in [0, 1).
- **Presets** (base factor for major / minor roads, jitter): FREE_FLOW (1, 1, 0), LIGHT (0.9, 0.95, 0.1), MODERATE (0.7, 0.85, 0.2), PEAK (0.45, 0.7, 0.3). "Major" means motorway, trunk, primary, secondary and their links. A TIME_OF_DAY option maps the clock to PEAK (08–11 h and 17–21 h), MODERATE (07–22 h otherwise) or LIGHT.
- **Hotspots** (admin-placed congestion circles) reduce the factor further, most strongly at the centre and fading linearly to the edge.
- Because a snapshot is defined only by its parameters (preset, seed, hotspots), the factors are **reproducible**. Each route calculation stores the snapshot id it used.
- When an admin activates a new snapshot, the graph is re-weighted and every active tracking route is recomputed with Dijkstra (trigger `TRAFFIC_UPDATE`).
- The UI labels this clearly ("Traffic: simulated", "Simulated traffic"), and the API's traffic status says: *"Traffic speeds are SIMULATED for demonstration. They are not live traffic measurements."* In `TRAFFIC_MODE=none`, free-flow speeds are used.

### 21.2 External traffic (Mapbox) is optional and for comparison only

If a `MAPBOX_TOKEN` is configured on the server, `POST /api/routes/compare` also requests a Mapbox `driving-traffic` ETA (Mapbox, n.d.). Mapbox returns a whole route and a duration, not per-segment speeds that map onto the OSM graph edges. It is therefore **never fed into Dijkstra and is never the router**. It is shown separately as an independent comparison ETA, labelled with its source and fetch time. Whether Mapbox has live traffic coverage for Pune was **not verified**, and no Dijkstra-versus-Mapbox agreement has been measured for this report.

### 21.3 Location sources

| Source | How it works | Label |
|---|---|---|
| **Browser GPS** | The Geolocation API (`getCurrentPosition` for the requester's location, `watchPosition` for a driver's phone during a response), used only with the user's consent. Browsers expose GPS only in a **secure context**, so on a phone the app must be opened over **HTTPS** (`npm run dev:https` uses a self-signed certificate). Over plain HTTP the UI explains this and offers map selection instead. | `GPS` |
| **Server-side movement simulation** | In demo mode (`ALLOW_VEHICLE_SIMULATION`), the server moves the unit along its current Dijkstra route geometry, sped up 4× by default. | `SIMULATED`, "Simulated movement" badge |
| **Manual placement** | A provider places the unit on the map. | `MANUAL` |
| **Address search** | Nominatim (OSM) geocoding, server-side and cached. | — |

Every fix is stored in `vehicle_locations` and projected onto the current route to compute the remaining distance and ETA. A deviation of more than 60 m triggers a Dijkstra re-route from the actual position, and arrival is detected within 40 m. Loopback measurements exclude Wi-Fi latency (§25).

## 22. System workflow

### 22.1 Provider onboarding

1. A provider registers an organisation (type, contact, licence, location, services, service area) and is set to `PENDING_VERIFICATION`. It is excluded from every search, because the candidate queries select only `VERIFIED` organisations.
2. An admin reviews it in the verification queue and verifies, rejects or suspends it (audited).
3. The verified provider sets its availability and declares units (capabilities) or facilities (specialties, resources, emergency department).

### 22.2 Emergency request (ambulance example)

```mermaid
sequenceDiagram
  participant R as Requester (phone)
  participant S as Backend
  participant D as Dijkstra / routing engine
  participant P1 as Provider #1
  participant P2 as Provider #2
  R->>S: Select "Medical", set location (GPS / map)
  S->>D: For each eligible unit: route(unit → incident, time)
  D-->>S: ETAs + geometries
  S-->>R: Ranked providers, reasons, routes
  R->>S: POST /api/requests
  S-->>P1: offer:new (rank 1, 60 s timeout)
  alt declines or timeout
    P1->>S: reject / expire
    S-->>P2: offer:new (rank 2)
  end
  P2->>S: accept (transaction + unique indexes)
  S->>D: route(incident → hospitals with ER + specialty)
  S-->>R: request:updated ACCEPTED, unit, destination hospital
  loop every location fix (GPS or simulated)
    P2->>S: unit location
    S->>D: re-route if > 60 m off route or traffic changed
    S-->>R: tracking:update (ETA, remaining distance, route)
  end
  S-->>R: ARRIVED → TRANSPORTING → COMPLETED
```

**Request lifecycle:** `CREATED → OFFERED → ACCEPTED → EN_ROUTE → ARRIVED → [TRANSPORTING] → COMPLETED`. A rejected or expired offer moves to the next candidate (up to 5 rounds). If no candidate is left, the request becomes `NO_PROVIDER`. Any non-final state can become `CANCELLED`. The requester may also prefer a specific ranked provider, which is then offered first.

### 22.3 Facility categories

For Hospital and Blood bank, the person travels to the facility. Ranking uses ETA(incident → facility), and only facilities that are OPEN and list the required specialty or resource (not reported unavailable) are eligible.

## 23. UI screenshots placeholders

> **Note:** the screenshots below are **to be captured** from a running demo (laptop plus phone on the same Wi-Fi, seeded demo data) and saved under `docs/screenshots/`. The captions describe what each one should show.

![Landing page](screenshots/landing.png)
*Figure 1. Landing page: emergency category tiles, the emergency numbers (112, 108, 101, 100), the academic-prototype disclaimer, and the OSM attribution.*

![Emergency category selection](screenshots/emergency-category.png)
*Figure 2. Emergency page: category selected (e.g. Medical), required capabilities (e.g. ALS, oxygen), and location set by GPS or map click, with the "Traffic: simulated" badge visible.*

![Ranked providers with route](screenshots/ranked-providers.png)
*Figure 3. Ranked providers: verified, available units ordered by road ETA, each with distance, "via" road names and a "Demo" badge; the recommended provider's Dijkstra route drawn on the map; the explanation of why the straight-line-nearest unit was not chosen; the excluded providers with reasons.*

![Provider dashboard with incoming offer](screenshots/provider-offer.png)
*Figure 4. Provider dashboard: an incoming `offer:new` with a 60-second countdown, the incident location, the ETA, and Accept / Decline buttons; the availability toggle and unit list.*

![Live tracking on phone](screenshots/tracking-phone.png)
*Figure 5. Live tracking on a phone (HTTPS): the unit marker moving along the route, live ETA and remaining distance, request status, the destination hospital for leg 2, and the "Simulated movement" or GPS source label.*

![Admin verification queue](screenshots/admin-verification.png)
*Figure 6. Admin dashboard, verification queue: "Demo Community Blood Bank" pending verification, with Verify / Reject / Suspend actions.*

![Traffic simulation overlay](screenshots/traffic-overlay.png)
*Figure 7. Admin traffic panel: PEAK preset with a congestion hotspot, the congested-edge overlay on the map, and the "Simulated traffic" badge.*

## 24. Test cases

The tests were run for this report with `npx vitest run` in `backend/` and `frontend/`:

| Suite | Test files | Tests | Result |
|---|---|---|---|
| Backend (Vitest 5.1.2) | 4 passed (4) | **51 passed (51)** | Pass |
| Frontend (Vitest 5.1.2) | 2 passed (2) | **9 passed (9)** | Pass |

Backend coverage by file: `dijkstra.test.ts` has 18 tests (min-heap, weight function, 14 Dijkstra cases including a brute-force cross-check on a random graph, and SCC). `matching.test.ts` has 9 tests of provider eligibility and ranking. `api.test.ts` has 21 tests: authentication, authorisation, provider verification, routing APIs on the real Pune graph, and the full request and tracking workflow. `realtime.test.ts` has 3 Socket.IO tests with real clients. The frontend tests cover format helpers (5) and UI primitives (4), including the demo-data label. Details are in [testing-report.md](testing-report.md).

**Representative test cases**

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| TC-01 | Min-heap pops items with equal priorities | Ascending priority; FIFO among equal priorities | Pass |
| TC-02 | Travel-time weight from distance and speed | distance / speed in seconds; invalid inputs (negative, NaN, ∞, zero speed, factor > 1.5) rejected | Pass |
| TC-03 | Simple shortest path | Correct node sequence and cost | Pass |
| TC-04 | Multiple alternative routes | Cheapest-cost route chosen, not the one with the fewest roads | Pass |
| TC-05 | Shortest time vs shortest distance | Different routes returned for the `time` and `distance` metrics | Pass |
| TC-06 | Unreachable destination | `found: false`, no route invented | Pass |
| TC-07 | Same source and destination | Empty path, cost 0 | Pass |
| TC-08 | Graph with cycles | Terminates with the correct result | Pass |
| TC-09 | Negative edge weight | Rejected at insertion (`InvalidWeightError`) | Pass |
| TC-10 | Unknown node id | `UnknownNodeError` | Pass |
| TC-11 | Equal-cost routes | Correct cost; deterministic choice | Pass |
| TC-12 | One-way vs two-way roads | One-way arc cannot be travelled backwards | Pass |
| TC-13 | Traffic factor update | Route changes when edge weights change | Pass |
| TC-14 | Path reconstruction and weight summation | Source → target order; totals equal the sum of arc weights | Pass |
| TC-15 | Random graph vs brute force | Dijkstra distances equal the brute-force shortest distances | Pass |
| TC-16 | SCC with one-way dead ends | Largest SCC excludes nodes that cannot be left or entered | Pass |
| TC-17 | Nearest provider is unavailable | Skipped; the next available provider is recommended | Pass |
| TC-18 | Provider lacks a required capability, or is outside its service area | Excluded with a reason | Pass |
| TC-19 | Two providers, straight line vs road | Ranked by road ETA, not straight-line distance | Pass |
| TC-20 | Tie-breaking | Equal ETA → shorter distance → more capabilities → key | Pass |
| TC-21 | Unverified organisation, or no drivable route | Never ranked | Pass |
| TC-22 | New provider registers | Hidden from search until an admin verifies it (enforced in the backend) | Pass |
| TC-23 | Route on the real Pune graph | Dijkstra route found and recorded in `route_calculations` | Pass |
| TC-24 | Location outside the road network | Rejected with `OUTSIDE_COVERAGE` | Pass |
| TC-25 | Request → offer → accept | Top provider receives the offer and accepts; status ACCEPTED | Pass |
| TC-26 | Rejection and offer expiry | Next candidate is offered | Pass |
| TC-27 | No eligible provider | Status NO_PROVIDER | Pass |
| TC-28 | Live tracking | ETA updates, deviation re-route, arrival detection, completion | Pass |
| TC-29 | Admin traffic snapshot | Route weights change | Pass |
| TC-30 | Access control on requests and sockets | Other users or unrelated providers cannot see a request; invalid socket token rejected | Pass |
| TC-31 | Real-time delivery | Offer, acceptance and tracking events reach the right devices only | Pass |
| TC-32 | UI demo label (frontend) | Demo data clearly labelled | Pass |

## 25. Performance evaluation

All figures are quoted from [performance-results.md](performance-results.md), generated by `npm run bench` on 2026-12-19 on an Intel Core i7-6700T (2.80 GHz, 8 logical cores), Node v24.16.0, Windows. Graph: pune-vit, |V| = 20,710, |E| = 25,339 roads (46,873 directed arcs), largest SCC = 20,585 nodes.

### 25.1 Dijkstra execution time

| Query | Runs | Mean (ms) | Median (ms) | p95 (ms) | Max (ms) |
|---|---|---|---|---|---|
| Point-to-point with early exit (random node pairs) | 500 | 11.86 | 11.45 | 23.12 | 40.83 |
| Full single-source (all nodes settled) | 100 | 23.61 | 22.90 | 32.85 | 36.05 |

Nodes settled per point-to-point query: mean 10,590, median 10,870 of 20,710. Unreachable pairs: 0 of 500, which is consistent with snapping to the largest SCC.

### 25.2 Provider matching and route calculation

| Operation | Runs | Mean (ms) | Median (ms) | p95 (ms) | Max (ms) |
|---|---|---|---|---|---|
| Full matching (load candidates, filter, Dijkstra per candidate, rank) | 60 | 130.90 | 135.83 | 212.82 | 227.52 |
| One route calculation incl. nearest-node lookup and geometry | 555 | 14.09 | 14.57 | 23.97 | 48.90 |

### 25.3 Selection strategy comparison (inside the simulated model)

Setup: 60 random incident locations; the candidate set is the 11 demo ambulances. Each strategy picks one unit, and the picked unit is then evaluated with the **same** traffic-adjusted travel-time model (simulated PEAK snapshot, seed 7).

| Strategy | Mean response time of chosen unit (s) | Median (s) | p95 (s) | Choice differs from traffic-adjusted Dijkstra |
|---|---|---|---|---|
| Straight-line nearest | 1019 | 901 | 2075 | 18/60 |
| Shortest road distance (Dijkstra, metres) | 899 | 818 | 1603 | 2/60 |
| Fastest free-flow time (Dijkstra, seconds) | 902 | 818 | 1603 | 5/60 |
| Fastest traffic-adjusted time (Dijkstra, seconds) | 897 | 818 | 1603 | 0/60 |

**How to read this table.** The fourth strategy is the same model that is used to score all four, so it is **optimal by construction**: no strategy can beat it under this evaluation. What the experiment measures is how often (18, 2 and 5 out of 60 incidents) and by how much simpler heuristics pick a slower unit *within the simulated model*. In this experiment the traffic-adjusted strategy's mean modelled response time was 122 s lower than straight-line selection (12.0%). **This is not evidence about real-world response times.** The traffic is simulated, the eleven ambulances and their positions are fictional, and the incidents are random. The three Dijkstra-based strategies share the same median (818 s) and p95 (1603 s); straight-line selection is worse in the median (901 s) and especially in the tail (p95 2075 s).

### 25.4 Real-time delivery (loopback, same machine)

| Measurement | Runs | Mean (ms) | Median (ms) | p95 (ms) | Max (ms) |
|---|---|---|---|---|---|
| Socket.IO round trip (emit + ack) | 100 | 0.31 | 0.25 | 0.60 | 1.43 |
| Request created (HTTP) → provider receives `offer:new` | 20 | 67.15 | 61.92 | 112.06 | 112.06 |
| End-to-end: create → offer → provider accept → user receives ACCEPTED | 20 | 76.88 | 67.04 | 136.68 | 136.68 |

These loopback numbers exclude Wi-Fi latency; on a LAN demo the network round-trip time must be added. The end-to-end row measures system latency only, because the provider "accepts" instantly in the benchmark script; human reaction time is not included.

### 25.5 Discussion

- The measured times agree with the O((|V| + |E|) log |V|) analysis: a full single-source search over about 67.6 thousand vertex-plus-arc entries takes about 24 ms.
- The early exit roughly halves the settled set on average (≈ 51% of nodes). A point-to-point query is therefore about twice as fast as a full search.
- Matching against up to eleven ambulance candidates costs roughly nine route calculations (≈ 131 ms against ≈ 14.1 ms per route), as the O(k · Dijkstra) analysis predicts.
- All results come from one machine, one graph and synthetic queries. They are not load tests, and they do not include concurrent users, Wi-Fi or mobile networks.

## 26. Limitations

A complete list is maintained in [project-limitations.md](project-limitations.md). The main points:

1. **Fictional demonstration providers.** Every organisation, hospital, unit and account in the seed data is fictional, named "Demo …" and flagged `is_demo = 1`. Positions are placed at fractions of the bounding box and snapped to real road nodes. Nothing implies that real services exist at those locations.
2. **Simulated traffic.** Traffic factors come from deterministic presets, hashing and admin-placed hotspots, not from measurements. All traffic-dependent results, including the strategy comparison in §25.3, are valid only inside that model. The optional Mapbox ETA is for comparison only, and its Pune coverage was not verified.
3. **Coverage limited to an area around VIT Pune (Bibwewadi).** The graph covers a bounding box of about 18.420–18.530 °N and 73.815–73.920 °E (about 12.2 km × 11.1 km). Requests outside it are rejected with `OUTSIDE_COVERAGE`. Roads that leave the box, and the 85 dropped smaller components, are not routable. 125 nodes outside the largest SCC are never used for snapping.
4. **Self-declared availability and capability.** Availability, capabilities, specialties and resource status are what providers declare. Verification checks the organisation, not the accuracy of each declaration. There are no live bed counts.
5. **In-memory tracking and timer state.** Tracking sessions, movement-simulation timers and offer-expiry timers live in the memory of one Node.js process. After a restart, sessions for active assignments and pending offer timers are rebuilt from the database, but a running movement simulation is not resumed, and the design does not scale beyond one server process.
6. **No 112 / ERSS or 108 integration.** The emergency numbers are shown as a static safety message. ResponLink does not connect to ERSS-112, 108, hospital information systems or the ABDM Health Facility Registry.
7. **Simple travel-time model.** Static free-flow speeds (OSM `maxspeed` or class defaults) times a single factor. There are no turn costs, signal delays, time-dependent weights or emergency-vehicle privileges. The road speeds are assumptions documented in the import script. OSM data can contain errors and missing roads (as Almalki et al., 2025, also note).
8. **Legs are not co-optimised.** Leg 2 (incident to hospital) is computed after a unit accepts, not jointly with leg 1. Leg-2 filtering uses the declared specialty and the emergency-department flag, not resource status.
9. **Sequential offers.** One provider at a time, with a 60 s timeout by default. In the worst case this adds up to 5 × 60 s before the request becomes NO_PROVIDER.
10. **Evaluation is not operational validation.** There were no real patients, dispatchers or traffic. The performance figures are loopback and single-machine. On the criteria of Heidarieh Kohan et al. (2026), ResponLink would rate at most "Partially" for data authenticity and for practical applicability.
11. **Research caveats.** The literature review is structured, not systematic: single reviewer, Crossref only with the top 15 results per query, journal articles only, and title-based screening. Four papers were read as abstracts only and one (Essus et al., 2024) from a secondary source only. Three summaries came from automated HTML extraction, and their numbers should be re-checked against the PDFs. Heidarieh Kohan et al. (2026) had no volume or article number yet, and the author-name order for two references (refs. 11 and 18) needs confirmation. The existing-solutions comparison relies on public documentation; "not verified" does not mean absent.
12. **Not addressed: underserved settings.** Rural and peri-urban settings are outside the prototype.

## 27. Future scope

1. **Real traffic as weights** where per-segment speed data can be licensed and mapped onto OSM edges, with time-dependent shortest paths. A measured comparison of Dijkstra ETAs against an external ETA or observed trips.
2. **Faster queries:** a single reverse Dijkstra from the incident on Gᵀ to rank all units at once; A\* with an admissible heuristic; contraction hierarchies for larger city graphs.
3. **Richer cost model:** turn restrictions and penalties, signal delays, and road-class-specific congestion functions such as the BPR function discussed by Hao et al. (2024) and Luan and Jiang (2024).
4. **Joint two-leg optimisation**, choosing the unit and the hospital together, as formulated by Azarnoush and Nemati (2026), with declared resource status also used for leg 2.
5. **Scalable real-time state:** move sessions and timers to a shared store or message broker so that several server instances can run.
6. **Interoperability design** with ERSS-112, the 108 services and registries such as the ABDM HFR, which would need institutional partnership.
7. **Larger and underserved areas:** multiple city graphs, peri-urban and rural coverage, and offline-tolerant clients.
8. **Field evaluation** with consenting providers, measuring the end-to-end times that §25 could only measure on loopback.
9. **A systematic literature review** (PRISMA, multiple databases, dual screening), replacing the structured review.

## 28. Conclusion

ResponLink shows that a standard Discrete Mathematics result, Dijkstra's shortest-path algorithm with a binary heap, can be the working core of a product-style application on real data. The Pune road network is modelled as a sparse directed weighted graph G = (V, E, w) with 20,710 vertices and 46,873 arcs, travel-time weights w(e) = length(e) / (speed(e) × trafficFactor(e)), one-way streets as single arcs, and snapping restricted to the largest strongly connected component found by Kosaraju's algorithm. The adjacency list stores about 67.6 thousand entries, where an adjacency matrix would need about 429 million cells. The O((|V| + |E|) log |V|) algorithm answers a point-to-point query in a mean of 11.86 ms and ranks providers in about 131 ms.

Around this core, the platform connects provider registration and verification, separate availability and capability declarations, ETA-ordered offers with race-free acceptance, two-leg ambulance routing, and live multi-device tracking. All 51 backend and 9 frontend tests pass, including a brute-force cross-check of Dijkstra. Within the simulated traffic model, ranking by traffic-adjusted travel time avoided slower choices that straight-line selection made in 18 of 60 incidents. That advantage holds by construction inside the model and says nothing about real-world performance.

The project's contribution is an honest, reproducible integration at prototype scale, not a new algorithm and not a dispatch system. Traffic is simulated, providers are fictional, and nothing has been validated in real operations. **In a real emergency in India, call 112.**

## 29. References

Format: APA 7th edition (adapted), as in [research/references.md](research/references.md) and [research/references.bib](research/references.bib). DOIs were verified against Crossref in December 2026.

**Foundational**

- Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. *Numerische Mathematik, 1*(1), 269–271. https://doi.org/10.1007/BF01386390
- OpenStreetMap Foundation. (n.d.). *Copyright and License*. Retrieved December 2026, from https://www.openstreetmap.org/copyright
- Open Data Commons. (n.d.). *Open Database License (ODbL) v1.0*. Retrieved December 2026, from https://opendatacommons.org/licenses/odbl/1-0/

**Peer-reviewed literature**

- Alamri, A. (2023). A smart spatial routing and accessibility analysis system for EMS using catchment areas of Voronoi spatial model and time-based Dijkstra's routing algorithm. *International Journal of Environmental Research and Public Health, 20*(3), 1808. https://doi.org/10.3390/ijerph20031808
- Almalki, M., Aldhahri, E., & Aljojo, N. (2025). Ambulance routing optimization based on emergency medical service availability. *Discover Artificial Intelligence, 5*, 297. https://doi.org/10.1007/s44163-025-00352-3
- Alruwaili, M., Ali, A., Almutairi, M., Alsahyan, A., & Mohamed, M. (2025). LSTM and ResNet18 for optimized ambulance routing and traffic signal control in emergency situations. *Scientific Reports, 15*, 6011. https://doi.org/10.1038/s41598-025-89651-4
- Azarnoush, S., & Nemati, A. (2026). Transportation 4.0 planning in emergency medical services considering real-time ambulance two-phase assignment-routing and mission change. *Scientific Reports, 16*, 26246. https://doi.org/10.1038/s41598-026-56495-5
- Balaban, B.-M., Sacala, I., & Petrescu-Nita, A.-C. (2025). A federated cyber-physical platform for real-time coordination of emergency medical service via 112 integrations. *Journal of Control Engineering and Applied Informatics, 27*(3). https://doi.org/10.61416/ceai.v27i3.9635
- Essus, Y., De La Fuente, R., & Venkitasubramanian, A. (2024). Real-time optimization for relocation and dispatching of emergency medical services with balanced workload and outsourced ride-hailing services. *Computers & Industrial Engineering, 187*, 109823. https://doi.org/10.1016/j.cie.2023.109823 *(Secondary only: content known from Heidarieh Kohan et al., 2026.)*
- Hao, Z., Wang, Y., & Yang, X. (2024). Every second counts: A comprehensive review of route optimization and priority control for urban emergency vehicles. *Sustainability, 16*(7), 2917. https://doi.org/10.3390/su16072917
- Heidarieh Kohan, A., Parvaresh, F., & Nasr Isfahani, M. (2026). Operational decision-making in emergency medical services: A systematic review of dispatch, redeployment, routing, and hospital destination selection. *BMC Emergency Medicine*. Advance online publication, 17 December 2026. https://doi.org/10.1186/s12873-026-01898-w
- Huang, S.-W., Chiou, S.-Y., Chen, R.-C., & Sub-r-pa, C. (2024). Enhancing hospital efficiency and patient care: Real-time tracking and data-driven dispatch in patient transport. *Sensors, 24*(12), 4020. https://doi.org/10.3390/s24124020
- Luan, S., & Jiang, Z. (2024). Does the priority of ambulance guarantee no delay? A MIPSSTW model of emergency vehicle routing optimization considering complex traffic conditions for highway incidents. *PLOS ONE, 19*(4), e0301637. https://doi.org/10.1371/journal.pone.0301637
- Rahmani, R., Sahebi, H., & Jalilvand-Nejad, A. (2026). An integrated decision support system for emergency medical services: Optimizing dispatch, allocation, and ambulance relocation. *Heliyon, 12*(13), e45259. https://doi.org/10.1016/j.heliyon.2026.e45259
- Sabnis, S. P. (2022). Maharashtra Emergency Medical Services: An example of a public-private-initiative. *Bharati Vidyapeeth Medical Journal, 1*(4), 14–20. https://doi.org/10.56136/bvmj/2022_00026
- Sutherland, M., & Chakrabortty, R. K. (2023). An optimal ambulance routing model using simulation based on patient medical severity. *Healthcare Analytics, 4*, 100256. https://doi.org/10.1016/j.health.2023.100256
- Tluli, R., Badawy, A., Salem, S., Barhamgi, M., & Mohamed, A. (2024). A survey of machine learning innovations in ambulance services: Allocation, routing, and demand estimation. *IEEE Open Journal of Intelligent Transportation Systems, 5*, 842–872. https://doi.org/10.1109/OJITS.2024.3514871
- Vijaya Lakshmi, A., Chandra Sekhar, P., Suresh Joseph, K., & Sai Priya, A. (2023). A systematic review of route optimization for ambulance routing problem. In *Proceedings of the Joint 3rd International Conference on Bioinformatics and Data Science (ICBDS 2022)* (Advances in Health Sciences Research, pp. 294–304). Atlantis Press. https://doi.org/10.2991/978-94-6463-164-7_20
- Xu, Y.-Y., Weng, S.-J., Huang, P.-W., Wang, L.-M., Chen, C.-H., Tsai, Y.-T., & Tsai, M.-C. (2024). The emergency medical service dispatch recommendation system using simulation based on bed availability. *BMC Health Services Research, 24*, 1513. https://doi.org/10.1186/s12913-024-12006-8

**Government, operator and product documentation (accessed December 2026)**

- Press Information Bureau, Government of India. (2019a, February 19). *Women Safety initiative of ERSS launched in 16 States/UTs and Mumbai* [Press release; descriptive title]. https://pib.gov.in/PressReleasePage.aspx?PRID=1565197
- Press Information Bureau, Government of India. (2019b, September 20). *Shri Amit Shah launches Emergency Response Support System (ERSS – Dial 112), 'E-Beat Book' System and 'E-Saathi' App* [Press release]. https://pib.gov.in/PressReleasePage.aspx?PRID=1585706
- Press Information Bureau, Government of India. (2026a, July 24). *Update on ABDM: Over 94.87 crore ABHA IDs created under Ayushman Bharat Digital Mission as of 20 July 2026* [Press release]. https://pib.gov.in/PressReleasePage.aspx?PRID=2288848
- Press Information Bureau, Government of India. (2026b, July 6). *PIB Backgrounder: Ayushman Bharat Digital Mission – India's digital health backbone*. https://www.pib.gov.in/PressReleasePage.aspx?PRID=2281466
- EMRI Green Health Services. (n.d.). *Official website*. https://www.emri.in/
- RED.Health. (n.d.). *Official website* (marketing content). https://www.red.health/
- Google. (n.d.-a). *Get directions & show routes* [Google Maps Help]. https://support.google.com/maps/answer/144339
- Google. (n.d.-b). *Traffic and map layers* [Google Maps Help; descriptive title]. https://support.google.com/maps/answer/3092439
- Google. (n.d.-c). *Share your real-time location with others* [Google Help]. https://support.google.com/maps/answer/7326816
- Waze. (n.d.). *About Waze* [Waze Help]. https://support.google.com/waze/answer/6078702
- Mapbox. (n.d.). *Directions API* [Documentation]. https://docs.mapbox.com/api/navigation/directions/

*Author-name notes carried over from `references.md`: confirm the surname order for Heidarieh Kohan et al. (2026) and Vijaya Lakshmi et al. (2023) against the publishers' "Cite this" entries before submission. The `references.bib` file follows the Crossref name split.*

*Data attribution: road network © OpenStreetMap contributors, available under the Open Database License (ODbL 1.0).*
