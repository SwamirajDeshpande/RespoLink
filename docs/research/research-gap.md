# ResponLink – Research Gap Analysis

This document derives ResponLink's research gap from the studies summarised in `literature-review.md`. The gap is framed as an **implementation-and-evaluation gap**, not a novelty claim:

- ResponLink is **not** claimed to be the first system of its kind, or better than published methods or operational services.
- The structured review (see `research-methodology.md`) covered a limited sample. It cannot rule out that comparable integrated systems exist in literature or practice that the review did not find.

The anchor for the analysis is the most recent systematic review found, **Heidarieh Kohan, Parvaresh & Nasr Isfahani (2026), *BMC Emergency Medicine*** (78 studies, PRISMA 2020, covering 2019 to November 2026). Its main conclusions are:

- the EMS decision areas "are not consistently integrated";
- only 12.8% of studies had substantive model validation;
- only **6 of 78 (7.7%)** documented use in live EMS operations;
- routing and traffic navigation (9 studies) and hospital destination selection (7 studies) are the smallest domains.

Hao et al. (2024) and Vijaya Lakshmi et al. (2023) add routing-specific observations.

---

## Summary table

| # | Dimension | What prior work addresses (evidence) | What remains insufficiently integrated or validated | How ResponLink responds (scope only) |
|---|---|---|---|---|
| 1 | Individual service discovery vs multi-organisation coordination | Single-service optimisation dominates: ambulance dispatch, relocation, routing (Tluli et al. 2024; Heidarieh Kohan et al. 2026). Some work links EMS, ambulances and hospitals (Balaban et al. 2025, synthetic data; Fakhouri Amr et al. as described in Heidarieh Kohan et al. 2026). | Coordination across *heterogeneous, independent* organisations (ambulance operators, hospitals, blood banks, fire, police, roadside assistance) in one workflow is rarely studied. Most models assume one operator controlling one fleet. | A shared multi-organisation workflow, from registration to verification, availability, request and acceptance, across six provider types. |
| 2 | Geographic proximity vs traffic-aware travel time | Travel time is the dominant edge cost (Hao et al. 2024). Time-based Dijkstra is used by Alamri (2023) and Almalki et al. (2025). Luan & Jiang (2024) show the fastest route can be 1.5 km longer yet 3.7 minutes quicker. | Traffic is often a constant or a single time slice: a fixed saturation of 0.70 (Alamri), a single Google Maps time slice (Azarnoush & Nemati 2026), straight-line travel at 60 km/h (Tluli et al. illustrative experiment). | Edge weight = distance / (speed × traffic factor), with providers ranked by computed travel time rather than distance. **The traffic factor is simulated and labelled as such.** |
| 3 | Availability vs actual capability | Availability or capacity-aware selection: "service availability" (Almalki et al. 2025), forecast ED/ICU beds (Xu et al. 2024), hospital specialty factor (Rahmani et al. 2026, from abstract). | Capability data are usually assumed, simulated or scraped. The data are rarely *maintained by the providers themselves under verification*. Xu et al. note that capacity-driven recommendation can itself redistribute load. | Providers declare availability (available/busy/unavailable/offline) **separately** from capability (specialties, resources, vehicle type). Matching uses only the declared data, and bed numbers are never invented. |
| 4 | Ambulance dispatch vs hospital destination selection | Two-leg routing is recognised: Type 1 and Type 2 (Vijaya Lakshmi et al. 2023); two-phase ILP (Azarnoush & Nemati 2026). Destination selection is a separate, small domain of 7 studies (Heidarieh Kohan et al. 2026). | Only 35% of the papers surveyed by Vijaya Lakshmi et al. optimised both legs, applying the same constraints to each. Azarnoush & Nemati neglect hospital capacity. Destination choice is seldom linked to *capability-filtered* hospitals inside the same live dispatch flow. | Explicit leg 1 (unit→incident) and leg 2 (incident→suitable hospital, filtered by declared specialty and emergency-department flag; declared resources are displayed with their update time), both computed with the same Dijkstra engine. |
| 5 | Route optimisation vs live provider communication | Routing models output routes or assignments. Communication with crews and facilities is outside the model. | Azarnoush & Nemati (2026) explicitly did **not** build the application "due to technical, technological, internet, and budget restrictions". Tluli et al. (2024) call for bridging "theoretical advancements and practical implementations". | Real-time request push and acceptance or decline over Socket.IO. The status of the request and the provider is visible to the requester, the provider and the admin. |
| 6 | Static vs dynamic traffic | Dynamic routing is usually repeated static re-planning (Hao et al. 2024). Richer traffic models exist (Luan & Jiang 2024: BPR/LSTM, queueing). | Dynamic traffic in working systems depends on proprietary data. Open-data academic prototypes often cannot obtain live traffic for Indian cities. | Periodic ETA re-computation from the current (GPS or simulated) vehicle position on a static graph with refreshed weights. Optional Mapbox driving-traffic ETA is used **for comparison only** and never fed into Dijkstra. |
| 7 | Independent organisations vs shared registration and verification | National facility registries exist: ABDM's Health Facility Registry holds verified facilities, including hospitals and blood banks (PIB, July 2026; see `existing-solutions-comparison.md`). | In the research literature reviewed, provider onboarding and verification are not modelled; fleets and facilities are given inputs. No reviewed study connected verification status to eligibility for dispatch. | Organisation registration, then admin verification, then publishing of availability and capability, with only verified providers eligible for matching. |
| 8 | Algorithmic simulation vs reproducible end-to-end implementation | Many methods are described with pseudocode or solver models. Some share code: Azarnoush & Nemati (Zenodo). | End-to-end, runnable systems covering graph extraction, routing, matching, communication and tracking are rarely published with their code and environment. | A runnable local deployment with documented graph extraction from OSM. The algorithm is implemented from first principles (binary heap, adjacency list), not a black-box routing API. |
| 9 | Real-time evaluation vs purely simulated results | Real-operations evidence is rare: 7.7% of studies (Heidarieh Kohan et al. 2026). Huang et al. (2024) is a real-world exception, but inside a hospital. Xu et al. (2024) state that real-time testing was not conducted. Balaban et al. (2025) use synthetic records. | Few studies test a system *running in real time* with multiple concurrent clients, even at small scale. | A live demonstration on localhost with multiple devices: real GPS (browser geolocation) or simulated movement, and live ETA updates. **This is still not operational validation.** |
| 10 | Urban vs underserved settings | Most case studies are urban: New York (secondary), Riyadh, Jeddah, Tehran, Amol, Melbourne/Victoria, central Taiwan. MEMS in Maharashtra sets distinct urban and rural targets: 20 vs 30 minutes (Sabnis 2022). | Underserved and rural settings, and Indian cities specifically, are thinly represented in the routing literature reviewed. The 2026 systematic review does not centre low-resource settings. | **ResponLink does not close this gap.** Its demonstration area is a bounded urban part of Pune. The gap is recorded as a limitation and as future work. |

