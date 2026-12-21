# ResponLink – Structured Literature Review

**Project:** ResponLink – a unified emergency-service coordination and smart-routing web platform (academic Discrete Mathematics mini-project).
**Review type:** Structured (not systematic) literature review. See `research-methodology.md` for the search process, the counts and the limitations.
**Review window:** 2022–2026, plus two foundational references (Dijkstra, 1959; OpenStreetMap/ODbL).
**Date of review:** December 2026.

---

## 0. How to read this document

Each entry gives the bibliographic details checked against Crossref and the publisher's page, then a structured summary. The label beside **Source read** shows how much of the paper the summary rests on:

- **Full text**: the open-access full text (PDF or HTML) was read, though not always every section in detail. Where only some sections were read, this is stated.
- **Abstract only**: only the abstract was available or read. Statements drawn from the abstract are marked *(from abstract)*.
- **Secondary only**: neither the full text nor the abstract could be retrieved. The summary relies on a description in another paper, and this is stated explicitly.

No result, number or method below comes from anywhere except the source named. Where a paper does not report something, the entry says "not reported in the material read".

---

## 1. Starter papers (bibliographic metadata verified)

### 1.1 Hao, Wang & Yang (2024) – EMV routing and priority control review

| Field | Detail |
|---|---|
| **Title** | Every Second Counts: A Comprehensive Review of Route Optimization and Priority Control for Urban Emergency Vehicles |
| **Authors** | Zhengbo Hao, Yizhe Wang, Xiaoguang Yang |
| **Year** | 2024 (published online 31 March 2024) |
| **Venue** | *Sustainability* (MDPI), vol. 16, no. 7, article 2917 |
| **DOI** | [10.3390/su16072917](https://doi.org/10.3390/su16072917) (open access, CC BY 4.0) |
| **Source read** | Full text (about the first 100,000 of roughly 157,000 characters of the HTML version were processed) and abstract |

- **Research problem:** Emergency vehicles (EMVs) are delayed by congestion and by poor priority-control strategies. Those strategies also affect social vehicles (SVs). The paper reviews how EMV routes are chosen and how priority is given to EMVs along them.
- **Methodology:** A literature review with bibliometric analysis. The authors searched Web of Science Core Collection, used Google Scholar for forward ("cited by") searches, and applied backward and forward snowballing. They set no publication-year restriction and ran the searches in March 2024. They used VOSviewer 1.6.18 for keyword co-occurrence (99 of 3,086 keywords mapped) and for journal co-citation. The total number of papers reviewed was not stated in the portion read.
- **Algorithms covered:** The review groups the literature into three parts:
  - **EMV travel-time prediction (EMV-TTP):** model-based methods (including the BPR function), simulation-based methods (cellular automata, SUMO), API-based methods, and UAV-based methods.
  - **EMV routing optimisation (EMV-RO):** static routing (Dijkstra and variants, A\*, k-shortest path, genetic algorithms, fuzzy Dijkstra), dynamic routing (Dijkstra variants, A\*, particle swarm optimisation, and others), and routing with additional support (D\* Lite or Dijkstra combined with signal priority, lane reservation, and reinforcement learning).
  - **EMV traffic priority control (EMV-TPC):** strategies at intersections and on road links.
- **Dataset/environment:** Not applicable, because this is a review.
- **Main findings:**
  - Most EMV-RO studies use travel time as the edge cost.
  - "Dynamic" routing is usually implemented as repeated static re-planning of the remaining route.
  - Few studies optimise routing and priority control jointly.
  - Many studies that rely on connected vehicles are tested only in simulation.
  - Future directions: mine real EMV data, model EMV-specific characteristics, develop active priority control, quantify impacts on SVs, and adopt emerging technologies with field validation.
- **Limitations:** The portion read contains no dedicated limitations section. The authors note that simulations may deviate from reality and that on-site validation is needed. Searching a single primary database (Web of Science) may miss engineering conference literature.
- **Relevance to ResponLink:**
  - It supports ResponLink's choice of travel time rather than distance as the Dijkstra edge weight (weight = distance / (speed × traffic factor)).
  - It supports framing ResponLink's "dynamic" ETA updates as periodic re-computation on a static graph whose weights are refreshed. That is a recognised and defensible approach, not true time-dependent shortest paths.
  - Signal priority control is out of scope for ResponLink.

### 1.2 Alamri (2023) – Voronoi catchments and time-based Dijkstra for EMS

| Field | Detail |
|---|---|
| **Title** | A Smart Spatial Routing and Accessibility Analysis System for EMS Using Catchment Areas of Voronoi Spatial Model and Time-Based Dijkstra's Routing Algorithm |
| **Authors** | Abdullah Alamri (sole author) |
| **Year** | 2023 (published 18 January 2023) |
| **Venue** | *International Journal of Environmental Research and Public Health* (MDPI), vol. 20, no. 3, article 1808 |
| **DOI** | [10.3390/ijerph20031808](https://doi.org/10.3390/ijerph20031808) (open access, CC BY 4.0) |
| **Source read** | Full text (HTML) and abstract |

- **Research problem:** Mistaken ambulance dispatch and poor route choice cause late arrival. The paper asks how to identify, within a reasonable time, the ambulance unit that can reach an emergency point fastest, both inside the point's own catchment area and in adjacent ones.
- **Methodology:**
  - Network Voronoi diagrams are built with EMS stations as generators, so each road node is assigned to its network-nearest station.
  - A four-phase process follows: determine the catchment, generate candidates from that catchment and adjacent ones, compute time-based distances, then iterate to rank candidates.
  - Implementation used Python with PostgreSQL/PostGIS.
- **Algorithms:**
  - A time-based Dijkstra routing algorithm (TDRA).
  - The edge travel time is computed from segment length and speed limit and adjusted by a traffic-density/saturation term. The paper states that weights combine "length, velocity, and saturation flow".
  - Where no speed limit was available, an average speed of 40 km/h was used.
- **Dataset/environment:**
  - Riyadh, Saudi Arabia, with 30 EMS stations shown.
  - The road network came from OpenStreetMap.
  - Random addresses were used for the catchment tests.
  - The saturation level was fixed at 0.70 for the simulation.
  - One emergency scenario was simulated, on a Windows 10 / Core i7 / 16 GB machine.
- **Main findings:** In the simulated scenario, the system identified the nearest candidate unit inside the catchment and three candidates in adjacent catchments (*from abstract and full text*). A length-only Dijkstra cost is compared with the TDRA cost, but the unit of that comparison is not clearly defined in the text.
- **Limitations (stated by the author):**
  - The saturation level is a user-set constant, although the author says that "this value constantly changes from time to time".
  - Travel-time accuracy was not measured against observed ambulance arrivals.
  - Future work includes road conditions and obstacles, and practical deployment.
- **Relevance to ResponLink:** This paper is the closest methodological precedent to ResponLink's routing core: Dijkstra over an OSM-derived road graph with time-based edge weights scaled by a traffic factor. Two differences follow from it:
  - ResponLink also uses a scenario-level traffic factor. It therefore carries the same limitation, and its traffic is labelled as simulated.
  - ResponLink differs in what it is: an end-to-end multi-organisation workflow (registration, verification, availability, request acceptance, live tracking) rather than a GIS analysis tool.

### 1.3 Xu et al. (2024) – Dispatch recommendation from forecast bed availability

| Field | Detail |
|---|---|
| **Title** | The emergency medical service dispatch recommendation system using simulation based on bed availability |
| **Authors** | Yeong-Yuh Xu, Shao-Jen Weng, Ping-Wen Huang, Lee-Min Wang, Chih-Hao Chen, Yao-Te Tsai, Ming-Che Tsai |
| **Year** | 2024 (published 30 November 2024) |
| **Venue** | *BMC Health Services Research*, vol. 24, article 1513 |
| **DOI** | [10.1186/s12913-024-12006-8](https://doi.org/10.1186/s12913-024-12006-8) (open access, CC BY-NC-ND 4.0) |
| **Source read** | Full text (PDF) |

- **Research problem:** In Taiwan, ambulance crews often do not know a hospital's bed status until they arrive, which leads to overcrowding and diversion. The goal was to forecast emergency department (ED) and ICU bed availability and recommend a destination ED.
- **Methodology:**
  - A web crawler continuously collects open data from emergency information systems.
  - An "arrival transfer mechanism" converts the raw data into simulation input.
  - Forecasts are produced with a discrete-event simulation (DES), the "ABFS" prototype.
  - The forecasts are combined with routing distance from Google Maps and an eight-dimensional hospital assessment to recommend an ED.
- **Algorithms:** Discrete-event simulation with exponential inter-arrival assumptions, combined with a rule-based or weighted hospital ranking. Routing distance comes from Google Maps rather than the authors' own routing algorithm.
- **Dataset/environment:** 10 selected hospitals in central Taiwan, using historical and open data.
- **Main findings:**
  - Forecast accuracy for the next 20, 40 and 60 minutes was high in most hospitals. In one reported example, ED and ICU accuracies were [100%, 88.7%], [100%, 90.5%] and [100%, 92.1%].
  - Two scenarios demonstrate hospital recommendations based on beds, distance and assessment.
- **Limitations (stated):**
  - Real-time testing "was not conducted due to resource and time limitations". The system was validated using historical and simulated data.
  - The authors caution that recommending hospitals with free capacity could itself cause uneven distribution and overload.
  - Pilot programmes with EMS providers are proposed.
- **Relevance to ResponLink:** This paper supports the second leg of the ambulance flow (incident to suitable hospital) and capability-aware destination choice. It also justifies ResponLink's deliberate choice not to invent bed data: ResponLink filters destination hospitals only by declared specialty and emergency-department status, and shows each hospital's declared resources with their update time. Its stated lack of real-time testing is one of the evaluation gaps that ResponLink's live multi-device demonstration partly addresses, at prototype scale only.

### 1.4 Tluli et al. (2024) – Survey of machine learning in ambulance services

| Field | Detail |
|---|---|
| **Title** | A Survey of Machine Learning Innovations in Ambulance Services: Allocation, Routing, and Demand Estimation |
| **Authors** | Reem Tluli, Ahmed Badawy, Saeed Salem, Mahmoud Barhamgi, Amr Mohamed |
| **Year** | 2024 |
| **Venue** | *IEEE Open Journal of Intelligent Transportation Systems*, vol. 5, pp. 842–872 |
| **DOI** | [10.1109/OJITS.2024.3514871](https://doi.org/10.1109/OJITS.2024.3514871) (open access, CC BY 4.0; IEEE Xplore document 10787208) |
| **Source read** | Full text (PDF). The experiment, future-directions and conclusion sections were read closely; the other sections were skimmed. |

- **Research problem:** How machine learning (ML) is used in ambulance allocation, routing, demand estimation and simulation, and what challenges remain.
- **Methodology:**
  - A narrative or comprehensive survey. A formal systematic search protocol was not identified in the portions read.
  - The paper adds a small illustrative experiment built in Python with OpenAI Gym and SimPy.
  - The experiment compares redeployment and dispatch strategies, including random assignment, MCLP, MALP and deep reinforcement learning (DDQN, 3dqn), with 50–90 ambulances on a synthetic 30 km² area with 20 stations.
  - Ambulances in the experiment travel in straight lines at 60 km/h.
- **Algorithms covered:** Covering-location models (MCLP, MALP), metaheuristics (GA, simulated annealing, tabu search), deep reinforcement learning, and ML demand-forecasting models (for example LSTM).
- **Dataset/environment:** A synthetic simulation for the illustrative experiment; otherwise not applicable.
- **Main findings:**
  - In the authors' simulation, random assignment had the highest average response times.
  - The DRL approaches (3dqn) gave low response times but at much higher computation time.
  - Future directions: adaptive ML, integration of real-time traffic and other data sources, demand forecasting, ethics and fairness, and interdisciplinary collaboration "for bridging the gap between theoretical advancements and practical implementations".
- **Limitations:** The illustrative experiment uses straight-line travel and synthetic incidents, not a road network.
- **Relevance to ResponLink:** It identifies real-time data integration and the theory–practice gap as open problems. ResponLink uses no ML. Its contribution is a transparent, deterministic graph algorithm (Dijkstra) inside a working real-time workflow, which suits a Discrete Mathematics project.

### 1.5 Almalki, Aldhahri & Aljojo (2025) – Routing with EMS service availability

| Field | Detail |
|---|---|
| **Title** | Ambulance routing optimization based on emergency medical service availability |
| **Authors** | Mona Almalki, Eman Aldhahri, Nahla Aljojo |
| **Year** | 2025 (published 29 October 2025; received January 2025, accepted May 2025) |
| **Venue** | *Discover Artificial Intelligence* (Springer), vol. 5, article 297 |
| **DOI** | [10.1007/s44163-025-00352-3](https://doi.org/10.1007/s44163-025-00352-3) (open access, CC BY-NC-ND 4.0) |
| **Source read** | Full text (PDF) |

- **Research problem:** Existing systems compute the quickest route to the nearest facility but ignore whether that facility has the needed services. This can send patients to unsuitable or overcrowded centres.
- **Methodology:** Three stages:
  1. EMS centre and incident locations are placed on a Jeddah road graph extracted from OpenStreetMap with Python.
  2. "Time-based selection": Dijkstra ranks the EMS centres by routing time.
  3. "Service-based selection": the time-ranked list is filtered by a "Service Availability" metric covering doctors, beds, critical-care units and injury type.

  The paper also formulates a generalised Dijkstra cost function that includes service availability.
- **Algorithms:** A customised, time-based Dijkstra algorithm.
- **Dataset/environment:**
  - Jeddah, Saudi Arabia.
  - The OSM road network, with EMS location names and coordinates from the Ministry of Health website.
  - Accident nodes were generated randomly. The service-availability data are kept in a separate dataset whose provenance is not clearly described in the material read.
- **Main findings:** The model selected a centre (labelled "115,881") with balanced availability of the required services. The authors report that it outperforms a constrained-shortest-path baseline in response time and service adequacy.
- **Limitations (stated):** OSM errors and missing roads; dependence on crowd-sourced data accuracy; random accident generation; and the need for practical case studies to demonstrate real-world improvement.
- **Relevance to ResponLink:** This is very close to ResponLink's two-step logic (rank by Dijkstra travel time, then filter by declared capability) and to its OSM-based graph. ResponLink differs in three ways:
  - Capability data come from verified provider organisations' own declarations, not an assumed dataset.
  - The ranking is presented to providers who must accept requests in real time.
  - The prototype is demonstrated live across multiple devices.

### 1.6 Essus, De La Fuente & Venkitasubramanian (2024) – Real-time relocation and dispatch

| Field | Detail |
|---|---|
| **Title** | Real-time optimization for relocation and dispatching of Emergency Medical Services with balanced workload and outsourced ride-hailing services |
| **Authors** | Yamil Essus, Rodrigo De La Fuente, Akshay Venkitasubramanian |
| **Year** | 2024 (issue date January 2024, vol. 187; Semantic Scholar lists 2023, which is likely the online-first year) |
| **Venue** | *Computers & Industrial Engineering* (Elsevier), vol. 187, article 109823 |
| **DOI** | [10.1016/j.cie.2023.109823](https://doi.org/10.1016/j.cie.2023.109823) (subscription; a green open-access SSRN preprint is indexed at doi:10.2139/ssrn.4516128) |
| **Source read** | **Secondary only.** ScienceDirect and SSRN both refused automated access (HTTP 403 / "Content Blocked"), and Crossref, OpenAlex and Semantic Scholar hold no abstract. **The content below has not been verified against the paper itself.** It comes from the description in Heidarieh Kohan et al. (2026) (§1.7). |

- **Research problem, methodology and findings (secondary, per Heidarieh Kohan et al., 2026):**
  - The paper addresses the interaction between real-time dispatch, redeployment, crew workload and response performance.
  - It uses a simulation-based optimisation framework that updates relocation decisions with operational information.
  - In a New York City case study, the modelled proportion of life-threatening calls reached within four minutes rose by more than 10% compared with a coverage-based approach.
  - It considers ride-hailing services for lower-severity calls.
- **Algorithms, dataset, limitations:** Not verified, so not reported here.
- **Relevance to ResponLink:** The paper is relevant in principle, because outsourcing low-severity transport to third parties is a form of cross-organisation coordination. However, ResponLink's documentation should cite it only for the secondary-reported facts above, or after obtaining the full text through a library.

### 1.7 Heidarieh Kohan, Parvaresh & Nasr Isfahani (2026) – Systematic review of EMS operational decisions

| Field | Detail |
|---|---|
| **Title** | Operational decision-making in emergency medical services: a systematic review of dispatch, redeployment, routing, and hospital destination selection |
| **Authors** | Amir Heidarieh Kohan, Fereshteh Parvaresh, Mehdi Nasr Isfahani. Crossref records the family names as "Kohan" and "Isfahani", with given names "Amir Heidarieh" and "Mehdi Nasr". |
| **Year** | 2026 (published online 17 December 2026) |
| **Venue** | *BMC Emergency Medicine* (volume and article number not yet shown in Crossref at the time of checking) |
| **DOI** | [10.1186/s12873-026-01898-w](https://doi.org/10.1186/s12873-026-01898-w) (open access, CC BY-NC-ND 4.0) |
| **Source read** | Full text (HTML): abstract, methods, methodological-assessment results, the routing and hospital-destination sections, and the limitations |

- **Research problem:** EMS decisions (allocation, dispatch, repositioning, routing and hospital destination selection) are interdependent, but the literature treats them with separate frameworks. The review synthesises them and assesses the strength of the evidence.
- **Methodology:**
  - PRISMA 2020 systematic review. The protocol was not prospectively registered.
  - Scopus, PubMed and Web of Science Core Collection were searched for 2019 to November 2026.
  - 12,618 records were identified, 5,842 duplicates removed and 6,776 screened. 345 full texts were assessed and 78 studies included.
  - A purpose-built four-dimension assessment was applied: data authenticity, model validation, robustness and practical applicability.
- **Algorithms:** Across the included studies: mathematical optimisation (MILP and others), simulation, machine learning and reinforcement learning.
- **Dataset/environment:** Not applicable, because this is a review.
- **Main findings:**
  - Studies by domain: dispatch and resource allocation 26; dynamic repositioning and redeployment 9; integrated operational models 27; **ambulance routing and traffic navigation 9**; **hospital destination selection 7**.
  - Data authenticity: 59.0% "Yes", 30.75% "Partially", 10.25% "No".
  - Model validation: only 12.8% "Yes" and 80.8% "Partially". Most evaluation was computational rather than validated against observed operations.
  - Robustness: 37.2% "Yes".
  - **Practical applicability: only 6 of 78 studies (7.7%) documented use in live EMS operations.**
  - Conclusion: dispatch, redeployment, routing and destination selection "are not consistently integrated". Future work should prioritise coordinated decision frameworks, realistic uncertainty, transparent benchmarking and real-world evidence.
  - The review explicitly notes that real geographic data, such as road networks, does not by itself make simulated EMS demand or performance authentic.
- **Limitations (stated):** The protocol was not registered. Only three databases were searched, so the search cannot be assumed exhaustive. The assessment framework was purpose-built and is not a standard risk-of-bias tool.
- **Relevance to ResponLink:** This is the most recent and most comprehensive evidence base, and the anchor for `research-gap.md`. Its findings (weak integration across decisions, few routing and destination studies, and very little live operational evidence) define the gap that ResponLink addresses as an integrated workflow prototype. The same assessment also shows that ResponLink, which uses simulated traffic and demonstration data, would itself be rated only "Partially" on data authenticity and practical applicability.

### 1.8 Vijaya Lakshmi et al. (2023) – Review of route optimisation for the ambulance routing problem

| Field | Detail |
|---|---|
| **Title** | A Systematic Review of Route Optimization for Ambulance Routing Problem |
| **Authors** | A. Vijaya Lakshmi, Perike Chandra Sekhar, K. Suresh Joseph, A. Sai Priya |
| **Year** | 2023 |
| **Venue** | *Proceedings of the Joint 3rd International Conference on Bioinformatics and Data Science (ICBDS 2022)*, series *Advances in Health Sciences Research*, Atlantis Press, pp. 294–304. This is a **conference proceedings chapter**, not a journal article. |
| **DOI** | [10.2991/978-94-6463-164-7_20](https://doi.org/10.2991/978-94-6463-164-7_20) (open access, CC BY-NC 4.0; PDF at https://www.atlantis-press.com/article/125987786.pdf) |
| **Source read** | Full text (PDF) |

- **Research problem:** A survey of recent ambulance routing problem (ARP) studies and the routing issues they raise.
- **Methodology:**
  - Recent articles from 2015 to 2022 were surveyed, drawn from "IEEE, Science Direct, Research gate and ACM".
  - Methods, datasets, merits and limitations are tabulated.
  - Routing is split into **Type 1** (depot to incident, "response time") and **Type 2** (incident to hospital, "travel time").
  - Despite the title, the text read reports no PRISMA-style screening protocol and no record counts.
- **Algorithms covered:** Dijkstra, A\* (including an "advanced A\*" variant), genetic algorithms, ant colony optimisation, and AHP combined with GIS, among others.
- **Dataset/environment:** Not applicable, because this is a review.
- **Main findings:**
  - Only 35% of the surveyed papers optimised both legs, Type 1 and Type 2, and those papers applied the same constraints to both.
  - Only a few studies considered the patient's initial diagnosis when choosing a hospital with the needed facility. The medical condition was not used in choosing the route.
  - Interfacility transfer and safety metrics (road quality, weather, pollution) are under-explored.
- **Limitations:** The "systematic" label is not backed by a reported protocol. The source list includes ResearchGate, which is not a bibliographic database. The paper is short.
- **Relevance to ResponLink:** Directly supports ResponLink's **two-leg ambulance model** (unit to incident, then incident to suitable hospital) and its capability-filtered hospital choice for leg 2. It is also an Indian-authored source (Pondicherry University).

---

## 2. Additional papers identified (2022–2026)

### 2.1 Luan & Jiang (2024) – MIPSSTW emergency vehicle routing under complex traffic

| Field | Detail |
|---|---|
| **Title** | Does the priority of ambulance guarantee no delay? a MIPSSTW model of emergency vehicle routing optimization considering complex traffic conditions for highway incidents |
| **Authors** | Siliang Luan, Zhongtai Jiang |
| **Year** | 2024 (18 April 2024) |
| **Venue** | *PLOS ONE*, vol. 19, no. 4, e0301637 |
| **DOI** | [10.1371/journal.pone.0301637](https://doi.org/10.1371/journal.pone.0301637) (open access, CC BY 4.0) |
| **Source read** | Full text (HTML) and abstract. Some equations are rendered as images and were not readable. |

- **Research problem:** Emergency vehicles are still delayed despite having priority, especially for highway incidents that involve urban roads, intersections and ramp-weave sections.
- **Methodology:**
  - A mixed-integer linear programming model with semi-soft time windows (MIPSSTW).
  - Travel time is estimated separately for road segments, intersections and ramp-weave sections:
    - road segments: an improved BPR function, with parameters estimated by an LSTM;
    - intersections: queueing theory (Poisson arrivals, Little's law, green ratio);
    - ramp-weave sections: a fixed-detector method.
  - The model is solved with a modified cuckoo search (MCS) that adds Lévy flight, dynamic inertia weight and neighbourhood moves.
- **Algorithms:** MILP, modified cuckoo search, and comparisons with GA, PSO and ACO.
- **Dataset/environment:**
  - "Chinese emergency medical system data" from Jilin University, available under licence.
  - A test network of 71 nodes and 123 segments, with 3 hospitals, 3 bases and 2 real highway incidents.
- **Main findings:**
  - For incident 1, the proposed route was 1.5 km longer but reduced travel time by 3.7 minutes and average delay by 3.2 minutes. The reported improvement ratios were 12%, 31% and 21%.
  - For incident 2, travel time fell by 2.2 minutes.
  - MCS outperformed GA, PSO and ACO in most of 15 reported runs.
- **Limitations (stated or implied):**
  - Call queueing, crew preparation and boarding time are excluded.
  - Homogeneous driver behaviour is assumed.
  - Each ambulance serves one incident.
  - Only two incident scenarios are used.
  - MCS may be weak on high-dimensional multi-objective problems.
- **Relevance to ResponLink:** The paper shows that the shortest-distance route is not the fastest under congestion. This is the core rationale for ResponLink's time-weighted edges. It also shows a much richer traffic model than ResponLink's simulated multiplicative factor, so it is a useful contrast when discussing ResponLink's limitations.

### 2.2 Azarnoush & Nemati (2026) – Real-time two-phase ambulance assignment and routing

| Field | Detail |
|---|---|
| **Title** | Transportation 4.0 planning in emergency medical services considering real-time ambulance two-phase assignment-routing and mission change |
| **Authors** | Saba Azarnoush, Arash Nemati |
| **Year** | 2026 (published 9 June 2026) |
| **Venue** | *Scientific Reports*, vol. 16, article 26246 |
| **DOI** | [10.1038/s41598-026-56495-5](https://doi.org/10.1038/s41598-026-56495-5) (open access, CC BY-NC-ND 4.0) |
| **Source read** | Full text (PDF) |

- **Research problem:** Real-time ambulance assignment and routing in two phases (ambulance to patient, then patient to hospital), including mission changes when conditions update.
- **Methodology:**
  - A conceptual Intelligent Emergency Information System (IEIS) is proposed.
  - An integer linear programming model minimises total travel time over both phases.
  - The model is re-solved when inputs change: a new call, or an ambulance breakdown.
- **Algorithms:** ILP solved with CPLEX in GAMS 24.1.
- **Dataset/environment:**
  - Amol city, Iran: 25 street nodes, 9 ambulance nodes, 6 call nodes and 5 hospitals.
  - Travel times between nodes were taken from Google Maps for one arbitrary time slice.
  - The code and data are shared on Zenodo.
- **Main findings:** Re-solving the model produced updated assignments and routes, including reassigning ambulance missions. The authors present this as evidence that the model is flexible under real-time updates *(from abstract and conclusions)*.
- **Limitations (stated):**
  - "Designing and implementing the suggested conceptual model of IEIS was not applicable in the case study". The authors **did not build an application or software** "due to technical, technological, internet, and budget restrictions".
  - Hospital capacity and service times are neglected.
  - Travel times are deterministic.
  - Time complexity at metropolitan scale was not assessed.
  - Interconnection between EMS systems in adjacent cities is not modelled.
- **Relevance to ResponLink:** This is strong recent evidence that (a) two-leg routing is an active research topic and (b) even recent work stops at the model level and explicitly leaves the software and real-time system unbuilt. ResponLink's contribution is that implementation layer: live provider communication over Socket.IO, ETA re-computation and tracking, at small scale and without optimality claims.

### 2.3 Alruwaili et al. (2025) – LSTM and ResNet18 for ambulance detection and signal control

| Field | Detail |
|---|---|
| **Title** | LSTM and ResNet18 for optimized ambulance routing and traffic signal control in emergency situations |
| **Authors** | Madallah Alruwaili, Ali Ali, Mohammed Almutairi, Abdulaziz Alsahyan, Mahmood Mohamed |
| **Year** | 2025 (19 February 2025) |
| **Venue** | *Scientific Reports*, vol. 15, article 6011 |
| **DOI** | [10.1038/s41598-025-89651-4](https://doi.org/10.1038/s41598-025-89651-4) (open access, CC BY-NC-ND 4.0) |
| **Source read** | Full text (PDF): abstract, dataset and evaluation sections |

- **Research problem:** Signal control that does not adapt to ambulances causes congestion delays around them.
- **Methodology:** A system for detecting ambulances and prioritising traffic signals:
  - audio: MFCC features classified by an LSTM;
  - visual: ResNet18 with transfer learning;
  - the two streams are fused by empirical risk minimisation;
  - a Raspberry Pi controls the signal.
- **Algorithms:** LSTM, ResNet18 and multimodal fusion. The paper discusses A\* and Dijkstra with map services as background, but its evaluated contribution is detection and signal control, not route computation.
- **Dataset/environment:** Two public datasets (vehicle images and emergency siren sounds) and a simulation or prototype environment.
- **Main findings:** Accuracy of 98.3% for audio, 98.1% for visual, and 99% for the fused model.
- **Limitations:** The reported results are classification metrics. In the sections read, no field measurement of ambulance travel-time savings was found.
- **Relevance to ResponLink:** This represents the "priority control" branch identified by Hao et al. ResponLink does not do signal pre-emption. The paper is cited to delimit ResponLink's scope and to show that "routing" papers often evaluate component accuracy rather than end-to-end response.

### 2.4 Rahmani, Sahebi & Jalilvand-Nejad (2026) – Integrated EMS decision support

| Field | Detail |
|---|---|
| **Title** | An integrated decision support system for emergency medical services: Optimizing dispatch, allocation, and ambulance relocation |
| **Authors** | Reza Rahmani, Hadi Sahebi, Amir Jalilvand-Nejad |
| **Year** | 2026 (August 2026 issue) |
| **Venue** | *Heliyon* (Elsevier/Cell Press), vol. 12, no. 13, e45259 |
| **DOI** | [10.1016/j.heliyon.2026.e45259](https://doi.org/10.1016/j.heliyon.2026.e45259) |
| **Source read** | **Abstract only.** The publisher page refused automated access (HTTP 403). |

- **Research problem (from abstract):** Real-time decisions on ambulance dispatch, patient-to-hospital allocation and relocation.
- **Methodology (from abstract):**
  - An integrated multi-objective MILP.
  - Calls are classified into three urgency levels.
  - Hospital allocation considers proximity and a hospital "specialty factor".
  - Three objectives: minimise total travel time, maximise allocation to relevant specialty hospitals, and maximise response rate.
  - A sensitivity analysis covers capacity, fleet size and the specialty factor.
- **Dataset/environment (from abstract):** The EMS system of the eastern region of Tehran.
- **Main findings (from abstract):** The model gave a "substantial improvement in key performance indicators" over the current situation. Specific numbers were not read.
- **Limitations:** Not assessed, because only the abstract was read.
- **Relevance to ResponLink:** This is a recent example of joining specialty-aware hospital allocation with dispatch at the model level. ResponLink applies the same idea operationally: hospitals declare their specialties and resources; leg 2 filters on the declared specialty and shows the declared resources.

### 2.5 Sutherland & Chakrabortty (2023) – Ambulance routing by patient severity

| Field | Detail |
|---|---|
| **Title** | An optimal ambulance routing model using simulation based on patient medical severity |
| **Authors** | Matthew Sutherland, Ripon K. Chakrabortty |
| **Year** | 2023 (December 2023 issue) |
| **Venue** | *Healthcare Analytics* (Elsevier), vol. 4, article 100256 |
| **DOI** | [10.1016/j.health.2023.100256](https://doi.org/10.1016/j.health.2023.100256) |
| **Source read** | **Abstract only**, from OpenAlex, plus the description in Heidarieh Kohan et al. (2026). Identified by backward citation from that review. |

- **Research problem (from abstract):** Choosing optimal ambulance paths that account for patient severity, multiple ambulances, dispatch locations and hospitals.
- **Methodology (from abstract):** A simulation model.
- **Dataset/environment (from abstract):** Real Australian Government hospital-admission data, focused on three local government areas (LGAs) in Victoria/Melbourne.
- **Main findings (from abstract):** An average Code 1 arrival time of 15 minutes across the three LGAs, with good performance when parameters were restricted.
- **Limitations:** The review by Heidarieh Kohan et al. characterises the evidence as simulation-based rather than post-implementation. The full text was not read.
- **Relevance to ResponLink:** This links severity and incident type to routing and destination. ResponLink records incident type and severity in a request and uses them to filter providers and hospitals, though not to change the route cost.

### 2.6 Huang et al. (2024) – Real-time tracking and data-driven dispatch in hospital patient transport

| Field | Detail |
|---|---|
| **Title** | Enhancing Hospital Efficiency and Patient Care: Real-Time Tracking and Data-Driven Dispatch in Patient Transport |
| **Authors** | Su-Wen Huang, Shyue-Yow Chiou, Rung-Ching Chen, Chayanon Sub-r-pa |
| **Year** | 2024 (20 June 2024) |
| **Venue** | *Sensors* (MDPI), vol. 24, no. 12, article 4020 |
| **DOI** | [10.3390/s24124020](https://doi.org/10.3390/s24124020) (open access, CC BY 4.0) |
| **Source read** | **Abstract only** (from Crossref) |

- **Research problem (from abstract):** Manual dispatch of patient transport inside hospitals causes delays. The authors also note that "existing dispatch management algorithms are often evaluated in simulation environments, raising concerns about their real-world applicability."
- **Methodology (from abstract):** A real-world experiment at Taichung Veterans General Hospital, Taiwan. IoT beacons were used for real-time tracking of staff and devices, and the results were assessed with process-capability analysis.
- **Dataset/environment (from abstract):** Hospital data from January to December 2021.
- **Main findings (from abstract):** The overtime delay was 41.0% with traditional dispatch and 26.5% with Beacon dispatch.
- **Limitations:** The study covers transport inside a hospital, not pre-hospital EMS on roads. Only the abstract was read.
- **Relevance to ResponLink:** This is evidence that real-time tracking combined with data-driven dispatch, evaluated in real operations, can measurably reduce delays. It also explicitly supports the "simulation versus real-world evaluation" gap.

### 2.7 Balaban, Sacala & Petrescu-Nita (2025) – Federated platform with 112 integration

| Field | Detail |
|---|---|
| **Title** | A Federated Cyber-Physical Platform for Real-Time Coordination of Emergency Medical Service via 112 Integrations |
| **Authors** | Beatrix-May Balaban, Ioan Sacala, Alina-Claudia Petrescu-Nita |
| **Year** | 2025 (25 September 2025) |
| **Venue** | *Journal of Control Engineering and Applied Informatics* (SRAIT, Romania), vol. 27, no. 3 |
| **DOI** | [10.61416/ceai.v27i3.9635](https://doi.org/10.61416/ceai.v27i3.9635) |
| **Source read** | **Abstract only**, from OpenAlex and the journal page. A PDF is listed by the journal but was not read. |

- **Research problem (from abstract):** Real-time EMS coordination that integrates the 112 emergency infrastructure with wearable physiological data.
- **Methodology (from abstract):** Edge-based, privacy-preserving triage using federated learning across EMS units, ambulances and hospitals, combined with metadata from 112 calls (urgency, location, time).
- **Dataset/environment (from abstract):** A simulation with 10,000 **synthetic** patient records.
- **Main findings (from abstract):** 72% triage accuracy, 0.10 ms inference latency, 98.5% bandwidth saving, and a 27% reduction in average dispatch time compared with baseline workflows.
- **Limitations:** Synthetic data only. The full text was not read.
- **Relevance to ResponLink:** This is an example of multi-organisation (EMS, ambulance, hospital) coordination built around a 112 system. It is evaluated only on synthetic data, which supports gap 9 on purely simulated results. ResponLink's 112 fallback is a static safety message, not an integration.

### 2.8 Sabnis (2022) – Maharashtra Emergency Medical Services (108) as a public–private initiative

| Field | Detail |
|---|---|
| **Title** | Maharashtra Emergency Medical Services: an example of A Public-Private-Initiative |
| **Authors** | Sharad P. Sabnis (affiliation: BVG India Limited, Pune) |
| **Year** | 2022 (published 9 March 2022; the issue is dated October–December 2021) |
| **Venue** | *Bharati Vidyapeeth Medical Journal*, vol. 1, no. 4, pp. 14–20 |
| **DOI** | [10.56136/bvmj/2022_00026](https://doi.org/10.56136/bvmj/2022_00026) (open access) |
| **Source read** | Full text (PDF) |

- **Research problem:** A description of the MEMS "108" project as a public–private partnership model.
- **Methodology:** A descriptive study compiled from available records.
- **Algorithms:** Not applicable.
- **Dataset/environment:**
  - Maharashtra state, India. Services launched on 26 January 2014.
  - The Emergency Response Centre (ERC) is located at Aundh Chest Hospital, **Pune**.
  - BVG India Ltd. operates the service under the PPP.
- **Main findings:**
  - 937 ambulances: 233 Advanced Life Support (ALS) and 704 Basic Life Support (BLS).
  - Over 68 lakh (6.8 million) patients served by January 2022.
  - Target average response time of 20 minutes in urban areas and 30 minutes in rural areas, as stated in the PPP scope.
  - The ERC listed features include a "dynamic display on the map for incident location identification" and a "MEMS dashboard – real-time data access to government officers".
  - Patients are preferably handed over to the nearest government hospital.
- **Limitations:** A descriptive, non-comparative account. The author is affiliated with the operator; the article declares "Conflict of interest: Nil". It is not a peer-reviewed evaluation of response-time outcomes.
- **Relevance to ResponLink:** This provides real-world context for Pune, where ResponLink's demonstration area is located. A large, centrally dispatched, single-operator public ambulance system already exists there. ResponLink does **not** replace or compete with it. ResponLink explores how *multiple, independent* provider organisations (private ambulances, hospitals, blood banks, fire, police, roadside assistance) could share one registration and coordination workflow alongside it.

---

## 3. Foundational references

### 3.1 Dijkstra (1959)

- **Citation:** E. W. Dijkstra, "A note on two problems in connexion with graphs", *Numerische Mathematik*, vol. 1, no. 1, pp. 269–271, December 1959. DOI: [10.1007/BF01386390](https://doi.org/10.1007/BF01386390). Metadata verified via Crossref.
- **Relevance:** This is the shortest-path algorithm implemented in ResponLink's backend, with a binary min-heap priority queue over an adjacency-list graph. That gives O((V + E) log V) time, a standard result of the heap-based implementation rather than a claim made in the 1959 note. The algorithm is correct only for non-negative edge weights, which ResponLink's weights (distance / (speed × traffic factor), with all terms positive) satisfy.

### 3.2 OpenStreetMap and the Open Database License (ODbL)

- **Source:** OpenStreetMap Foundation, "Copyright and License", https://www.openstreetmap.org/copyright. ODbL 1.0 text: https://opendatacommons.org/licenses/odbl/1-0/.
- **Verified content:** OSM data is available under the Open Data Commons Open Database License (ODbL). Users must credit "OpenStreetMap" and its contributors and make clear that the data is available under the ODbL.
- **Relevance:** ResponLink's Pune road graph is extracted from OSM, so the application must display OSM attribution. Several reviewed studies (Alamri 2023; Almalki et al. 2025) also use OSM. Almalki et al. note that crowd-sourced OSM data can contain errors and missing roads, and this limitation applies to ResponLink as well.

---

## 4. Comparison table

Legend: ✓ = addressed in the work (as read); ~ = partially or only conceptually; ✗ = not addressed; n/r = not reported in the material read; — = not applicable.

| # | Study | Type | Region / data | Shortest-path or routing method | Traffic treatment | Two legs (unit→incident→hospital) | Hospital capability / availability | Multi-organisation coordination | Working software or live system | Evaluation basis | Source read |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Hao et al. 2024 | Review | — | Reviews Dijkstra, A\*, metaheuristics, RL | Reviews static vs dynamic | ✗ | ✗ | ✗ | — | Literature | Full text (partial) |
| 2 | Alamri 2023 | Method + prototype | Riyadh; OSM | Time-based Dijkstra + network Voronoi | Constant saturation factor (0.70) | ✗ (unit→incident) | ✗ | ✗ | ~ (Python/PostGIS analysis system) | One simulated scenario | Full text |
| 3 | Xu et al. 2024 | Forecasting + recommendation | Central Taiwan, 10 hospitals | Google Maps distance | Not modelled by the authors | ~ (destination leg) | ✓ forecast ED/ICU beds | ~ (open data from many hospitals) | ✓ prototype UI | Historical and simulated data; no real-time test | Full text |
| 4 | Tluli et al. 2024 | Survey + illustrative sim | Synthetic | Reviews; sim uses straight lines | Reviewed | ✗ | ✗ | ✗ | ✗ | Synthetic simulation | Full text (partial) |
| 5 | Almalki et al. 2025 | Method | Jeddah; OSM | Customised time-based Dijkstra | n/r (time-based weights) | ~ (centre selection) | ✓ "service availability" | ✗ | ~ (Python model) | Random accident nodes | Full text |
| 6 | Essus et al. 2024 | Optimisation | NYC (secondary) | n/r | n/r | n/r | n/r | ~ ride-hailing outsourcing (secondary) | n/r | Simulation (secondary) | **Secondary only** |
| 7 | Heidarieh Kohan et al. 2026 | Systematic review (78 studies) | — | Reviewed | Reviewed | Reviewed | Reviewed (7 studies) | Finds weak integration | Only 7.7% documented live use | Literature | Full text |
| 8 | Vijaya Lakshmi et al. 2023 | Survey | — | Dijkstra, A\*, GA, ACO reviewed | Reviewed | Reviewed: 35% address both legs | ~ few use diagnosis for hospital | ✗ | — | Literature | Full text |
| 9 | Luan & Jiang 2024 | Optimisation | China; 71-node network | MILP + modified cuckoo search | ✓ BPR/LSTM, queueing, detectors | ✓ base→incident→hospital | ✗ | ✗ | ✗ | Two real incidents, computational | Full text |
| 10 | Azarnoush & Nemati 2026 | ILP model | Amol, Iran; 25 nodes | ILP (CPLEX) | Google Maps times, one time slice | ✓ explicit two-phase | ✗ capacity neglected | ✗ | ✗ (explicitly not built) | Computational scenarios | Full text |
| 11 | Alruwaili et al. 2025 | Detection + signal control | Public datasets | Not evaluated | Signal priority | ✗ | ✗ | ✗ | ~ Raspberry Pi prototype | Classification accuracy | Full text (partial) |
| 12 | Rahmani et al. 2026 | MILP DSS | East Tehran | n/r | n/r | ~ (dispatch + allocation) | ✓ specialty factor | ✗ | n/r | Case study vs current situation | Abstract only |
| 13 | Sutherland & Chakrabortty 2023 | Simulation | Victoria, Australia | Simulation-based | n/r | ✓ (ambulances, hospitals) | ~ severity | ✗ | ✗ | Simulation with real admissions data | Abstract only |
| 14 | Huang et al. 2024 | Real-world experiment | Taichung hospital | — | — | ✗ (in-hospital) | — | ✗ | ✓ deployed beacons | **Real operational data, 2021** | Abstract only |
| 15 | Balaban et al. 2025 | Federated platform | Synthetic, 10k records | — | — | ✗ | ~ | ✓ EMS–ambulance–hospital via 112 | ~ | Synthetic simulation | Abstract only |
| 16 | Sabnis 2022 | Descriptive | Maharashtra (ERC Pune) | n/r | n/r | ~ (nearest government hospital) | ✗ | ✗ (single operator, PPP) | ✓ operational service | Operational records (descriptive) | Full text |
| — | **ResponLink (this project)** | Integrated workflow prototype | Bounded Pune area; OSM | Dijkstra (binary heap, adjacency list) | **Simulated** traffic factor (labelled); optional Mapbox driving-traffic ETA for comparison only | ✓ | ✓ declared specialty filter; declared resources shown (no invented beds) | ✓ multi-organisation registration, verification, request acceptance | ✓ local multi-device demonstration (Socket.IO) | Demonstration only; not validated against real EMS operations | — |

**Reading the table honestly:**
- ResponLink's row describes *intended scope*, not demonstrated superiority.
- No head-to-head performance comparison with these studies has been made or is claimed.
- On the evidence criteria of Heidarieh Kohan et al. (2026), ResponLink would rate at most "Partially" for data authenticity (real OSM roads but simulated traffic and demand) and "Partially" for practical applicability (prototype, not deployed).
