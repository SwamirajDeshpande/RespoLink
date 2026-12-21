# Finding the Optimized Path Using Dijkstra's Algorithm

*A graph-based route optimisation system, shown here as an emergency ambulance service.*
Discrete Mathematics course mini project, built around Graph Theory.

The app models a road network as a weighted graph **G = (V, E)** and uses **Dijkstra's algorithm** on the backend to find the shortest route between two locations. It shows the route, the total distance, a step-by-step trace of the algorithm, and the graph properties: adjacency list and matrix, degrees, connected components and cycles.

> ⚠️ **Academic demonstration only.** The road network is made up. Results ignore live traffic, road closures and real emergency conditions, so do not use them for real dispatch decisions.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + TypeScript, Vite, Tailwind CSS v4, custom SVG graph, axios |
| Backend | Django 6 (HTTP layer only), plain JSON views |
| Database | **SQLAlchemy 2** ORM. Uses SQLite by default; you can switch to any database by changing `DATABASE_URL` |
| Algorithm | Pure Python module with no Django or database imports: [backend/api/algorithms/dijkstra.py](backend/api/algorithms/dijkstra.py) |
| Tests | Django test runner (`unittest`): 33 algorithm and API tests |

## Project structure

```text
dm_project_cp/
├── backend/
│   ├── core/                       Django project (settings.py, urls.py)
│   ├── api/
│   │   ├── algorithms/
│   │   │   ├── dijkstra.py         ★ Dijkstra (heap), path reconstruction, step trace
│   │   │   └── graph_properties.py BFS (fewest roads), degrees, components, cycle, matrix
│   │   ├── db/
│   │   │   ├── models.py           SQLAlchemy models: Location (vertex), Road (edge)
│   │   │   ├── engine.py           engine/session from DATABASE_URL
│   │   │   └── seed_data.py        fictional demo network (12 vertices, 19 edges)
│   │   ├── services/graph_service.py  DB → G=(V,E) → algorithm → JSON
│   │   ├── validation.py           input predicates (400/404/409 errors)
│   │   ├── views.py, urls.py       REST API
│   │   ├── management/commands/seed.py
│   │   └── tests/                  test_dijkstra.py, test_api.py
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── components/  GraphView.tsx, RouteForm.tsx, RouteResult.tsx, DijkstraTrace.tsx
│       ├── pages/       RouteFinderPage.tsx, GraphTheoryPage.tsx, NetworkManagerPage.tsx
│       ├── services/api.ts, types/graph.ts, utils/format.ts, App.tsx
└── docs/
    ├── project-report.md           report draft: theory, hand calculation, complexity
    └── test-cases.md               test table with expected and actual results
```

## Setup and running

You need **Python 3.12+** and **Node.js 20+**. Use two terminals.

### 1. Backend (Django + SQLAlchemy), port 8000

```powershell
cd backend
python -m venv venv                 # skip if venv/ already exists
venv\Scripts\activate               # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python manage.py seed               # creates tables + loads the demo network
python manage.py runserver
```

The database file is `backend/network.sqlite3`. If the database is empty when the server starts, the demo network is loaded automatically (`AUTO_SEED_DEMO_DATA=1`).

### 2. Frontend (Vite), port 5173

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The Vite dev server forwards `/api/*` to Django, so you don't need any CORS setup.

### 3. Tests and checks

```powershell
cd backend;  venv\Scripts\python manage.py test api      # 33 tests
cd frontend; npm run lint; npm run build                  # ESLint + type-check + production build
```

### Switching database

SQLAlchemy reads the `DATABASE_URL` environment variable:

```powershell
$env:DATABASE_URL = "postgresql+psycopg://user:password@localhost:5432/routes"   # pip install "psycopg[binary]"
$env:DATABASE_URL = "mysql+pymysql://user:password@localhost/routes"             # pip install pymysql
python manage.py seed
```

No code changes are needed. Tables are created with `Base.metadata.create_all`.

---

## The graph model

- **Vertices V**: locations (ambulance base, junctions, hospitals, incident location, landmarks).
- **Edges E**: roads. A two-way road is an undirected edge `{u, v}`, stored in both adjacency lists. A one-way road is a directed edge `(u → v)`, stored only in `u`'s list.
- **Weight w(u, v) ≥ 0**: distance in km. Negative, non-finite or missing weights are rejected by the API, the database `CHECK` constraint and the algorithm itself.

### Demo network

| Road | km | | Road | km |
|---|---|---|---|---|
| A–B | 4.0 | | C–I | 6.0 |
| A–F | 2.5 | | E–I | 2.0 |
| A–C | 7.0 | | G–I | 5.0 |
| **B→D (one-way)** | 2.0 | | I–H | 3.0 |
| F–C | 3.0 | | E–H | 6.5 |
| F–G | 4.5 | | D–H | 9.0 |
| C–D | 1.5 | | G–J | 3.0 |
| C–E | 3.5 | | I–J | 4.0 |
| D–E | 4.0 | | H–J | 5.5 |
| | | | **L–K** (separate component) | 2.0 |

