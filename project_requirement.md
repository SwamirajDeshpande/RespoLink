# MASTER PROMPT FOR CLAUDE CODE
## Project: ResponLink – Unified Emergency Service Coordination & Smart Routing Platform

Act as a senior full-stack software architect, backend engineer, frontend engineer, GIS/routing engineer, database designer and technical researcher.

I want you to design and build a complete, polished, real-world-use-case-based web application called **ResponLink**.

This is a college mini project, but I do NOT want it to look or function like a basic college project. I want a practical, scalable prototype that demonstrates how multiple emergency-service organizations can register on one platform, connect with users, manage availability, receive emergency requests and provide the fastest suitable response through optimized routing.

The project must work as a complete full-stack application and must be demonstrable simultaneously on a laptop and a mobile phone using the same local network.

Do not just give me an implementation plan or sample code. Inspect the repository, understand its existing implementation, and build the application incrementally.

---

# 1. PROJECT VISION

Build a unified emergency-service discovery, coordination and intelligent route optimization platform.

Currently, a person needing emergency assistance may have difficulty finding the closest suitable service, determining whether that service is available, contacting the correct organization and identifying the fastest route.

Our platform should bring these processes into one application.

A user should be able to:

1. Open the website from a mobile phone or laptop.
2. Register or log in.
3. Allow the application to access their current location or manually select a location on the map.
4. Select the emergency service they require.
5. View registered and verified providers that can handle their request.
6. See their availability, distance, predicted arrival time and contact details.
7. Receive a recommendation for the most suitable available provider.
8. Directly contact the provider or submit an emergency service request.
9. Receive confirmation when the provider accepts the request.
10. Track the responding service on a live map.
11. View its updated ETA and optimized route.
12. Receive notifications when its status changes.

The application should support multiple types of emergency and essential services.

### Initial service categories

Implement a common service-provider architecture that supports:

- Ambulance and emergency medical transportation.
- Hospitals and emergency medical facilities.
- Fire and rescue services.
- Police and public safety services.
- Roadside assistance.
- Blood banks and other emergency medical support facilities.

The service catalogue must be configurable so that additional categories can be introduced without rewriting the entire application.

Prioritize a complete ambulance-to-hospital demonstration, but do not make the entire product dependent on healthcare alone.

The core platform should be reusable across all service categories.

# 2. CORE PROBLEM WE ARE SOLVING

The platform should solve the following practical problems:

- Difficulty finding the closest suitable emergency service.
- Lack of centralized discovery of multiple independent service providers.
- Inability to know whether a particular service is actually available.
- Finding a nearby provider that does not have the necessary facilities or resources.
- Choosing a route based only on geographical distance rather than estimated travel time.
- Traffic congestion increasing emergency response times.
- Lack of direct communication between users and registered providers.
- Fragmented information across different service organizations.
- Lack of centralized visibility into emergency request status.
- Difficulty coordinating multiple providers and facilities.

Do not claim that existing applications cannot solve these problems without researching and verifying those claims.

Our proposed contribution should focus on integrating provider onboarding, verification, service availability, intelligent matching, route optimization, direct communication and real-time coordination in one platform.

# 3. USER ROLES AND AUTHENTICATION

Implement proper role-based authentication.

There must be four principal roles.

### A. Normal user

A normal user can:

- Register and log in.
- Manage their profile.
- Share their current location.
- Select emergency service categories.
- View nearby service providers.
- View provider profiles and availability.
- Contact providers directly.
- Send emergency service requests.
- Track accepted requests.
- View previous requests.
- Cancel a request where appropriate.

For emergency usability, consider an emergency guest-request option so that account registration does not unnecessarily delay access to emergency contact information.

### B. Service provider organization

Organizations must be able to register independently.

Examples:

- Hospitals.
- Ambulance operators.
- Fire and rescue organizations.
- Roadside assistance companies.
- Other eligible emergency-service organizations.

The organization registration form should collect:

- Organization name.
- Organization type.
- Registration/license identification, where applicable.
- Description.
- Address.
- Geographic coordinates.
- Contact number.
- Email.
- Available services.
- Operating hours.
- Service coverage area.
- Supporting verification documents.
- Authorized account-owner details.

After registration, the organization must initially have a PENDING_VERIFICATION status.

Only admin-approved providers should appear as verified providers to normal users.

### C. Provider staff and dispatcher

The organization should be able to create staff accounts.

Staff members should have appropriate permissions.

For example:

- Organization owner manages the organization.
- Dispatcher receives and manages requests.
- Driver or responding unit updates its location and response status.
- Hospital staff update facility-specific availability.