---

## Detailed discussion

### 1. Individual service discovery vs multi-organisation coordination

**What exists.** The operations-research literature mostly treats one EMS operator with one homogeneous or typed fleet. Heidarieh Kohan et al. (2026) classify 78 studies into dispatch and allocation, redeployment, integrated models, routing, and destination selection, all of which concern EMS–hospital interaction. Multi-actor coordination appears in two places:

- the federated EMS–ambulance–hospital platform built around 112 by Balaban et al. (2025), evaluated on synthetic data (*from abstract*);
- a multi-agent architecture for hospital-system interoperability (Fakhouri Amr et al.), known here only from the 2026 review's description and not read directly.

**What remains.** Fire and rescue, police, roadside assistance and blood banks rarely sit in the same model or system as ambulances and hospitals, especially when each is an *independent* organisation that decides for itself whether to accept a request. India's ERSS-112 integrates police, fire and health helplines through State Emergency Response Centres (PIB, 2019). That is a government call-centre integration, which is a different layer from a shared provider workflow.

**Defensible gap.** There is a gap in openly documented *prototypes* that show a heterogeneous multi-organisation workflow end to end. ResponLink is a prototype of that workflow. It is not a replacement for ERSS-112 or 108.

### 2. Geographic proximity vs traffic-aware travel time

