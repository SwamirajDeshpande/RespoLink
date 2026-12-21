# Course Project Requirements

## Finding the Optimized Path for a Service Using Dijkstra's Algorithm

**Subject:** Discrete Mathematics\
**Project type:** Mini project --- full-stack web application\
**Primary academic concept:** Graph Theory --- weighted graphs and
Dijkstra's shortest-path algorithm\
**Possible application domain:** Emergency ambulance routing (adaptable
to other services)

------------------------------------------------------------------------

## 1. Project Overview

Build a full-stack web application that finds the shortest route between
a starting location and a destination using **Dijkstra's algorithm**.
The application represents a service area as a weighted graph:

-   **Vertices (nodes):** locations such as hospitals, junctions,
    landmarks, or service points.
-   **Edges:** direct roads or connections between locations.
-   **Edge weights:** non-negative distances in kilometres. Travel time
    may be an optional alternative weight, but distance should be the
    initial default.
-   **Path:** the sequence of locations connecting the source to the
    destination.
-   **Shortest path:** the route with the minimum total weight.

The first version should use a **small, clearly defined sample road
network** rather than depend on live maps or paid APIs. The application
should show the chosen route, the total distance, and the sequence of
locations. It can be framed as an ambulance-routing prototype, while
keeping the algorithm and data model generic enough to support other
services.

### Suggested project title

**Finding the Optimized Path for Any Service Using Dijkstra's
Algorithm**

Optional subtitle: *A Graph-Based Route Optimization System for
Emergency Ambulance Services.*

> Academic accuracy: Dijkstra's algorithm finds a shortest path by the
> selected non-negative edge weights. It does not automatically
> guarantee the fastest real-world ambulance route because live traffic,
> road closures, and emergency conditions are not included unless
> separately modelled.

------------------------------------------------------------------------

## 2. Project Objectives

1.  Apply graph theory concepts from the Discrete Mathematics syllabus
    to a practical problem.
2.  Represent a road/service network as a weighted graph.
3.  Implement Dijkstra's algorithm to calculate the minimum-distance
    route.
4.  Display the route and its total distance through a simple user
    interface.
5.  Provide a backend API that validates requests, runs the algorithm,
    and returns results.
6.  Allow an administrator/demo user to add, edit, or remove locations
    and road connections.
7.  Explain the algorithm's steps and complexity in a way that can be
    demonstrated during evaluation.
8.  Keep the project small enough to finish as a course mini project.

------------------------------------------------------------------------

## 3. Scope and Boundaries

### Must-have features (MVP)

-   A predefined sample network with approximately 10--20 locations.
-   A weighted, undirected graph for two-way roads; support directed
    edges in the data model if needed.
-   Source and destination selection.
-   Backend implementation of Dijkstra's algorithm.
-   Shortest route displayed as an ordered list of locations.
-   Total route distance displayed in kilometres.
-   A simple graph/map-style visualisation highlighting the selected
    route.
-   Handling for invalid locations and unreachable destinations.
-   A small location/road management interface, or a clearly documented
    seed dataset if time is limited.
-   Basic tests for the algorithm and API.

### Optional features (only after the MVP works)

-   Ambulance-specific labels, such as ambulance base, hospital, and
    incident location.
-   Multiple service categories (ambulance, delivery, maintenance) using
    the same generic graph engine.
-   Compare the shortest route with an alternative route.
-   Switch between distance and estimated travel time as the edge
    weight.
-   Route history for demonstration purposes.
-   Show each step of Dijkstra's algorithm (visited nodes and distance
    updates).
-   Export the result as a simple report.
-   Basic authentication for the administrator.

### Explicitly out of scope for the first version

-   Real-time GPS tracking or ambulance dispatch.
-   Live traffic, live road closures, or guaranteed emergency response
    times.
-   Production use for real emergency decisions.
-   Paid map services, complex geocoding, mobile apps, or
    machine-learning predictions.
-   Advanced user roles and enterprise-level features.

------------------------------------------------------------------------

## 4. Syllabus Alignment --- Keep the Project Academically Focused