Providers should be able to update their status:

- Available.
- Busy.
- Unavailable.
- Offline.

Ambulance organizations should be able to register multiple ambulances, their coordinates, current status and supported capabilities.

Hospitals should be able to maintain facility information, emergency departments, specialties and available resources.

Do not treat hospital bed availability or medical resource availability as live data unless there is an actual verified integration or an explicitly identified provider update.

Always display when availability information was last updated.

### D. Platform administrator

Create a dedicated administrator dashboard.

The administrator should be able to:

- Review provider registrations.
- Approve or reject providers.
- Suspend organizations.
- Manage users.
- Manage service categories.
- View registered facilities.
- Monitor emergency requests.
- View service availability.
- Monitor platform activity.
- View basic analytics and request history.

Provider verification must be enforced by the backend, not merely hidden through frontend logic.

# 4. MAIN USER EXPERIENCE AND WORKFLOW

This is the most important part of the application.

Implement the following end-to-end workflow.

### Step 1: User opens emergency services

Display a professional landing page with:

- Emergency service categories.
- Search by service.
- Current-location action.
- Nearby available providers.
- Emergency contact information.
- Login and registration.

### Step 2: User selects an emergency category

For demonstration, support:

- Medical emergency.
- Ambulance.
- Fire and rescue.
- Police and public safety.
- Roadside emergency.
- Hospital or emergency facility.

The user should be able to provide a basic description of the requirement and the capabilities needed.

Do not build a medical diagnosis system.

### Step 3: Obtain user location

Use the browser Geolocation API with explicit permission.

Provide alternatives:

- Select location manually on the map.
- Enter an address.
- Use a draggable map marker.

The location should be represented using latitude and longitude.

### Step 4: Find suitable service providers

The backend should retrieve eligible providers based on:

- Selected service category.
- Administrative verification status.
- Provider operational status.
- Availability.
- Service capabilities.
- Geographic coverage.
- Distance and estimated travel time.
- Relevant facility resources.

Do not simply select the provider with the smallest straight-line distance.

Calculate the actual routable path.

### Step 5: Display recommended providers

Show a ranked list of suitable providers.

Each provider card should contain:

- Organization name.
- Service type.
- Verified status.
- Distance.
- Estimated arrival time.
- Current availability.
- Contact number.
- Address.
- Relevant capabilities.
- Updated-at timestamp.

Clearly identify the recommended provider and explain why it has been recommended.

For example:

"Recommended because this provider is available, supports your requested service and has the lowest estimated road travel time."

### Step 6: Contact or request a provider

Implement:

- Direct telephone contact through a proper telephone link.
- Submit service request.
- Provider acceptance/rejection.
- Request status tracking.

A real telephone call should use the user's device calling capability. Do not pretend an actual call has occurred when only a request has been created.

### Step 7: Provider receives the request

The provider dashboard should receive new incoming requests in real time.

The provider can:

- Accept.
- Reject.
- View the incident location.
- View the estimated route.
- Update its response status.
- Share its current location.

If a provider rejects or fails to respond within a configurable offer period, offer the next eligible provider according to the matching policy.

Ensure that two providers cannot accidentally accept the same assignment.

### Step 8: Live tracking

After a provider accepts:

- Show the responding vehicle/service on the user's map.
- Show the incident location.
- Show the recommended route.
- Show estimated arrival time.
- Show remaining distance.
- Display current request status.
- Refresh location and route information as new updates arrive.

Use real GPS updates when available and explicitly enabled.

For the localhost demonstration, also provide simulated GPS movement.

# 5. DIJKSTRA ALGORITHM – THE CENTRAL ROUTING ENGINE

IMPORTANT: Dijkstra's algorithm must be implemented independently in our backend.

It must not be replaced by a frontend calculation or silently delegated to a third-party routing API.

The project is also a Discrete Mathematics project, so the actual algorithm must remain an important and testable part of the solution.

However, the user-facing application must look like a practical emergency coordination platform, not an academic Dijkstra demonstration.

### A. Represent the road network as a weighted graph

Define:

G = (V, E)

Where:

- V represents road intersections, junctions and locations.
- E represents roads connecting those locations.
- Each edge contains road information and a non-negative travel cost.

Use an adjacency-list representation.

Support directed and bidirectional roads.

### B. Use travel time as the primary weight

For emergency scenarios, minimum travel time is more useful than simply minimizing distance.

Each road edge should have:

- Starting node.
- Ending node.
- Distance in metres.
- Estimated speed.
- Traffic multiplier or traffic-derived speed.
- Estimated traversal time in seconds.
- Road direction.
- Optional road metadata.

