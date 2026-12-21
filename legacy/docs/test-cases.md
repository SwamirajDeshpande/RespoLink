# Test Cases

Run them all with: `cd backend && venv\Scripts\python manage.py test api -v 2`

**Result: 33 / 33 passed.**

Every route test checks both **the exact path** and that **the total equals the sum of the route's edge weights**.

## Algorithm tests: `backend/api/tests/test_dijkstra.py`

| # | Case (from the brief §13) | Input | Expected | Result |
|---|---|---|---|---|
| 1 | Obvious shortest route | A–B 1, B–C 2; A→C | A,B,C = 3 | ✅ |
| 2 | Fewest edges ≠ shortest | A–D 10, A–B 2, B–C 2, C–D 2; A→D | A,B,C,D = 6 (BFS gives A,D) | ✅ |
| 3 | Disconnected destination | A–B, C–D; A→D | found = false | ✅ |
| 4 | Source = destination | A→A | [A], 0 | ✅ |
| 5 | Graph with a cycle | triangle A–B–C plus C–D 4, B–D 6 | A,C,D = 5 | ✅ |
| 6 | Invalid source/destination | Z→B, A→Z | UnknownVertexError | ✅ |
| 7 | Invalid weights rejected | −1, −0.5, ∞, NaN, None, "3", True | InvalidWeightError | ✅ |
| 7b | Zero weight allowed | A–B 0, B–C 1 | A,B,C = 1 | ✅ |
| 8 | Directed edge is one-way | A→B 3 | A→B found, B→A not found | ✅ |
| 9 | Equal-cost routes | square A–B–D, A–C–D (all 1) | either path, total 2 | ✅ |
| 10 | Longer route replaced | A–C 5, A–B 1, B–C 1 | dist[C]: ∞→5→2, path A,B,C | ✅ |
| 11 | Hand calculation, demo network | A→H | A,F,C,E,I,H = 14.0 | ✅ |
| 12 | Full distance table from A | — | matches table in project-report.md | ✅ |
| 13 | Fewest-roads comparison | BFS A→H | A,B,D,H = 15.0 | ✅ |
| 14 | One-way road in the demo network | B→D, D→B | 2.0 and D,C,F,A,B = 11.0 | ✅ |
| 15 | Disconnected component | A→K, L→K | not found; L,K = 2.0 | ✅ |
| 16 | Graph properties | — | 2 components, has a cycle, deg(C) = 5, Σdeg = 2\|E\| | ✅ |

## API tests: `backend/api/tests/test_api.py`

Each test runs on a fresh in-memory SQLite database with the demo network loaded.

| Case | Request | Expected | Result |
|---|---|---|---|
| List locations | `GET /api/locations` | 200, ids A…L | ✅ |
| List roads | `GET /api/roads` | 19 roads, only B→D is one-way | ✅ |
| Graph properties | `GET /api/graph` | \|V\| = 12, \|E\| = 19, not connected, cycle, matrix[B][D] = 2, matrix[D][B] = null | ✅ |
| Valid route | `POST /api/routes/shortest` A→H | 200, path A,F,C,E,I,H, total 14.0 = Σ segments, BFS 3 roads / 15.0 | ✅ |
| No route | A→K | **200**, `found: false`, message | ✅ |
| Same source/destination | C→C | [C], 0 | ✅ |
| Missing field | `{sourceId}` only | 400 | ✅ |
| Malformed JSON | `{not json` | 400 | ✅ |
| Unknown location | A→ZZ | 404 | ✅ |
| Wrong method | `GET /api/routes/shortest` | 405 | ✅ |
| Adding a road changes the route | add A–H 10 | route A,H = 10.0 | ✅ |
| Deleting a road changes the route | delete E–I | A,F,C,I,H = 14.5 | ✅ |
| Road validation | negative, string, missing, self-loop, unknown endpoint, duplicate, opposite one-way | 400,400,400,400,400,409,201 | ✅ |
| Location CRUD | add, duplicate, bad id, bad type, update, delete C | 201,409,400,400,200,200 (5 roads removed); new A→H = 15.0 | ✅ |
| Reset | `POST /api/graph/reset` | 12 vertices again | ✅ |

## Manual UI checks (repeat these before the demo and take screenshots)

| Check | Expected |
|---|---|
| Page load | Graph with 12 nodes and 19 edges, and the "Fictional demonstration network" badge |
| A → H | Route highlighted in indigo, 14.0 km, the sum check is shown, BFS comparison says 1.0 km shorter |
| Step 4 of the A → H trace | C is current; C→D kept (7.0 ≥ 6.0), C→E updated to 9.0, C→I updated to 11.5 |
| A → K | Amber "No route found" message, no crash |
| Backend stopped | Red error: "Cannot reach the backend…" with a *Try again* button |
| Manage: road with −2 km | Button is disabled and a validation message is shown. The API also rejects it with 400 |