The project should visibly demonstrate concepts from the provided
Discrete Mathematics syllabus. **Graph Theory and Dijkstra's algorithm
must remain the central academic contribution.** Other syllabus concepts
can be used where they genuinely fit; do not add unrelated features just
to claim syllabus coverage.

  -----------------------------------------------------------------------
  Syllabus topic          How it applies to this  Priority
                          project                 
  ----------------------- ----------------------- -----------------------
  Introduction to graphs  Model locations and     Essential
                          road connections as a   
                          graph                   

  Directed and undirected Represent one-way or    Essential
  graphs                  two-way roads           

  Graph representations   Store the network using Essential
                          an adjacency list;      
                          optionally display an   
                          adjacency matrix for a  
                          small sample            

  Degree of a vertex      Show the number of      Optional
                          connections at a        
                          location as an optional 
                          detail                  

  Paths and cycles        Explain valid routes,   Essential in
                          path sequences, and     report/demo
                          cycles in the network   

  Connected components    Detect or demonstrate   Useful
                          groups of locations     
                          that are not connected  
                          to each other           

  Weighted graphs         Assign a non-negative   Essential
                          distance to each road   
                          edge                    

  Single-source shortest  Calculate shortest      Essential
  path                    distances from the      
                          selected source         

  Dijkstra's algorithm    Main route-finding      Essential
                          algorithm implemented   
                          on the backend          

  Properties of graphs    Explain vertices,       Essential in
                          edges, adjacency,       documentation
                          connectivity, and       
                          weights using the       
                          sample network          

  Trees and spanning      Explain that the        Useful theory
  trees                   predecessor links       
                          produced by             
                          shortest-path search    
                          can form a              
                          shortest-path tree for  
                          reachable vertices; do  
                          not confuse this with a 
                          minimum spanning tree   

  Minimum spanning tree,  Not required for route  Optional / not part of
  Prim's/Kruskal's        calculation; could be a MVP
  algorithms              small comparison/demo   
                          only if specifically    
                          requested by the        
                          instructor              

  Propositional logic and Use clear validation    Supporting concept
  predicates              rules such as "source   
                          exists," "destination   
                          exists," and "edge      
                          weight is non-negative" 

  Sets and set operations Locations and edges can Supporting concept
                          be described as sets in 
                          the mathematical model  

  Relations               Adjacency can be        Supporting concept
                          described as a relation 
                          between vertices;       
                          directed roads make the 
                          relation directional    

  Functions               The shortest-path       Supporting concept
                          service maps a valid    
                          source/destination      
                          request to a route      
                          result or a no-route    
                          result                  

  Counting principles /   No natural core use in  Do not force into
  modular arithmetic      this project            implementation
  -----------------------------------------------------------------------

### Concepts to explain in the report

Define the graph as (G=(V,E)), where (V) is the set of locations and (E)
is the set of road connections. Assign each edge a non-negative weight
(w(u,v)), representing distance. For source (s) and destination (t),
find a path whose total edge weight is minimum.

For an undirected road, the connection can be traversed in both
directions. For a one-way road, represent the edge as directed.
Dijkstra's algorithm assumes **non-negative edge weights**.

------------------------------------------------------------------------

## 5. Recommended Technology Stack

Use a familiar JavaScript/TypeScript stack to keep the project
manageable and make the frontend/backend integration straightforward.

### Frontend

-   **React + TypeScript**
-   **Vite** for project setup and development
-   **Tailwind CSS** for styling
-   **React Router** only if multiple pages are needed
-   **React Flow** or a simple custom SVG graph for drawing nodes,
    edges, and the highlighted route
-   **Fetch API** for backend communication

A simple custom SVG diagram is sufficient for the MVP. Do not spend too
much time on map styling before the algorithm works.

### Backend

-   **Node.js + Express + TypeScript**
-   REST API endpoints for route calculation and graph management
-   Dijkstra's algorithm implemented in the backend as a separate,
    testable module
-   Input validation and consistent error responses

### Database

-   **SQLite** for the mini project, using a suitable Node.js SQLite
    library such as `better-sqlite3`, or use a JSON seed file initially.
-   If the team already has experience with PostgreSQL, PostgreSQL is
    also acceptable, but it is not necessary for this project.

Recommended simple data model:

**Location** - `id` - `name` - `type` --- e.g. junction, hospital,
ambulance base, incident point - `x`, `y` --- optional coordinates for
drawing the graph