**What exists.** Travel time rather than distance is the standard edge cost (Hao et al., 2024). Two studies use OSM with time-based Dijkstra: Alamri (2023) in Riyadh and Almalki et al. (2025) in Jeddah. Luan & Jiang (2024) quantify why distance is a poor proxy under congestion.

**What remains.** The traffic input in these prototypes is often fixed or taken from one snapshot. The 2026 review warns that real geography does not by itself make simulated performance authentic.

**ResponLink's position.** ResponLink uses the same graph-theoretic approach. Its traffic factor is **simulated** and is labelled as such in the user interface and in the documentation. ResponLink therefore inherits this limitation and does not resolve it. Its contribution here is transparency: the traffic factor is explicit, and an independent commercial ETA (Mapbox driving-traffic) can be shown alongside for comparison without being mixed into the algorithm.

### 3. Availability vs actual capability

**What exists.** Almalki et al. (2025) filter centres by service availability. Xu et al. (2024) forecast bed availability, and Rahmani et al. (2026) weight a hospital specialty factor (*from abstract*).

**What remains.** In these works the capability or availability data are inputs prepared by the researchers:

- an assumed dataset (Almalki et al.);
- crawled open data (Xu et al.);
- model parameters (Rahmani et al.).

The question of *who maintains the data, and how it is trusted* is not part of the evaluation. Xu et al. also caution that capacity-driven routing can create uneven load.

**ResponLink's position.** ResponLink separates **availability** (a dynamic status) from **capability** (declared specialties and resources). It relies only on what verified providers declare, and it never fabricates bed counts. This is an information-governance design choice. It is not a claim that declared data are accurate; that accuracy is a stated limitation.

### 4. Ambulance dispatch vs hospital destination selection

**What exists.** Vijaya Lakshmi et al. (2023) define Type 1 and Type 2 routing and find that only 35% of the papers they surveyed address both, with identical constraints. Azarnoush & Nemati (2026) formulate a two-phase ILP. Heidarieh Kohan et al. (2026) find only 7 destination-selection studies among 78.

**What remains.** Azarnoush & Nemati neglect hospital capacity. Destination selection is seldom placed in the same running pipeline as unit selection, with each leg using appropriate constraints.

**ResponLink's position.** Leg 1 ranks available units by Dijkstra travel time. Leg 2 restricts candidate hospitals to verified ones with an emergency department and, when requested, the matching declared specialty (declared resources are shown to the crew with their last-updated time but are not used as a filter in the current version), and then ranks them by Dijkstra travel time from the incident. This does not achieve joint optimisation: the legs are computed sequentially and are not co-optimised.

### 5. Route optimisation vs live provider communication

**What exists.** Models produce routes and assignments.

**What remains.** Azarnoush & Nemati (2026) explicitly state that the information system and application were not built. Tluli et al. (2024) identify a theory–practice gap.

**ResponLink's position.** ResponLink implements request notification, acceptance or decline, and status propagation in real time over WebSockets (Socket.IO). It is a small-scale engineering demonstration, not a performance-tested dispatch system.

### 6. Static vs dynamic traffic

**What exists.** According to Hao et al. (2024), most "dynamic" routing re-plans repeatedly over a network treated as static at each step. Rich traffic models (Luan & Jiang 2024) require detector and flow data.

**What remains.** Open, live traffic data for Indian cities are not freely available for academic prototypes. Commercial APIs provide ETAs, but their internals cannot be inspected.

**ResponLink's position.** ResponLink uses periodic re-computation, which matches the common practice Hao et al. describe, with a simulated traffic factor. The optional Mapbox driving-traffic profile, which per Mapbox documentation "factors in current and historic traffic conditions", is shown only as a comparison ETA. This keeps the Discrete Mathematics component (Dijkstra) separate from proprietary inputs.

### 7. Independent organisations vs shared registration and verification

**What exists.** At national level, India's ABDM Health Facility Registry holds "verified healthcare facilities such hospitals, clinics, pharmacies, blood banks etc." (PIB, 24 July 2026), with 5.36 lakh facilities registered as of 20 July 2026.

**What remains.** None of the reviewed research systems models provider onboarding, verification, or the link between verification status and dispatch eligibility. Whether HFR data feed any emergency dispatch workflow was **not verified** in this review.

