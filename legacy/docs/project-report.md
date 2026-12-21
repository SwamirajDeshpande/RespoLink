# Finding the Optimized Path Using Dijkstra's Algorithm
### A Graph-Based Route Optimization System for Emergency Ambulance Services
*Discrete Mathematics: course mini project report (draft)*

---

## 1. Abstract

This project models a road network as a weighted graph and uses Dijkstra's single-source shortest-path algorithm to find the minimum-distance route between two locations. It is a full-stack web application. A Django backend stores the network through SQLAlchemy and runs the algorithm. A React + TypeScript frontend draws the graph, highlights the computed route and replays the algorithm step by step. The application uses a fictional ambulance scenario, with a base, an incident and hospitals. The graph engine is generic and works for any service network with non-negative edge weights.

## 2. Problem statement

Given a set of locations joined by roads of known length, a start location *s* and a destination *t*, find a sequence of roads from *s* to *t* with the smallest total length. If no such sequence exists, report that clearly.

## 3. Objectives and scope

- Represent a road network as a weighted graph, with both directed and undirected edges.
- Implement Dijkstra's algorithm as a standalone module that can be tested on its own.
- Provide a REST API that validates input, runs the algorithm and returns the route.
- Visualise the graph, the route and each step of the algorithm.
- Allow simple editing of the network (vertices and edges).

**Out of scope:** live traffic, GPS, real maps, real dispatch and authentication.

## 4. Relevant Discrete Mathematics concepts

| Topic | Use in the project |
|---|---|
| Graphs, vertices, edges | Locations are vertices and roads are edges |
| Directed / undirected graphs | Two-way roads are undirected `{u, v}`. The one-way road B→D is a directed `(u, v)` |
| Graph representation | Adjacency list (used by the algorithm) and adjacency matrix (displayed) |
| Degree of a vertex | deg, in-deg and out-deg are shown for every location. Handshake lemma: Σ deg(v) = 2\|E\| = 38 |
| Paths and cycles | A route is a path. A–F–C–A is a cycle |
| Connected components | {A,…,J} and {K, L}. There is no path between them |
| Weighted graphs | w : E → ℝ≥0, the distance in km |
| Single-source shortest path | Dijkstra's algorithm from the source *s* |
| Trees | The prev[] links form a **shortest-path tree** rooted at *s*. This is not a minimum spanning tree |
| Propositional logic / predicates | Validation rule: `exists(s) ∧ exists(t) ∧ ∀e∈E: w(e) ≥ 0` |
| Sets and relations | V and E are sets. Adjacency is a relation R ⊆ V×V that is symmetric for two-way roads |
| Functions | `shortest : V × V → Route ∪ {no-route}` |

## 5. Mathematical model

G = (V, E, w) where

- V = {A, B, C, D, E, F, G, H, I, J, K, L}, |V| = 12
- E = {A,B}, {A,F}, {A,C}, (B→D), {F,C}, {F,G}, {C,D}, {C,E}, {D,E}, {C,I}, {E,I}, {G,I}, {I,H}, {E,H}, {D,H}, {G,J}, {I,J}, {H,J}, {L,K}, |E| = 19
- w({A,B}) = 4.0, w({A,F}) = 2.5, w({A,C}) = 7.0, w(B→D) = 2.0, w({F,C}) = 3.0, w({F,G}) = 4.5, w({C,D}) = 1.5, w({C,E}) = 3.5, w({D,E}) = 4.0, w({C,I}) = 6.0, w({E,I}) = 2.0, w({G,I}) = 5.0, w({I,H}) = 3.0, w({E,H}) = 6.5, w({D,H}) = 9.0, w({G,J}) = 3.0, w({I,J}) = 4.0, w({H,J}) = 5.5, w({L,K}) = 2.0

For a path P = (v₀, v₁, …, vₖ), its length is **w(P) = Σᵢ w(vᵢ₋₁, vᵢ)**. The goal is to find P from s to t that minimises w(P). Its length is δ(s, t).

*All data is fictional and exists only for academic demonstration.*

## 6. System architecture

```text
React + TypeScript (Vite, Tailwind)  ──HTTP/JSON──►  Django views (api/views.py)
   GraphView (SVG), RouteForm,                         │ validation.py  (predicates → 400/404/409)
   RouteResult, DijkstraTrace                          ▼
                                                    graph_service.py  (DB rows → G = (V, E))
                                                       │
                                                       ├─► algorithms/dijkstra.py      (pure Python)
                                                       └─► algorithms/graph_properties.py
                                                       ▼
                                                    SQLAlchemy  ──►  SQLite (or any DB via DATABASE_URL)
```

The frontend never calculates the route itself. It only shows what the backend returns.

## 7. Dijkstra's algorithm

```text
DIJKSTRA(G, w, s, t)
  for each v ∈ V: dist[v] ← ∞; prev[v] ← NIL
  dist[s] ← 0;  Q ← {(0, s)};  visited ← ∅
  while Q ≠ ∅:
      (d, u) ← EXTRACT-MIN(Q)
      if u ∈ visited: continue
      visited ← visited ∪ {u}
      if u = t: break
      for each (u, v) ∈ E:
          if v ∉ visited and dist[u] + w(u, v) < dist[v]:
              dist[v] ← dist[u] + w(u, v);  prev[v] ← u;  INSERT(Q, (dist[v], v))
  if dist[t] = ∞: return NO ROUTE
  return reverse(t, prev[t], prev[prev[t]], …, s), dist[t]
```

**Why it is correct (sketch).** When a vertex u is extracted with the smallest tentative distance d, every other path to u has to leave the visited set through some vertex x with dist[x] ≥ d. Because all weights are ≥ 0, that path cannot be shorter than d. So dist[u] = δ(s, u) is final. A negative edge would break this argument, which is why the API rejects negative weights. Bellman-Ford would be needed for graphs with negative edges.