**Road / Edge** - `id` - `fromLocationId` - `toLocationId` -
`distanceKm` - `isBidirectional` - `estimatedTimeMinutes` --- optional,
only if time-based routing is implemented

Use non-negative numeric weights. Validate all edge weights before they
are used by Dijkstra's algorithm.

### Development and testing

-   Git and GitHub for version control
-   Postman or an equivalent REST client for API testing
-   Vitest or Jest for algorithm and backend tests
-   ESLint for code quality
-   Optional deployment: Vercel for the frontend and a Node-compatible
    hosting platform for the backend. Local demonstration is acceptable
    if deployment becomes a distraction.

**Keep the first version dependency-light.** Avoid adding a large
state-management library, microservices, Docker, or a complex
authentication system unless there is a clear need.

------------------------------------------------------------------------

## 6. High-Level Architecture

``` text
React + TypeScript Frontend
        |
        | HTTP REST requests
        v
Node.js + Express Backend
        |
        +--> Request validation
        |
        +--> Graph service (loads locations and edges)
        |
        +--> Dijkstra shortest-path module
        |
        +--> Result formatting
        |
        v
SQLite database / seeded graph data
```

The frontend must not be responsible for calculating the official
shortest path. The backend should run Dijkstra's algorithm so that the
core logic is separate from the interface and can be tested
independently.

------------------------------------------------------------------------

## 7. Main User Flow

1.  The user opens the route-optimization page.
2.  The application loads available locations and the sample network.
3.  The user selects a **source** and a **destination**.
4.  The user clicks **Find Shortest Route**.
5.  The frontend sends the source and destination IDs to the backend.
6.  The backend validates the request and runs Dijkstra's algorithm.
7.  The backend returns the ordered route, total distance, and optional
    diagnostic details.
8.  The frontend highlights the selected route and displays the result.
9.  If no route exists, the application displays a helpful message
    instead of crashing.

For the ambulance scenario, the source could be an ambulance base or
current demo location, and the destination could be an incident location
or hospital. Clearly label the direction of travel in the interface.

------------------------------------------------------------------------

## 8. Core Algorithm Requirements

Implement Dijkstra's algorithm in a standalone backend module, for
example:

`backend/src/algorithms/dijkstra.ts`

### Expected inputs

-   Graph adjacency list
-   Source location ID
-   Destination location ID

### Expected output

-   Whether a route exists
-   Ordered list of location IDs (and names after lookup)
-   Total distance
-   Optional: final shortest distances and predecessor information for
    demonstration

### Algorithm outline

1.  Initialise the distance to the source as `0` and all other distances
    as infinity.
2.  Initialise a predecessor map and a set/structure for tracking
    processed vertices.
3.  Repeatedly select the unprocessed vertex with the smallest known
    distance.
4.  For each adjacent vertex, calculate the candidate distance through
    the current vertex.
5.  If the candidate is smaller than the known distance, update the
    distance and predecessor.
6.  Stop when the destination is finalised, or when no reachable
    unprocessed vertex remains.
7.  Reconstruct the route by following predecessors backward from the
    destination.
8.  Return the route in source-to-destination order and its total
    weight.

Use a **min-priority queue** if comfortable with it. For a small graph,
a simpler implementation that scans all unprocessed vertices is
acceptable and easier to explain. Document the implementation's time
complexity accurately:

-   Simple array/scan implementation: typically (O(V\^2+E)).
-   Adjacency list with a binary min-heap: typically
    (O((V+E)`\log `{=tex}V)).

Here, (V) is the number of vertices and (E) is the number of edges.

### Important correctness rules

-   Dijkstra's algorithm requires non-negative edge weights.
-   The source and destination must exist.
-   If source and destination are identical, return a route containing
    that location with total distance `0`.
-   If the destination is unreachable, return a clear "No route found"
    result.
-   For an undirected edge, add the connection in both adjacency-list
    directions.
-   Avoid rounding distances during calculations; format the final
    display to a reasonable number of decimal places.
-   Keep route reconstruction separate from the distance calculation
    where practical.

------------------------------------------------------------------------

## 9. REST API Requirements