Calculate edge travel time as:

Travel Time = Distance / Estimated Speed

Use consistent units and validate all values.

The edge cost used by Dijkstra must always be finite and non-negative.

Display both:

- Total route distance.
- Estimated total travel time.

Allow distance-based routing as a comparison or optional alternative.

### C. Implement a proper Dijkstra module

Suggested location:

backend/src/algorithms/dijkstra.ts

The algorithm should:

1. Initialize source distance to zero.
2. Initialize other distances to infinity.
3. Use a min-priority queue.
4. Select the unprocessed node with the smallest known distance.
5. Relax all adjacent edges.
6. Update predecessor information.
7. Stop when the destination is finalized or no reachable nodes remain.
8. Reconstruct the shortest path.
9. Return the ordered nodes, route distance and total estimated travel time.

Prefer a binary min-heap implementation.

Expected complexity:

O((V + E) log V)

Keep the algorithm independent of Express, database operations and frontend components.

### D. Real-time traffic considerations

Implement traffic-aware routing using a proper traffic integration layer.

Investigate the following providers:

- Google Maps Routes API.
- Mapbox Directions API with the driving-traffic profile.
- OpenStreetMap for road-network data.

Do not assume all these providers offer the same functionality.

Research their:

- Regional coverage.
- API capabilities.
- Pricing.
- Request limits.
- Traffic data availability.
- Terms and licensing.
- Integration requirements.

Build a routing/traffic provider abstraction.

The core Dijkstra module must calculate the actual route using the weighted graph.

Traffic information should be converted into updated, non-negative edge costs before the algorithm executes.

For consistency, each calculation should use a defined traffic-weight snapshot. Recalculate routes when a new traffic snapshot arrives or when the responding vehicle significantly deviates from its route.

If a traffic provider does not expose suitable road-segment data for our graph, do not falsely claim that its traffic data is being used directly by our Dijkstra implementation.

Instead:

- Use the supported external service for traffic-aware route estimates or comparison.
- Keep Dijkstra operating on its own documented edge-weight model.
- Clearly distinguish actual traffic data from simulated traffic.
- Provide a simulation mode that adjusts road speeds and congestion.

Avoid calling a static route a live-traffic route.

### E. Multiple provider selection

For every eligible provider:

1. Get its current location.
2. Identify the nearest node on the road graph.
3. Calculate the path to the emergency location.
4. Calculate estimated travel time.
5. Calculate total route distance.
6. Consider provider availability and required capabilities.

Filter unsuitable providers before ranking them.

Prioritize the lowest estimated response time among providers that satisfy the required service criteria.

Use transparent tie-breaking rules.

Do not simply choose the geographically closest provider.

### F. Hospital selection is a separate decision

When an ambulance responds, the routing process may involve two separate legs:

1. Ambulance base/current location to the emergency incident.
2. Incident location to the most appropriate hospital.

The second stage should consider:

- Hospital location.
- Required department or specialty.
- Available services.
- Confirmed capacity information, when available.
- Estimated travel time.
- Provider-updated availability.

A hospital should not be recommended solely because it is geographically closest.

Do not invent hospital bed availability.

# 6. ROAD NETWORK AND MAP INTEGRATION

Use a real map interface.

Preferred options:

- Leaflet or MapLibre for rendering.
- OpenStreetMap road data.
- An appropriate routing-data extraction process.

Create a road graph from an actual bounded geographic area where feasible.

Use real road geometry and nodes from OpenStreetMap for the demonstration network.

Keep the system capable of importing a different city's road graph later.

The following map objects should be visible:

- User's location.
- Registered hospitals.
- Ambulance bases.
- Fire and rescue facilities.
- Police service facilities.
- Other registered providers.
- Active responding vehicles.
- Emergency incident location.
- Optimized path.

Use different markers and visual styles for different service categories.

The selected route must be visibly highlighted.

Include OpenStreetMap attribution and respect its Open Database License requirements.

Do not create a geographically inaccurate schematic while presenting it as a real navigation map.

# 7. REAL-TIME COMMUNICATION

Use Socket.IO or an appropriate real-time communication solution.

Implement real-time events for:

- New emergency requests.
- Provider request notifications.
- Request acceptance and rejection.
- Assignment updates.
- Vehicle location updates.
- Arrival status.
- Completion and cancellation.
- Route/ETA changes.

Use authenticated, authorization-checked rooms.

Only users associated with a request should receive its private updates.

Persist important status changes in the database so that disconnected users can recover the latest status after reconnecting.

Do not rely entirely on frontend timers or mock events for functionality that should be handled by the server.

