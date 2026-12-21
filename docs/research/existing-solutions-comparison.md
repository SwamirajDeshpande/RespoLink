# ResponLink – Comparison with Existing Solutions

## Purpose and ground rules

This document places ResponLink among existing tools and services that people in India, and in Pune specifically, might use in an emergency. The aim is **positioning, not criticism**. ResponLink is an academic **integrated workflow prototype**. It does not compete with, and is not a substitute for, any of the operational services listed. **In a real emergency in India, dial 112.**

Rules followed in this comparison:

1. A capability is marked **Yes** only when an official or credible source consulted for this review states it. The source is cited.
2. **Not verified** means the review could not confirm the capability from an accessible official or credible source. It does **not** mean the product lacks it. Many products have undocumented or non-public features.
3. **Not documented in sources reviewed** means the sources that *were* read describe the product but do not mention the capability. This is also not a claim that the capability is absent.
4. Marketing claims are labelled as such.
5. No deficiency has been inferred or invented.

Sources were consulted in December 2026. Product capabilities change, so they should be re-checked before the project is submitted.

---

## 1. Solutions examined

### 1.1 Google Maps (consumer navigation)

Verified from Google Maps Help:

- **Directions with estimated travel time and alternative routes.** The best route is shown in blue and alternatives in grey. Users can choose "Depart at" or "Arrive by" times to find the best route based on "estimated traffic and transit schedules". Source: https://support.google.com/maps/answer/144339
- **Traffic layer.** Colours show "the speed of traffic on the road". Incidents such as crashes, construction and closures are shown. Source: https://support.google.com/maps/answer/3092439
- **Real-time location sharing.** Google Location Sharing lists Maps as an app where users can share their real-time location; recipients can see the location and battery status. Source: https://support.google.com/maps/answer/7326816

Not verified in this review: emergency-provider registration, provider availability management, and request acceptance. Google Maps is a general navigation and places product; these are not features it is documented as offering for emergency providers in the pages read.

### 1.2 Waze (consumer navigation, crowd-sourced)