Suggested minimum endpoints:

  ------------------------------------------------------------------------
  Method                  Endpoint                 Purpose
  ----------------------- ------------------------ -----------------------
  `GET`                   `/api/locations`         Return all locations

  `GET`                   `/api/roads`             Return all road
                                                   connections

  `GET`                   `/api/graph`             Return graph data for
                                                   visualisation

  `POST`                  `/api/routes/shortest`   Calculate the shortest
                                                   route between source
                                                   and destination

  `POST`                  `/api/locations`         Add a location
                                                   (optional admin
                                                   feature)

  `PUT`                   `/api/locations/:id`     Update a location
                                                   (optional admin
                                                   feature)

  `DELETE`                `/api/locations/:id`     Delete a location
                                                   (optional admin
                                                   feature)

  `POST`                  `/api/roads`             Add a road connection
                                                   (optional admin
                                                   feature)

  `DELETE`                `/api/roads/:id`         Delete a road
                                                   connection (optional
                                                   admin feature)
  ------------------------------------------------------------------------

### Example request

``` json
{
  "sourceId": "A",
  "destinationId": "H"
}
```

### Example successful response

``` json
{
  "found": true,
  "sourceId": "A",
  "destinationId": "H",
  "path": [
    { "id": "A", "name": "Ambulance Base" },
    { "id": "C", "name": "Central Junction" },
    { "id": "F", "name": "Main Road Junction" },
    { "id": "H", "name": "City Hospital" }
  ],
  "totalDistanceKm": 8.4,
  "weightType": "distance"
}
```

The names and distances above are illustrative. The actual result must
be calculated from the stored graph; do not hardcode this example route.

### Error cases

-   `400 Bad Request`: missing source/destination, invalid IDs, invalid
    weight, or malformed input.
-   `404 Not Found`: requested location does not exist, if that is the
    API's chosen convention.
-   A valid request with disconnected source/destination should return a
    normal response such as `found: false` and a clear message.
-   `500 Internal Server Error`: unexpected server failure, without
    exposing stack traces to the user.

Choose consistent API conventions and document them.

------------------------------------------------------------------------

## 10. Frontend Requirements

### Page 1 --- Route Finder

Must display: - Project title and a short explanation of Dijkstra's
algorithm. - Source dropdown. - Destination dropdown. - "Find Shortest
Route" button. - Total distance result. - Ordered list of route
locations. - Graph visualisation with the selected route highlighted. -
Loading, error, and no-route states.

### Page 2 --- Network Management (optional)

Must display: - List of locations. - Add/edit/delete location form. -
List of roads with endpoint names and distance. - Add/delete road
form. - Validation that distances are non-negative.

For a course mini project, one polished route-finder page plus a simple
management section is enough. A multi-page dashboard is not necessary.

### Visualisation guidance

Prefer a **small schematic graph** with named nodes and weighted edges.
Highlight the selected path using a distinct line style and show the
weight on each edge. The drawing is a representation of the graph, not
necessarily a geographically accurate map.

If real geographic maps are added later, keep that as a separate
enhancement. A map library alone does not calculate the shortest path;
the backend algorithm remains responsible for that calculation.

------------------------------------------------------------------------

## 11. Suggested Database Schema

A simple relational schema is sufficient.

``` sql
CREATE TABLE locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'junction',
  x REAL,
  y REAL
);

CREATE TABLE roads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_location_id TEXT NOT NULL,
  to_location_id TEXT NOT NULL,
  distance_km REAL NOT NULL CHECK (distance_km >= 0),
  is_bidirectional INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (from_location_id) REFERENCES locations(id),
  FOREIGN KEY (to_location_id) REFERENCES locations(id),
  CHECK (from_location_id <> to_location_id)
);
```

The exact schema may be adapted to the chosen SQLite library. Ensure
foreign-key enforcement is enabled where supported. If directed and
undirected roads are handled by duplicating edges instead, document that
design and avoid accidentally duplicating connections.

------------------------------------------------------------------------

## 12. Seed Dataset

Create a small, fictional sample network for repeatable testing and
classroom demonstration.

Possible locations: - Ambulance Base - North Junction - Market
Junction - Central Junction - East Junction - West Junction -
Residential Area - Incident Location - City Hospital - Alternate
Hospital