A = Ambulance Base, B = North Jn, C = Central Jn, D = Market Jn, E = East Jn, F = West Jn, G = Residential Area, H = City Hospital, I = Incident Location, J = Alternate Hospital, K = Hill Clinic, L = Lake Village.

The network is designed so that:
- **A → H** has a shortest route **A→F→C→E→I→H = 14.0 km (5 roads)**, while the route with the fewest roads, **A→B→D→H**, is **15.0 km (3 roads)**. Fewer edges does not mean less total distance.
- **D → B** has to go around the one-way road: D→C→F→A→B = 11.0 km, while B → D is 2.0 km.
- **A → K** has no route because {K, L} is a separate connected component.
- The graph has cycles, for example A–F–C–A.

## The algorithm

[backend/api/algorithms/dijkstra.py](backend/api/algorithms/dijkstra.py) uses an **adjacency list with a binary min-heap** (`heapq`) and lazy deletion:

1. Set `dist[s] = 0` and `dist[v] = ∞` for every other v. Set `prev[v] = None`.
2. Pop the unvisited vertex `u` with the smallest `dist` and mark it visited (final).
3. If `u` is the destination, stop.
4. For each edge `(u, v)`, if `dist[u] + w(u, v) < dist[v]`, update `dist[v]` and `prev[v] = u` and push `v` onto the heap. This is called *relaxation*.
5. Rebuild the path by following `prev[]` back from the destination, then reverse it.

**Time complexity** is **O((V + E) log V)** and **space complexity** is **O(V + E)**. A simple array scan instead of a heap would give O(V² + E).

## REST API

All errors return JSON in the form `{"error": "message"}`.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/routes/shortest` | Run Dijkstra. Body: `{"sourceId": "A", "destinationId": "H"}` |
| `GET` | `/api/graph` | Locations, roads and graph properties (degrees, components, cycle, adjacency list/matrix) |
| `POST` | `/api/graph/reset` | Restore the demo network |
| `GET` / `POST` | `/api/locations` | List or add a location `{id, name, type, x, y}` |
| `PUT` / `DELETE` | `/api/locations/:id` | Update or delete a location (deleting also removes its roads) |
| `GET` / `POST` | `/api/roads` | List or add a road `{fromLocationId, toLocationId, distanceKm, isBidirectional}` |
| `DELETE` | `/api/roads/:id` | Delete a road |

**Status codes:** `200`/`201` for success. `400` for malformed JSON, a missing field, or a negative or non-numeric weight. `404` when a location or road doesn't exist. `405` for the wrong HTTP method. `409` for a duplicate location id or duplicate road. `500` for an unexpected error (no stack trace is sent). A request between two locations that aren't connected is **not** an error: it returns `200` with `"found": false`.

Example response (shortened):

```json
{
  "found": true,
  "sourceId": "A", "destinationId": "H",
  "path": [{"id": "A", "name": "Ambulance Base"}, {"id": "F", "name": "West Junction"}, "…"],
  "segments": [{"fromId": "A", "toId": "F", "distanceKm": 2.5, "roadId": 2}, "…"],
  "totalDistanceKm": 14.0,
  "weightType": "distance",
  "fewestRoadsRoute": {"roadCount": 3, "totalDistanceKm": 15.0, "path": ["…"]},
  "visitedOrder": ["A", "F", "B", "C", "D", "G", "E", "J", "I", "H"],
  "steps": [{"number": 1, "current": "A", "relaxations": ["…"], "distances": {"…": "…"}}]
}
```

Quick test with curl:

```bash
curl -X POST http://127.0.0.1:8000/api/routes/shortest -H "Content-Type: application/json" -d "{\"sourceId\":\"A\",\"destinationId\":\"H\"}"
```

## Using the app

- **Route Finder**: pick a start and a destination, or click two nodes in the graph or a demo case. Then press *Find Shortest Route*. The page shows the route highlighted on the graph, the total distance, how the total is made up from each road, and how it compares with the fewest-roads route. *Dijkstra step by step* (Play, Next, Prev) shows each vertex being finalised, each edge relaxation, and the shortest-path tree as it grows.
- **Graph Theory**: shows the sets V and E, connectivity, cycles, the handshake lemma, degrees, the adjacency list and matrix, the pseudocode, the complexity, and how the project maps to the syllabus.
- **Manage Network**: add, edit or delete locations, add or delete roads, and reset the demo network. Routes are always recalculated from the current database.

## Limitations

- "Shortest" means the minimum total distance by the stored weights. It is not the real fastest ambulance route.
- There is no live traffic, GPS, road closures or real map data.
- There is no authentication on the management endpoints. That is fine for a local classroom demo, but it is not suitable for public deployment.