Verified from Waze Help ("About Waze", https://support.google.com/waze/answer/6078702):

- Waze collects information from roads travelled while the app is open and uses it to work out typical speeds and suggest "the most optimal route".
- An active data connection "enriches Waze with real-time traffic-related information".
- Drivers can report traffic, accidents, police presence and other conditions.

### 1.3 India Emergency Response Support System (ERSS) – Dial 112

Verified from Press Information Bureau (PIB) releases:

- **Launch and scope.** The Women Safety initiative of ERSS was launched in 16 States/UTs and Mumbai city on 19 February 2019. Citizens can dial 112, use the panic button on their phones, or use the **112 India mobile app**. The single number "will combine Police, Fire, Health and other helplines through an Emergency Response Centre in the State". Source: PIB, PRID 1565197, https://pib.gov.in/PressReleasePage.aspx?PRID=1565197
- **Dispatch.** "ERSS provides a single emergency number (112), computer aided dispatch of field resources to the location of distress. Citizens can send their emergency information through call, sms, email and through the 112 India mobile app." Source: PIB, 20 September 2019 (Chandigarh launch), PRID 1585706, https://pib.gov.in/PressReleasePage.aspx?PRID=1585706
- **Later guidelines.** The Ministry of Home Affairs has published ERSS 2.0 guidelines (https://www.mha.gov.in/files/inline-documents/GuidelinesERSS20_03112026.pdf). That document was located in search results but **not read** for this review, and the MHA ERSS web pages could not be retrieved (HTTP 403 or redirect).

Not verified: live tracking of responder vehicles visible to callers; hospital resource information; registration by private providers.

### 1.4 108 emergency ambulance services

**(a) EMRI Green Health Services (formerly GVK EMRI).** Verified from https://www.emri.in/:

- A not-for-profit organisation operating in public–private partnership (PPP) mode.
- The 108 service "coordinates every emergency through a toll free number 108/112". The response includes "dispatch of the ambulances" with an Emergency Medical Technician.
- Other helplines listed on the page include 104 (health advice), 181 (women's helpline) and 1962 (animal ambulance).
- The page lists projects in several states. It does not describe the dispatch or GPS technology; that content was not available in the page read.

**(b) Maharashtra Emergency Medical Services (MEMS, 108).** Verified from Sabnis (2022), *Bharati Vidyapeeth Medical Journal*, doi:10.56136/bvmj/2022_00026. The author is affiliated with the operator, BVG India.

- Launched on 26 January 2014 under the National Rural Health Mission and run as a PPP by BVG India Ltd.
- The Emergency Response Centre (ERC) is at Aundh Chest Hospital, **Pune**.
- 937 ambulances: 233 Advanced Life Support (ALS) and 704 Basic Life Support (BLS).
- The ERC features listed include a "dynamic display on the map for incident location identification" and a "MEMS dashboard – real-time data access to government officers".
- Patients are preferably handed over to the nearest government hospital.

More recent news reports, from 2025–2026, mention fleet expansion and planned GPS and mobile data terminals for MEMS. These were seen only in search-result summaries from news sites, **not verified** against official sources, and are not relied on here.

### 1.5 Private ambulance aggregator (example: RED.Health)

From the company website (https://www.red.health/). These are **company marketing claims and have not been independently verified**:

- "book an ambulance instantly across multiple cities", including on-demand booking;
- "Live ambulance tracking that keeps everyone in the loop";
- "250+ Partnered Hospitals" and "550+ Operational Cities";
- "AI-based command systems" and SaaS tools offered to hospitals and enterprises.

The page does not state whether the ambulances are owned or partner-operated. Other Indian aggregators exist but were not examined, so this one example should not be taken as representative of the whole category.

### 1.6 Hospital information and availability systems

**(a) ABDM Health Facility Registry (HFR), Government of India.** Verified from PIB:

- The HFR "includes verified healthcare facilities such hospitals, clinics, pharmacies, blood banks etc." As of 20 July 2026, 5.36 lakh facilities were registered. Source: PIB, 24 July 2026, PRID 2288848, https://pib.gov.in/PressReleasePage.aspx?PRID=2288848
- It is a "repository of public and private health facilities connected to ABDM", and once a facility enrols, "patients can find it on the ABHA app". Access to certain ABDM tools is granted "only after verification of healthcare professionals and facilities through the HPR and the HFR". Source: PIB Backgrounder, 6 July 2026, PRID 2281466, https://www.pib.gov.in/PressReleasePage.aspx?PRID=2281466
- The registration portal is at https://facility.abdm.gov.in.

Not verified: real-time bed or resource availability in the HFR; any integration with emergency dispatch.

**(b) Research prototype: Taiwan ED bed forecasting (Xu et al., 2024).** This is included as a research reference point, not a product. It crawls hospitals' open emergency-information data, forecasts ED and ICU bed availability 20–60 minutes ahead for 10 hospitals, and recommends a destination using Google Maps distance. The authors state that it was not tested in real time. See `literature-review.md` §1.3.

### 1.7 Routing API used by ResponLink for comparison (Mapbox Directions)

Verified from https://docs.mapbox.com/api/navigation/directions/:

- The `driving-traffic` profile "factors in current and historic traffic conditions to avoid slowdowns". Traffic coverage applies only to supported geographies.
- Responses include route and leg `duration` ("estimated travel time ... in seconds") and `duration_typical` (the duration "under typical conditions", without live traffic).
- The profile accepts up to 25 coordinates.

In ResponLink, Mapbox is used **only to display a comparison ETA**. It is never an input to Dijkstra. Whether Mapbox has live traffic coverage for Pune was **not verified**.

---

## 2. Capability matrix

Key:

- **Yes [n]**: documented in the source cited in §1.
- **Partial [n]**: documented in a limited form.
- **ND**: not documented in the sources reviewed; this does not mean the capability is absent.
- **NV**: not verified, because no accessible credible source was found.
- **MC**: marketing claim, not independently verified.

| Capability | Google Maps | Waze | ERSS-112 (India) | 108 services (EMRI GHS; MEMS) | Private aggregator (RED.Health) | Hospital registry (ABDM HFR) | **ResponLink (prototype)** |
|---|---|---|---|---|---|---|---|
| Navigation / directions | Yes (§1.1) | Yes (§1.2) | NV | NV | NV | ND | Yes: route polyline on the map for each leg |
| Traffic-aware routing | Yes: estimated traffic (§1.1) | Yes: real-time traffic (§1.2) | NV | NV | NV | ND | **Partial:** Dijkstra with a *simulated* traffic factor; optional Mapbox traffic ETA for comparison only |
| Emergency-provider discovery | NV | ND | Partial: the caller reaches an ERC, which dispatches field resources; the citizen does not choose a provider (§1.3) | Partial: the caller reaches 108, which dispatches an ambulance (§1.4) | MC: booking across cities (§1.5) | Partial: facilities findable in the ABHA app (§1.6) | Yes: verified providers ranked by computed travel time |
| Provider registration / onboarding | NV | ND | ND | ND | NV | Yes: facility registration with verification (§1.6) | Yes: organisation registration followed by admin verification |
| Availability management (status) | ND | ND | NV | NV | NV | NV | Yes: providers set available, busy or offline |
| Capability matching (specialty / resource) | ND | ND | NV | Partial: ALS vs BLS fleet types exist (§1.4b); matching logic not documented | NV | NV (registry records facility type; resource fields not verified) | Yes: filtering on declared specialties and resources (no invented bed data) |
| Request acceptance by provider | ND | ND | NV | NV | NV | ND | Yes: real-time accept or decline over Socket.IO |
| Hospital resource information | ND | ND | NV | NV | MC: partner hospitals (§1.5) | NV (real-time availability not verified) | Partial: declared specialties and resources only; no live bed counts |
| Live tracking | Yes: user location sharing (§1.1) | NV | NV | Partial: ERC map display of incident location (§1.4b); vehicle tracking NV | MC: "live ambulance tracking" (§1.5) | ND | Yes: browser GPS or simulated movement, with live ETA re-computation |
| Cross-provider coordination | ND | ND | Yes at the call-centre level: police, fire and health combined through the State ERC (§1.3) | Partial: 108 coordinated via 108/112 (§1.4a) | NV | ND | Yes at prototype scale: six provider types share one workflow; the ambulance flow links unit and hospital |
| Operational scale / real-world use | Yes (global product) | Yes (global product) | Yes: launched in States/UTs since 2019 (§1.3) | Yes: e.g. 937 MEMS ambulances (§1.4b) | MC: 550+ cities (§1.5) | Yes: 5.36 lakh facilities (§1.6) | **No:** local academic demonstration only |

---

## 3. Positioning ResponLink

1. **What existing solutions clearly do well, per their own sources:**
   - Consumer navigation apps provide mature traffic-aware routing and location sharing at global scale.
   - ERSS-112 provides a single national emergency number with computer-aided dispatch across police, fire and health.
   - The 108 services operate large ambulance fleets through state PPPs.
   - The ABDM HFR maintains a verified national facility registry.

   ResponLink does none of these things at comparable scale or reliability.

2. **Where ResponLink sits.** ResponLink is a **workflow-integration prototype**. It shows that, within one small system, the following steps can be connected:

   (a) registration and admin verification of heterogeneous provider organisations;
   (b) separate declaration of availability and of capability;
   (c) ranking with a transparent, self-implemented Dijkstra algorithm on an OSM road graph;
   (d) two-leg ambulance routing with capability-filtered hospital selection;
   (e) real-time request acceptance by providers;
   (f) live tracking with ETA updates.

   The sources reviewed for the products above do not document all of these steps together in a single *publicly described* workflow. Given rules 2 and 3, that is a statement about documentation, not a claim that such integration exists nowhere.

3. **What ResponLink deliberately does *not* claim:**
   - It does not claim better ETAs than Google Maps, Waze or Mapbox; its traffic is simulated.
   - It does not claim faster response than 108 or 112.
   - It does not claim real hospital bed availability.
   - It does not claim suitability for live dispatch.

4. **Complementarity.** A real-world system of this kind would need to interoperate with ERSS-112, the 108 services and registries such as the HFR. Designing that interoperability is future work and outside the prototype.

---

## 4. Sources

- Google Maps Help, "Get directions & show routes": https://support.google.com/maps/answer/144339
- Google Maps Help, traffic and map layers: https://support.google.com/maps/answer/3092439
- Google Account Help, "Share your real-time location with others": https://support.google.com/maps/answer/7326816
- Waze Help, "About Waze": https://support.google.com/waze/answer/6078702
- PIB (MHA / MWCD), 19 February 2019, ERSS launch in 16 States/UTs: https://pib.gov.in/PressReleasePage.aspx?PRID=1565197
- PIB (MHA), 20 September 2019, ERSS Dial 112 Chandigarh: https://pib.gov.in/PressReleasePage.aspx?PRID=1585706
- MHA, ERSS 2.0 Guidelines (located, not read): https://www.mha.gov.in/files/inline-documents/GuidelinesERSS20_03112026.pdf
- EMRI Green Health Services: https://www.emri.in/
- Sabnis, S. P. (2022). Maharashtra Emergency Medical Services: an example of A Public-Private-Initiative. *Bharati Vidyapeeth Medical Journal*, 1(4), 14–20. https://doi.org/10.56136/bvmj/2022_00026
- RED.Health: https://www.red.health/
- PIB (MoHFW), 24 July 2026, ABDM update: https://pib.gov.in/PressReleasePage.aspx?PRID=2288848
- PIB Backgrounder, 6 July 2026, ABDM: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2281466
- ABDM facility portal: https://facility.abdm.gov.in
- Mapbox Directions API documentation: https://docs.mapbox.com/api/navigation/directions/
- Xu, Y.-Y. et al. (2024). *BMC Health Services Research*, 24, 1513. https://doi.org/10.1186/s12913-024-12006-8