Each road should have a positive distance, for example 1.2 km or 3.5 km.
Design the network so that: - at least two possible routes exist between
one source and destination; - the route with fewer edges is not always
the route with the least distance; - one location or group can be
disconnected for no-route testing; - the graph contains at least one
cycle.

This helps demonstrate why the application needs a shortest-path
algorithm instead of simply selecting the route with the fewest roads.
Clearly state that the data is fictional and for academic demonstration.

------------------------------------------------------------------------

## 13. Testing Requirements

### Algorithm tests

Test at least these cases:

1.  A simple graph where the shortest route is obvious.
2.  Two or more possible routes where the route with the least total
    distance is not the route with the fewest edges.
3.  A disconnected destination.
4.  Source equals destination.
5.  A graph with a cycle.
6.  An invalid source or destination.
7.  An edge with a negative weight is rejected before running Dijkstra.
8.  A directed edge cannot be traversed in the reverse direction unless
    a reverse edge exists.
9.  Multiple equal-cost shortest routes (accept either valid
    minimum-cost route).
10. A longer route is correctly replaced when a shorter candidate is
    found.

### API and interface tests

-   `GET /api/locations` returns the expected sample locations.
-   A valid shortest-route request returns a path and total weight.
-   Invalid request data produces a useful error response.
-   The UI shows loading and error states.
-   The visualised route matches the route returned by the backend.
-   Adding a road (if implemented) changes route results when expected.

For every test, verify both the returned route and the sum of its edge
weights. Do not test only whether the route contains the destination.

------------------------------------------------------------------------

## 14. Suggested Project Structure

``` text
optimized-path-finder/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── GraphView.tsx
│   │   │   ├── RouteForm.tsx
│   │   │   └── RouteResult.tsx
│   │   ├── pages/
│   │   │   └── RouteFinderPage.tsx
│   │   ├── services/
│   │   │   └── api.ts
│   │   ├── types/
│   │   │   └── graph.ts
│   │   ├── App.tsx
│   │   └── main.tsx
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── algorithms/
│   │   │   └── dijkstra.ts
│   │   ├── routes/
│   │   │   ├── locations.routes.ts
│   │   │   └── route.routes.ts
│   │   ├── services/
│   │   │   └── graph.service.ts
│   │   ├── db/
│   │   │   ├── schema.sql
│   │   │   └── seed.ts
│   │   ├── middleware/
│   │   │   └── errorHandler.ts
│   │   ├── app.ts
│   │   └── server.ts
│   └── package.json
├── docs/
│   ├── project-report.md
│   └── test-cases.md
├── README.md
└── .gitignore
```

This is a suggested structure, not a requirement to create every file
immediately. Start with the algorithm and one route endpoint, then add
the UI.

------------------------------------------------------------------------

## 15. Implementation Plan

### Phase 1 --- Confirm the model

-   Finalise the project name and ambulance use case.
-   Define what a vertex, edge, and weight mean.
-   Decide whether the sample roads are directed or undirected.
-   Draw a small sample graph manually.
-   Calculate one shortest route by hand for later verification.

**Deliverable:** graph diagram and a small edge list.

### Phase 2 --- Implement and test Dijkstra

-   Create a standalone TypeScript function.
-   Use an adjacency list.
-   Implement distance tracking, predecessor tracking, and route
    reconstruction.
-   Test disconnected graphs and invalid weights.
-   Compare at least one result against a hand calculation.

**Deliverable:** working algorithm with unit tests.

### Phase 3 --- Build the backend

-   Set up Express and TypeScript.
-   Add seed data or SQLite persistence.
-   Create `GET /api/locations`, `GET /api/graph`, and
    `POST /api/routes/shortest`.
-   Validate inputs and handle errors.

**Deliverable:** API tested using Postman or equivalent.

### Phase 4 --- Build the frontend

-   Create the source/destination selection form.
-   Connect the form to the API.
-   Display route, distance, and status messages.
-   Draw the graph and highlight the calculated route.

**Deliverable:** end-to-end route finder.

### Phase 5 --- Add optional management

-   Add location/road management only if the core app is stable.
-   Re-run tests after graph changes.
-   Avoid authentication unless required by the instructor.

**Deliverable:** editable demo network, if time permits.

### Phase 6 --- Final verification and presentation