### Hand calculation: A (Ambulance Base) → H (City Hospital)

| Step | Extract u (dist) | Relaxations (✔ = update) | Tentative distances after the step |
|---|---|---|---|
| 1 | A (0) | B=4 ✔, F=2.5 ✔, C=7 ✔ | B 4, C 7, F 2.5 |
| 2 | F (2.5) | C: 2.5+3=5.5 < 7 ✔, G=7 ✔ | C 5.5, G 7 |
| 3 | B (4) | D: 4+2=6 ✔ (one-way B→D) | D 6 |
| 4 | C (5.5) | D: 7 ≥ 6 ✘, E=9 ✔, I=11.5 ✔ | E 9, I 11.5 |
| 5 | D (6) | E: 10 ≥ 9 ✘, H=15 ✔ | H 15 |
| 6 | G (7) | I: 12 ≥ 11.5 ✘, J=10 ✔ | J 10 |
| 7 | E (9) | I: 11 < 11.5 ✔, H: 15.5 ≥ 15 ✘ | I 11 |
| 8 | J (10) | I: 14 ✘, H: 15.5 ✘ | – |
| 9 | I (11) | H: 11+3=14 < 15 ✔ | H 14 |
| 10 | H (14) | destination finalised → stop | – |

Following prev[] back from H gives H←I←E←C←F←A, so the route is **A → F → C → E → I → H, total 2.5 + 3.0 + 3.5 + 2.0 + 3.0 = 14.0 km**.

The route with the **fewest roads** is A → B → D → H (3 roads), but its length is 4 + 2 + 9 = **15.0 km**. Fewer edges does not mean a smaller total weight, which is why a weighted shortest-path algorithm is needed. The application shows exactly this table under *Dijkstra step by step*, and the unit test `test_hand_calculated_route_A_to_H` checks it.

## 8. Time and space complexity

The implementation uses an adjacency list and a binary min-heap with lazy deletion.

- Each vertex is finalised once. Each edge is relaxed at most once per direction, which can cause at most one heap push. Heap operations cost O(log V).
- **Time: O((V + E) log V). Space: O(V + E).**
- With a simple array scan for the minimum instead of a heap, the time would be O(V² + E).
- Building the adjacency matrix for display takes O(V²) space, which is why the algorithm itself uses the list.

## 9. Database design and API

Database tables are defined with SQLAlchemy (`backend/api/db/models.py`), so the same code runs on SQLite, PostgreSQL or MySQL:

```sql
locations(id TEXT PK, name TEXT NOT NULL, type TEXT NOT NULL, x REAL, y REAL)
roads(id INTEGER PK, from_location_id FK→locations ON DELETE CASCADE,
      to_location_id FK→locations ON DELETE CASCADE, distance_km REAL NOT NULL,
      is_bidirectional BOOLEAN NOT NULL,
      CHECK (distance_km >= 0), CHECK (from_location_id <> to_location_id))
```

Each road is stored once. `is_bidirectional` decides whether it goes into one adjacency list or both. Duplicate roads are rejected with 409. The only parallel roads allowed are two one-way roads in opposite directions. Foreign keys are enforced on SQLite with `PRAGMA foreign_keys=ON`.

The endpoints are listed in the README. The main one is `POST /api/routes/shortest`.

## 10. UI screenshots and route example

*(Insert screenshots: (1) Route Finder with A → H highlighted, (2) step 4 of the trace, (3) the A → K "no route" message, (4) the Graph Theory tab.)*

## 11. Test cases and results

See [test-cases.md](test-cases.md): 33 automated tests, all passing. They cover all ten cases required by the brief, the hand calculation above, graph properties and every API error path.

## 12. Limitations and future scope

**Limitations:** the weights are static distances. There is no traffic, closures or time of day, the data is fictional, and the management API has no authentication.

**Future scope:** travel-time weights, A* search with a distance heuristic, k-shortest alternative routes, real map data (OpenStreetMap), and Bellman-Ford for comparison on graphs with negative edges.

## 13. Conclusion

The project applies the core Graph Theory ideas of the syllabus: graph representation, directed and undirected edges, weights, paths, cycles, connectivity and shortest-path trees. It does this through a working, tested implementation of Dijkstra's algorithm, and the step-by-step visualisation shows the algorithm's behaviour on a concrete example that matches a hand calculation.

## References

1. E. W. Dijkstra, "A note on two problems in connexion with graphs," *Numerische Mathematik*, 1, 269–271, 1959.
2. T. H. Cormen, C. E. Leiserson, R. L. Rivest, C. Stein, *Introduction to Algorithms*, 4th ed., MIT Press, ch. 22.
3. K. H. Rosen, *Discrete Mathematics and Its Applications*, McGraw-Hill, chapter on Graphs.

---

## Viva quick answers

- **Why is the network a graph?** Locations are discrete objects (vertices) and roads are pairwise connections between them (edges).
- **Directed vs undirected?** A one-way road B→D can only be travelled from B to D. That is why B→D is 2 km but D→B is 11 km.
- **Why non-negative weights?** Once a vertex is extracted, Dijkstra assumes its distance can't improve. A negative edge could break that assumption.
- **Why can fewer edges be longer?** The total is a sum of weights, not a count of edges. A→B→D→H has 3 roads but is 15 km, while A→F→C→E→I→H has 5 roads and is 14 km.
- **How is the path rebuilt?** By following prev[] back from t to s and then reversing the list.
- **What if no path exists?** dist[t] stays ∞ and the API returns `found: false` with a message.
- **Complexity?** O((V+E) log V) time and O(V+E) space with a binary heap.