# 8. RECOMMENDED TECHNOLOGY STACK

Keep the implementation practical and maintainable.

### Frontend

- React.
- TypeScript.
- Vite.
- Tailwind CSS.
- React Router.
- Leaflet or MapLibre.
- Socket.IO client.
- Fetch API or Axios.

### Backend

- Node.js.
- Express.js.
- TypeScript.
- REST APIs.
- Socket.IO.
- Standalone Dijkstra algorithm module.
- Validation middleware.
- Centralized error handling.

### Database

Prefer SQLite for the college demonstration.

Use a structured and maintainable data-access layer.

PostgreSQL may be used if there is already an existing project implementation that benefits from it, but do not unnecessarily introduce database infrastructure.

### Testing

- Vitest or Jest.
- Supertest.
- React Testing Library.
- Playwright, where appropriate.

Keep the original React/TypeScript and Express/TypeScript foundation unless repository inspection provides a good reason to modify it.

# 9. DATABASE DESIGN

Design a normalized relational schema.

At minimum, consider:

1. Users
2. ProviderOrganizations
3. ProviderStaff
4. ServiceCategories
5. ProviderServices
6. Facilities
7. EmergencyUnits
8. ServiceAreas
9. AvailabilityRecords
10. EmergencyRequests
11. RequestOffers
12. ServiceAssignments
13. VehicleLocations
14. RoadNodes
15. RoadEdges
16. TrafficSnapshots
17. RouteCalculations
18. Notifications
19. AuditLogs

Implement suitable relationships, foreign keys, constraints and indexes.

Important considerations:

- One organization can have multiple facilities.
- One organization can have multiple services.
- One ambulance organization can have multiple vehicles.
- Different staff members can have different roles.
- A provider may be unavailable while the organization remains registered.
- Multiple emergency requests must be handled independently.
- A completed assignment must retain its historical information.
- The system must prevent duplicate active assignments of the same unit.

Create database migrations and seed scripts.

Use fictional demo provider records and explicitly mark them as demonstration data.

Do not represent a fictional provider as a real hospital or verified organization.

# 10. API ARCHITECTURE

Create documented REST APIs.

Suggested endpoints:

### Authentication

POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/refresh
GET /api/auth/me

### User

GET /api/users/profile
PUT /api/users/profile

### Service catalogue

GET /api/services/categories
GET /api/services/providers
GET /api/services/providers/:id
GET /api/services/nearby

### Provider registration and management

POST /api/providers/register
GET /api/providers/dashboard
PUT /api/providers/profile
GET /api/providers/requests
PUT /api/providers/availability

### Facilities and units

POST /api/facilities
GET /api/facilities
PUT /api/facilities/:id

POST /api/units
PUT /api/units/:id/location
PUT /api/units/:id/status

### Emergency request management

POST /api/requests
GET /api/requests/:id
POST /api/requests/:id/cancel
POST /api/requests/:id/accept
POST /api/requests/:id/reject
PUT /api/requests/:id/status

### Route optimization

POST /api/routes/shortest
POST /api/routes/optimize-providers
GET /api/routes/:id

### Administrator

GET /api/admin/providers/pending
PUT /api/admin/providers/:id/verify
PUT /api/admin/providers/:id/reject
GET /api/admin/users
GET /api/admin/requests
GET /api/admin/analytics

Adapt the actual endpoints based on the final architecture.

Every endpoint must have:

- Request validation.
- Proper authentication and authorization.
- Consistent JSON responses.
- Correct HTTP status codes.
- Centralized error handling.

Create API documentation with realistic request and response examples.

# 11. UI/UX DESIGN REQUIREMENTS

The application should look like a professional SaaS product, not a generic student dashboard.

Use a modern, clean, responsive interface.

Think about the usability of emergency situations.

### A. Public landing page

Include:

- Modern branding.
- Clear value proposition.
- Emergency service categories.
- How it works.
- Service provider registration.
- Login and registration.
- Emergency contact fallback.

### B. Emergency user dashboard

A map-centered interface with:

- Current location.
- Service selection.
- Nearby available providers.
- Provider cards.
- ETA and distance.
- Contact actions.
- Request status.
- Live tracking.

### C. Provider dashboard

Include:

- Organization information.
- Availability controls.
- Facility management.
- Staff/vehicle management.
- Incoming request notifications.
- Accept/reject actions.
- Live location sharing.
- Request history.

### D. Administrator dashboard

Include:

- Total users.
- Registered organizations.
- Verified providers.
- Pending registrations.
- Active requests.
- Request history.
- Availability overview.
- Basic analytics.

### E. Map interface

The map is a key component.

Display:

- User marker.
- Provider markers.
- Vehicle marker.
- Facility markers.
- Incident marker.
- Highlighted route.
- Distance.
- ETA.
- Traffic information when genuinely available.

### Design direction

Use:

- Professional typography.
- Consistent color system.
- Appropriate emergency-oriented accent colors.
- Well-designed cards.
- Responsive navigation.
- Good spacing.
- Loading skeletons.
- Toast notifications.
- Empty states.
- Error states.
- Confirmation dialogs.
- Mobile-friendly controls.

Avoid excessive animations and unnecessary dashboard components.

Make the most important emergency actions immediately accessible.

# 12. LOCALHOST DEMONSTRATION ON MOBILE AND LAPTOP

This is a mandatory requirement.

I want to demonstrate two different roles interacting with the same backend simultaneously.

Example:

Laptop:
- Log in as a registered ambulance organization.
- Keep the provider dashboard open.
- View incoming emergency requests.

Mobile phone:
- Open the same application using the laptop's local network IP.
- Log in as a normal user.
- Select an emergency service.
- Submit an emergency request.
- See the request appear immediately on the laptop.

Then:

- Accept the request on the laptop.
- Display the updated status on the phone.
- Start location sharing from the provider device.
- Show the provider moving on the mobile user's map.
- Update the ETA and route.

Provide an additional option to simulate vehicle movement for repeatable demonstrations.

### Networking requirements

Configure:

- Vite to bind to 0.0.0.0.
- Express backend to bind to 0.0.0.0.
- Proper LAN-accessible API base URL.
- CORS for the configured development origins.
- Socket.IO connectivity across devices.
- Environment variables for the local network IP.
- Instructions to find the laptop's LAN IP.
- Instructions to run both frontend and backend.

For example, the frontend development server may run using:

npm run dev -- --host 0.0.0.0

The backend must also listen on the appropriate network interface.

Document the exact commands based on the project's scripts and ports.

Both devices should be connected to the same Wi-Fi network.

IMPORTANT: Browser geolocation requires a secure context in supported browsers. Accessing the application through an ordinary LAN HTTP address may not provide mobile GPS permission. Provide instructions for a local HTTPS setup using an appropriate development certificate or a secure development tunnel. Also support manual location selection as a fallback.

Do not make localhost the only working environment.

# 13. REAL-TIME TRAFFIC AND GPS SIMULATION

We need two modes.

### Mode A: Real integration

Where API access and geographic coverage are available:

- Integrate an appropriate traffic-aware routing provider.
- Receive legitimate GPS coordinates.
- Update vehicle locations.
- Recalculate routing where appropriate.
- Display real route and traffic information.
- Show data timestamps.

### Mode B: Demonstration mode

Without external paid APIs or real service-provider integrations:

- Use an actual road-network extract where possible.
- Use fictional service providers.
- Simulate provider availability.
- Simulate traffic congestion.
- Simulate vehicle movement.
- Update ETA and route calculations.
- Allow a user and provider to interact through separate browser sessions.

Clearly label every simulated component.

I want the project to remain demonstrable without having to purchase a premium API subscription.

Create a centralized configuration for the mode rather than scattering simulation conditions throughout the code.

# 14. SECURITY AND RELIABILITY

Implement suitable security for a realistic prototype.

Include:

- Password hashing using Argon2 or bcrypt.
- Secure authentication tokens or session management.
- Role-based access controls.
- Provider verification controls.
- Request ownership checks.
- Input sanitization and validation.
- Rate limiting.
- Secure environment variables.
- No exposed secret API keys.
- Protected administrative APIs.
- Location-sharing consent.
- Minimal collection of personal information.
- Appropriate handling of sensitive emergency-request details.
- Audit logs for important administrative and assignment actions.

Provide `.env.example`.

Never put real API secrets into frontend code or GitHub.

Do not expose a user's precise location to unrelated providers.

Do not make medical diagnosis or clinical treatment recommendations.

The platform must clearly state that this is an academic prototype, not an officially integrated emergency dispatch system or a replacement for government emergency services.

For an India-based demonstration, display the official 112 emergency contact fallback. Keep emergency numbers configurable by country.

# 15. RESEARCH AND LITERATURE REVIEW

This is extremely important for our academic submission.

I want a proper research-backed documentation section.

Research peer-reviewed publications from approximately 2022–2026.

Prioritize:

- IEEE.
- Springer.
- Elsevier.
- ScienceDirect.
- MDPI.
- PubMed-indexed studies.
- Other credible journals and conference proceedings.

Use Google Scholar, Crossref, publisher websites and academic databases to identify and verify publications.