-   Test all required cases.
-   Prepare a graph example with a hand-calculated shortest path.
-   Prepare screenshots and a short demo script.
-   Explain graph representation, Dijkstra's logic, and time complexity.

**Deliverable:** working project, README, test evidence, and report.

------------------------------------------------------------------------

## 16. Acceptance Criteria

The project is ready for submission when:

-   [ ] The frontend and backend run locally and communicate through
    REST APIs.
-   [ ] A sample graph loads reliably.
-   [ ] Users can select a valid source and destination.
-   [ ] Dijkstra's algorithm runs on the backend and is not replaced by
    a hardcoded answer.
-   [ ] The returned path is valid and has the minimum total weight for
    the graph.
-   [ ] The total distance equals the sum of the selected route's edge
    weights.
-   [ ] The UI highlights the returned path and displays its total
    distance.
-   [ ] Disconnected nodes, same source/destination, and invalid inputs
    are handled.
-   [ ] Non-negative edge weights are enforced.
-   [ ] The core algorithm has automated tests.
-   [ ] The README explains setup, the graph model, the algorithm, API
    usage, and limitations.
-   [ ] The project report explicitly maps the implementation to the
    Graph Theory syllabus.

------------------------------------------------------------------------

## 17. Report and Viva Preparation

Include these sections in the final report:

1.  Abstract
2.  Problem statement
3.  Objectives and scope
4.  Relevant Discrete Mathematics concepts
5.  Mathematical graph model (G=(V,E))
6.  System architecture
7.  Dijkstra's algorithm and pseudocode
8.  Time and space complexity
9.  Database design and API endpoints
10. UI screenshots and route example
11. Test cases and results
12. Limitations and future scope
13. Conclusion and references

Be ready to explain: - Why is the network a graph? - What do vertices,
edges, and weights represent? - What is the difference between directed
and undirected graphs? - Why must Dijkstra's algorithm use non-negative
edge weights? - Why can the route with fewer edges be longer in
distance? - How is the path reconstructed after calculating distances? -
What happens if no path exists? - What is the time complexity of the
specific implementation used? - How does the result map back to the
syllabus?

------------------------------------------------------------------------

## 18. Instructions for the AI Coding Assistant (Claude)

Build this project incrementally. Before writing code, inspect the
existing repository and report its current structure. Do not overwrite
existing work without understanding it.

Follow these rules:

1.  Keep **Dijkstra's algorithm and Graph Theory** at the centre of the
    project.
2.  Use the stack selected above: React, TypeScript, Vite, Tailwind CSS,
    Node.js, Express, and SQLite or a simple seed dataset.
3.  Do not hardcode route answers. Calculate them from the graph data on
    the backend.
4.  Keep the algorithm independent of Express and React so it can be
    unit-tested.
5.  Use clear types for locations, edges, graph data, and route results.
6.  Validate all inputs and reject negative, non-finite, or missing
    weights.
7.  Add useful error and loading states in the UI.
8.  Keep the UI clean, responsive, and suitable for a college
    mini-project demonstration.
9.  Do not add unrelated modules, complex authentication, live GPS, paid
    map APIs, or advanced infrastructure to the MVP.
10. If a feature is optional, complete and test the core route finder
    first.
11. Write setup instructions and explain how to run frontend, backend,
    seed data, and tests.
12. After each phase, summarise files changed, commands to run, and how
    to verify the result. Do not claim a feature works without running
    or describing a concrete verification step.
13. Use fictional sample data and label it clearly as a demonstration
    network.
14. Treat ambulance routing as a demonstration use case, not a real
    emergency dispatch system.

### Recommended first task for Claude

Start by producing: - a concise implementation plan; - the proposed
sample graph with vertices and weighted edges; - the Dijkstra function
signature and test cases; - the initial folder structure.

Then implement **Phase 2 (the algorithm and tests)** before building the
full UI. Once its results are verified, proceed to the backend API and
frontend.

------------------------------------------------------------------------

## Final Recommendation

Build a **small full-stack graph route finder**, not a full
ambulance-management platform. The strongest academic demonstration is a
working Dijkstra implementation, a graph visualisation, a correct
shortest-route result, and a clear explanation of the syllabus concepts
used. Add ambulance terminology and hospital/incident locations as the
application scenario without letting unrelated emergency-management
features expand the project scope.