**ResponLink's position.** ResponLink includes registration and admin verification as first-class steps. Only verified, available providers are eligible for matching. ResponLink does not integrate with HFR.

### 8. Algorithmic simulation vs reproducible end-to-end implementation

**What exists.** Algorithms are typically reported as models, and code is sometimes shared (Azarnoush & Nemati on Zenodo).

**What remains.** Reproducible pipelines that run end to end (OSM extraction, graph building, shortest path, matching, real-time messaging, tracking, user interface) are rarely described in the reviewed studies.

**ResponLink's position.** ResponLink aims at reproducibility on a local machine. Its implementation-and-evaluation gap is the combination of a transparent algorithm with a runnable workflow. It is not a better algorithm.

### 9. Real-time evaluation vs purely simulated results

**What exists.**

- Heidarieh Kohan et al. (2026): 80.8% of studies had only "partial" validation (computational), and only 7.7% documented live use.
- Xu et al. (2024): real-time testing "was not conducted".
- Balaban et al. (2025): synthetic records (*from abstract*).
- Huang et al. (2024) is a counter-example that used real operational data, but in-hospital patient transport (*from abstract*).

**What remains.** There is little evidence from systems running in real time with concurrent users, even at prototype scale.

**ResponLink's position.** ResponLink provides a live, multi-device demonstration: concurrent browsers or phones on a local network, real browser geolocation or simulated movement, and live ETA updates. **This is not operational validation.**

- There are no real patients, no real dispatchers and no real traffic.
- Measurable outcomes are limited to system-level metrics, such as the time to compute a route, the latency of a Socket.IO notification, and (not yet measured, as it needs a Mapbox token) agreement between the Dijkstra ETA and the Mapbox ETA. Any such numbers must come from actual measurements on the project, not from this document.

### 10. Urban vs underserved settings

**What exists.** Almost all case studies are urban. MEMS (Maharashtra) shows that rural response targets differ: 30 minutes rural against 20 minutes urban (Sabnis, 2022).

**What remains.** Routing and coordination for underserved, rural and peri-urban Indian settings are under-represented in what this review found. Sparse OSM coverage and connectivity constraints are likely additional barriers, though this review did not measure them.

**ResponLink's position.** **This gap is not addressed.** The prototype is limited to a bounded urban area of Pune. It is listed here to avoid overstating ResponLink's scope.

---

## Gap statement (for use in the project report)

> Recent systematic evidence (Heidarieh Kohan et al., 2026) shows that EMS dispatch, routing and hospital destination selection are rarely integrated, are mostly evaluated computationally, and are seldom shown working in live operation (6 of 78 studies). Routing studies that use OpenStreetMap and time-based Dijkstra (Alamri, 2023; Almalki et al., 2025) and two-phase assignment models (Azarnoush & Nemati, 2026) establish the algorithmic basis. However, they stop short of a running multi-organisation workflow; Azarnoush & Nemati explicitly did not build the application. ResponLink addresses this **implementation-and-evaluation gap** at prototype scale. It combines verified multi-organisation provider registration, separate availability and capability declarations, Dijkstra travel-time ranking on an OSM-derived Pune road graph, two-leg ambulance routing with capability-filtered hospital selection, real-time request acceptance, and live tracking in one reproducible system demonstrated across multiple devices. Traffic is simulated, the data are demonstration data, and the system has not been validated in real EMS operations. ResponLink is an academic prototype and not a dispatch system; in an emergency in India, call 112.

---

## Threats to validity of this gap analysis

1. **Limited search.** The structured review screened 143 Crossref title records (134 unique) plus the starter list. It was not a systematic review, so integrated systems may exist that it did not find, especially non-indexed industry systems.
2. **Partial reading.** Several papers were assessed from their abstract only: Rahmani et al.; Sutherland & Chakrabortty; Huang et al.; Balaban et al. One paper, Essus et al., is known only from a secondary description.
3. **Reliance on one review.** Many quantitative statements about the field come from a single systematic review, Heidarieh Kohan et al. (2026), whose quality framework the authors designed for that review.
4. **Product landscape.** Commercial and government systems may contain capabilities that are not publicly documented. See `existing-solutions-comparison.md`, where unverifiable items are marked "not verified".