Do not fabricate paper titles, authors, journals, publication years, DOIs, results or references.

### Initial research papers to investigate

Use the following as starting references and independently verify their bibliographic information and relevance:

1. **Every Second Counts: A Comprehensive Review of Route Optimization and Priority Control for Urban Emergency Vehicles (2024).**

   DOI: https://doi.org/10.3390/su16072917

2. **A Smart Spatial Routing and Accessibility Analysis System for EMS Using Catchment Areas of Voronoi Spatial Model and Time-Based Dijkstra's Routing Algorithm (2023).**

   DOI: https://doi.org/10.3390/ijerph20031808

3. **The Emergency Medical Service Dispatch Recommendation System Using Simulation Based on Bed Availability (2024).**

   DOI: https://doi.org/10.1186/s12913-024-12006-8

4. **A Survey of Machine Learning Innovations in Ambulance Services: Allocation, Routing, and Demand Estimation (2024).**

   DOI: https://doi.org/10.1109/OJITS.2024.3514871

5. **Ambulance Routing Optimization Based on Emergency Medical Service Availability (2025).**

   DOI: https://doi.org/10.1007/s44163-025-00352-3

6. **Real-Time Optimization for Relocation and Dispatching of Emergency Medical Services with Balanced Workload and Outsourced Ride-Hailing Services (2024).**

   DOI: https://doi.org/10.1016/j.cie.2023.109823

7. **Operational Decision-Making in Emergency Medical Services: A Systematic Review of Dispatch, Redeployment, Routing, and Hospital Destination Selection (2026).**

   DOI: https://doi.org/10.1186/s12873-026-01898-w

8. **A Systematic Review of Route Optimization for Ambulance Routing Problem (2023).**

   DOI: https://doi.org/10.2991/978-94-6463-164-7_20

These are starter references, not the complete literature review. Search for additional relevant publications and verify the information from their actual source pages or full text where accessible.

### A. Literature review

Create:

docs/research/literature-review.md

For every paper, explain:

- Title.
- Authors.
- Publication year.
- Journal or conference.
- DOI.
- Research problem.
- Methodology.
- Algorithms used.
- Dataset or experimental environment.
- Main findings.
- Limitations.
- Relevance to our project.

Include a comparison table.

### B. Research gap analysis

Create:

docs/research/research-gap.md

Identify what is already addressed by previous studies and what remains insufficiently integrated or validated.

Investigate these dimensions:

1. Individual service discovery versus multi-organization coordination.
2. Geographic proximity versus actual traffic-aware travel time.
3. Provider availability versus actual service capability.
4. Ambulance dispatch versus suitable hospital destination selection.
5. Route optimization versus live provider communication.
6. Static routing versus dynamic traffic updates.
7. Independent organizations versus shared registration and verification.
8. Algorithmic simulation versus reproducible end-to-end implementation.
9. Real-time system evaluation versus purely simulated results.
10. Urban versus underserved or lower-resource service environments.

Pay special attention to the most recent systematic reviews.

Do not claim that our combination is the first of its kind if prior research already investigates similar features.

Instead, derive a defensible implementation and evaluation gap.

### C. Existing application comparison

Create:

docs/research/existing-solutions-comparison.md

Investigate and compare the project with relevant existing categories and products, including:

- Google Maps.
- Waze.
- Government emergency response systems.
- Ambulance dispatch platforms.
- Hospital information and availability systems.
- Emergency service discovery applications.

Compare verified capabilities such as:

- Navigation.
- Traffic-aware routing.
- Provider discovery.
- Provider registration.
- Availability management.
- Service capability matching.
- Request acceptance.
- Hospital resource information.
- Live tracking.
- Cross-provider coordination.

Use actual product documentation and credible evidence.

Do not invent deficiencies in existing products.

Explain our proposed contribution as an integrated workflow rather than making unsupported claims about being better than every existing application.

### D. References

Create:

docs/research/references.bib

Also create:

docs/research/references.md

Use properly formatted academic references with DOI links.

Provide downloadable paper links where lawful and available. Do not bundle copyrighted paywalled papers without permission. For papers that cannot legally be downloaded, provide their publisher or DOI links.

### E. Research methodology

Document:

- Research databases searched.
- Search phrases used.
- Publication period.
- Inclusion and exclusion criteria.
- Number of papers screened.
- Number selected for review.
- How research gaps were extracted.

Never invent search statistics.

If a systematic review cannot actually be conducted, call it a structured literature review and document the limitation.

# 16. ACADEMIC DOCUMENTATION

Along with the application, create a professional project report.

Create:

docs/project-report.md

Include:

1. Abstract.
2. Introduction.
3. Problem statement.
4. Existing system.
5. Proposed system.
6. Objectives.
7. Scope.
8. Literature review.
9. Research gap.
10. Proposed contribution and uniqueness.
11. Functional requirements.
12. Non-functional requirements.
13. Graph Theory concepts.
14. Mathematical graph representation.
15. Dijkstra algorithm.
16. Pseudocode.
17. Algorithm complexity.
18. System architecture.
19. Database design.
20. API design.
21. Traffic and location integration.
22. System workflow.
23. UI screenshots placeholders.
24. Test cases.
25. Performance evaluation.
26. Limitations.
27. Future scope.
28. Conclusion.
29. References.

Also create:

- docs/architecture.md
- docs/database-design.md
- docs/api-documentation.md
- docs/algorithm-explanation.md
- docs/testing-report.md
- docs/demo-script.md
- docs/project-limitations.md

Explain how the platform maps to Graph Theory concepts while ensuring that the application itself remains product-oriented rather than subject-specific.

# 17. TESTING AND EVALUATION

Implement real automated tests.

### Dijkstra tests

Test:

- Simple shortest path.
- Multiple alternative routes.
- Shortest time route versus shortest distance route.
- Unreachable destination.
- Same source and destination.
- Cycles.
- Negative edge rejection.
- Invalid node IDs.
- Equal-cost routes.
- Directed and undirected edges.
- Traffic-weight updates.
- Correct path reconstruction.
- Correct summation of path weights.

### Provider-selection tests

Test:

- Nearest available provider.
- Geographically nearest but unavailable provider.
- Provider without required capabilities.
- Provider outside its service area.
- Two providers with different estimated arrival times.
- Hospital with unavailable required resources.
- No eligible provider.
- Provider rejection and next-provider selection.

### Full application tests

Test:

- User registration.
- Provider registration.
- Admin verification.
- Login and logout.
- Request creation.
- Provider acceptance.
- Live status updates.
- Location updates.
- Route calculation.
- Request cancellation.
- Unauthorized access.
- Mobile and laptop synchronization.

### Performance evaluation

Measure:

- Dijkstra execution time.
- Provider matching response time.
- Route calculation time.
- Socket event delivery.
- End-to-end request-to-provider acceptance flow.

Compare:

- Straight-line distance selection.
- Shortest road-distance routing.
- Dijkstra-based estimated-time routing.
- Traffic-adjusted Dijkstra routing.

Use repeatable test data and report actual measurements.

Do not claim improvement percentages without conducting the corresponding experiments.

# 18. IMPLEMENTATION PHASES

Build the project in the following order.

### Phase 0: Existing repository inspection

Inspect the repository thoroughly.

Report:

- Existing directory structure.
- Current frontend implementation.
- Current backend implementation.
- Database status.
- Existing algorithms.
- Dependencies.
- Existing functionality.
- Broken or incomplete features.

Do not overwrite or remove existing code without understanding it.

### Phase 1: Architecture and foundation

- Finalize modules.
- Design database.
- Set up project environment.
- Configure authentication.
- Define API contracts.
- Create reusable frontend layout.

### Phase 2: Graph engine and route optimization

- Create road graph.
- Implement Dijkstra.
- Add travel-time weights.
- Add priority queue.
- Create route reconstruction.
- Add unit tests.

This phase must be completed and verified before relying on external route services.

### Phase 3: User and provider registration

- User authentication.
- Provider organization registration.
- Admin verification.
- Facility management.
- Vehicle/unit management.
- Availability management.

### Phase 4: Provider matching and emergency requests

- Emergency category selection.
- User location.
- Eligible provider filtering.
- Provider route calculations.
- ETA ranking.
- Emergency request creation.
- Provider acceptance/rejection.
- Assignment handling.

### Phase 5: Map and routing integration

- Import suitable road network.
- Display real geographic locations.
- Display service-provider markers.
- Highlight optimized routes.
- Integrate traffic data where supported.
- Add simulated traffic mode.

### Phase 6: Real-time implementation

- Socket.IO integration.
- Incoming request notifications.
- Vehicle GPS updates.
- Live tracking.
- ETA updates.
- Route recalculation.

### Phase 7: Professional frontend

- Landing page.
- User dashboard.
- Provider dashboard.
- Admin dashboard.
- Responsive mobile interface.
- Error and loading states.

### Phase 8: Testing and local demonstration

Test the complete workflow between a laptop and mobile phone.

Verify that changes made on one device immediately appear on the other.

### Phase 9: Academic documentation

Complete literature review, research gap analysis, competitor comparison, system report, references and demo instructions.

# 19. PROJECT STRUCTURE

Use a clean modular structure.

Suggested structure:

```text
responlink/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── layouts/
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── emergency/
│   │   │   ├── providers/
│   │   │   ├── facilities/
│   │   │   ├── tracking/
│   │   │   └── admin/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── context/
│   │   ├── types/
│   │   └── utils/
│   │
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── algorithms/
│   │   │   └── dijkstra.ts
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── providers/
│   │   │   ├── facilities/
│   │   │   ├── requests/
│   │   │   ├── routes/
│   │   │   ├── matching/
│   │   │   ├── tracking/
│   │   │   └── admin/
│   │   ├── integrations/
│   │   │   ├── maps/
│   │   │   ├── traffic/
│   │   │   └── notifications/
│   │   ├── db/
│   │   ├── middleware/
│   │   ├── sockets/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── app.ts
│   │   └── server.ts
│   │
│   └── package.json
│
├── data/
│   ├── seed/
│   ├── road-network/
│   └── demo/
│
├── docs/
│   ├── research/
│   ├── architecture.md
│   ├── database-design.md
│   ├── api-documentation.md
│   ├── algorithm-explanation.md
│   ├── testing-report.md
│   ├── demo-script.md
│   ├── project-limitations.md
│   └── project-report.md
│
├── .env.example
├── README.md
└── .gitignore
```

Modify this structure based on the existing repository rather than forcing unnecessary changes.

# 20. FINAL ACCEPTANCE CRITERIA

The project will be considered successfully implemented when:

1. Users can register and log in.
2. Service organizations can independently register.
3. Organizations can be verified by an administrator.
4. Multiple providers and facilities can be registered.
5. Providers can update their availability.
6. Users can select an emergency category.
7. The system can access or manually select the user's location.
8. The backend can find eligible providers.
9. The system compares actual road routes rather than only straight-line distance.
10. Dijkstra executes independently in the backend.
11. Travel-time weights can be adjusted using documented traffic information.
12. The most suitable provider is recommended.
13. Users can directly contact providers.
14. Providers receive requests in real time.
15. Providers can accept or reject requests.
16. Users can track accepted requests.
17. The map displays the correct route and provider location.
18. ETA updates when new location or traffic information is available.
19. A simulated mode works without paid integrations.
20. The application works on mobile and laptop simultaneously over a local network.
21. Security and role-based permissions are enforced.
22. Automated tests pass.
23. Research documentation and references are included.
24. The README provides complete setup instructions.
25. The project report explains the algorithm, contribution, research gap and limitations.

# 21. IMPORTANT DEVELOPMENT INSTRUCTIONS

Follow these rules throughout development:

- Inspect before modifying.
- Do not delete existing functionality unnecessarily.
- Do not hardcode shortest-path answers.
- Do not replace Dijkstra with an external routing API.
- Do not fake live traffic or real provider availability.
- Clearly identify simulated information.
- Use a modular architecture.
- Do not introduce microservices or excessive infrastructure.
- Never expose private API keys.
- Write meaningful TypeScript interfaces.
- Validate all backend inputs.
- Implement proper error handling.
- Ensure the application is responsive.
- Test every important feature before claiming it works.
- Maintain a working README throughout development.
- Keep the user-facing product focused on emergency coordination, not on academic terminology.
- Keep the algorithm and its mathematical explanation visible in the technical documentation.

After every implementation phase, provide:

1. What was implemented.
2. Files created or modified.
3. Commands to run.
4. Database or environment changes.
5. Tests executed and their actual results.
6. Remaining limitations.
7. How to verify the features manually.

If something needs an API key or paid subscription, provide an alternative demonstration mode rather than blocking the entire project.

Do not stop after providing a plan. Begin implementation once repository inspection is complete, and proceed phase by phase.

---

# FIRST TASK: START BUILDING THE PROJECT

Start by inspecting my existing repository and the attached project requirements document.

Then:

1. Report the current repository structure and implementation status.
2. Identify what existing work can be retained.
3. Propose the final system architecture.
4. Design the database entities and relationships.
5. Design the user, provider and administrator workflows.
6. Finalize the Dijkstra-based provider matching and route optimization design.
7. Identify the required map and traffic integrations.
8. Define the local mobile/laptop demonstration architecture.
9. Create a detailed implementation roadmap.

After this inspection, start implementing the core application rather than stopping at architecture documentation.

The final objective is to deliver a fully functional, visually impressive and technically defensible emergency-service coordination platform that demonstrates a genuine practical use case while retaining Dijkstra's shortest-path algorithm as its central graph-theory contribution.