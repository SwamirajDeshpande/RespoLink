# Algorithm explanation: Graph Theory and Dijkstra in ResponLink

This document explains the routing and matching logic exactly as it is implemented. Every statement points to the source file it describes. All numbers about the Pune road graph come from `data/road-network/pune-vit.json` (its `meta` block) and from `docs/performance-results.md`.

> **Honesty note.** ResponLink is an academic prototype. The road graph is real (OpenStreetMap). **Traffic is simulated.** No live traffic feed is used by the router. All demo provider organisations are fictional.

| Concern | Source file |
|---|---|
| Graph, edge weights, Dijkstra, path reconstruction | `backend/src/algorithms/dijkstra.ts` |
| Binary min-heap (priority queue) | `backend/src/algorithms/minHeap.ts` |
| Strongly connected components (Kosaraju) | `backend/src/algorithms/scc.ts` |
| Haversine distance, projection onto polylines | `backend/src/algorithms/geo.ts` |
| Graph loading, nearest-node lookup, route assembly | `backend/src/services/routingEngine.ts` |
| Traffic snapshots | `backend/src/services/trafficService.ts`, `backend/src/integrations/traffic/simulatedTraffic.ts` |
| Optional external ETA (comparison only) | `backend/src/integrations/traffic/mapboxComparison.ts` |
| Building the graph from OpenStreetMap | `backend/scripts/import-osm.ts` |
| Provider filtering and ranking | `backend/src/modules/matching/matching.ts`, `matchingService.ts` |
| Live tracking, deviation and arrival | `backend/src/modules/tracking/trackingService.ts`, `backend/src/config.ts` |

---

## 1. The road network as a graph

### 1.1 Definition

The road network is modelled as a **directed weighted graph**

  G = (V, E, w)

- **V** (vertices) are road intersections, junctions and the end points of roads.
- **E** (edges) are road segments between consecutive junctions. Each segment is stored as one or two **directed arcs**. A two-way road {u, v} becomes the arcs (u, v) and (v, u). A one-way road becomes only (u, v).
- **w : E → ℝ≥0** gives every arc a finite, non-negative cost. By default the cost is travel time in seconds. Distance in metres can be used instead (section 4.5).

The graph is stored as an **adjacency list** (`WeightedGraph` in `dijkstra.ts`): `Map<NodeId, Arc[]>`. A second map, `arcsByEdge`, links each road id to its one or two arcs, so a traffic update can change both directions of a road at once.

Each `Arc` stores `edgeId`, `from`, `to`, `distanceM`, `speedKmph`, `trafficFactor`, the cached `travelTimeS` and `reversed` (true when the arc runs against the stored direction of a two-way road). Road name, class and the full OSM geometry are kept beside the graph in `RoutingEngine.edges` and are only used for drawing and labelling. The algorithm never reads them.

### 1.2 Building G from OpenStreetMap

`backend/scripts/import-osm.ts` (run with `npm run import:osm`) does the following:

1. It downloads drivable `highway=*` ways inside a bounding box from the Overpass API. The road classes are motorway, trunk, primary, secondary, tertiary, unclassified, residential and living_street, plus their `_link` variants. Ways tagged `access=private|no` or `motor_vehicle=private|no` are skipped.
2. It counts how often each OSM node is used. A node becomes a **vertex** if two or more ways share it (a junction) or if it is the end of a way.
3. It splits every way into **edges** between consecutive vertices. It keeps the full intermediate geometry so the map can draw the real road shape. The edge length is the sum of haversine distances along that geometry. Self-loops and pieces shorter than 0.5 m are dropped.
4. It keeps only the **largest weakly connected component**. Isolated fragments of the extract are discarded.
5. It writes `data/road-network/<name>.json` with nodes, edges and a `meta` block (source, ODbL licence, attribution, OSM timestamp, extraction time, speed model, counts).

### 1.3 The actual Pune graph

| Property | Value | Source |
|---|---|---|
| Name | `pune-vit` | `meta.name` |
| Bounding box (S, W, N, E) | 18.420, 73.815, 18.530, 73.920 (about 12.2 km × 11.1 km, roughly centred on VIT Pune, Bibwewadi, 18.4638, 73.8682) | `meta.bbox` |
| OSM data timestamp | 2026-12-19T11:50:35Z | `meta.osmTimestamp` |
| Extracted | 2026-12-19T11:52:19Z | `meta.extractedAt` |
| \|V\| junctions | **20,710** | `meta.counts.nodes` |
| \|E\| road segments | **25,339** | `meta.counts.edges` |
| One-way segments | 3,805 | count of `oneway = 1` in the file |
| Directed arcs | **46,873** = 2 × 25,339 − 3,805 | `docs/performance-results.md` |
| Weakly connected components dropped on import | 85 | `meta.counts.droppedComponents` |
| Largest strongly connected component | **20,585** nodes (99.4 % of V) | `docs/performance-results.md` |
| Licence | ODbL 1.0, © OpenStreetMap contributors | `meta.license`, `meta.attribution` |

Edges by OSM road class: residential 18,787; tertiary 2,961; primary 1,053; secondary 938; trunk 813; living_street 591; unclassified 71; trunk_link 50; primary_link 34; tertiary_link 24; secondary_link 17.

The graph is **sparse**. The average out-degree is 46,873 / 20,710 ≈ 2.26 arcs per node, which is typical of road networks. This is why a binary-heap Dijkstra is a good fit (section 4.4).

### 1.4 One-way roads

`onewayOf()` in `import-osm.ts` reads the OSM tags:

- `oneway=yes|true|1` gives a forward arc only.
- `oneway=-1|reverse` gives a backward arc only. The node list is reversed, so the stored edge still points in the legal direction of travel.
- `oneway=no` gives a two-way road.
- If there is no tag, `junction=roundabout|circular` and `highway=motorway` are treated as one-way. Everything else is two-way.

Inside the graph, `addEdge({ …, bidirectional: !oneway })` stores one arc for a one-way road and two arcs for a two-way road (`dijkstra.ts`, lines 139–165).

---

## 2. The edge weight

### 2.1 Formula

For every arc e:

```
                       distance(e) [m]
travelTime(e) [s] = ---------------------------------------------
                     ( speed(e) [km/h] / 3.6 ) × trafficFactor(e)
```

This is `computeTravelTimeSeconds()` in `dijkstra.ts`. Dividing km/h by 3.6 converts it to m/s, so the result is in seconds. In words: **w = distance / (speed × trafficFactor)**.

- `trafficFactor` multiplies the speed. A value of 1 means free flow. A value of 0.5 means traffic halves the speed, which doubles the travel time.
- `MAX_TRAFFIC_FACTOR = 1.5` is the upper bound the graph accepts. The simulator only produces values in [0.15, 1] (section 7).

### 2.2 Free-flow speed

`parseSpeed()` in `import-osm.ts` sets the free-flow speed:

1. If the OSM `maxspeed` tag is a plain number (optionally in `mph`), it is used. It is capped at the class default plus 20 km/h, because a posted limit is an upper bound and urban free-flow speed is usually lower.
2. Otherwise the speed is the **road-class default** below.

| Road class | Default (km/h) | Road class | Default (km/h) |
|---|---|---|---|
| motorway | 60 | motorway_link | 40 |
| trunk | 45 | trunk_link | 35 |
| primary | 40 | primary_link | 30 |
| secondary | 35 | secondary_link | 28 |
| tertiary | 30 | tertiary_link | 25 |
| unclassified | 25 | residential | 20 |
| living_street | 10 | anything else | 25 |

These values are modelling assumptions for urban free flow. They were not measured. In the Pune extract, 18,675 of 25,339 edges use 20 km/h, which is the residential default.

### 2.3 Why weights must be non-negative, and how this is enforced

Dijkstra's correctness depends on one invariant. When a node u is removed from the priority queue with distance d(u), no later path can reach u more cheaply. Any such path would have to leave the set of settled nodes through a node whose tentative distance is already ≥ d(u), and then add arcs of cost ≥ 0. A **negative** arc breaks this argument: a path discovered later could lower d(u) after u has been finalised. An infinite or `NaN` weight would make the comparisons `candidate < current` meaningless. ResponLink therefore guarantees that every weight is **finite and ≥ 0**, at three points:

1. **On insertion.** `computeTravelTimeSeconds()` throws `InvalidWeightError` if the distance is not finite or is negative, if the speed is not finite or is ≤ 0, or if the traffic factor is not finite, is ≤ 0 or is > 1.5. `addEdge()` calls it before storing an arc. It also rejects unknown endpoints (`UnknownNodeError`) and duplicate edge ids (`GraphError`).
2. **On traffic update.** `setTrafficFactor()` recomputes the weight through the same validated function. An invalid factor such as −1 throws, and the graph is left unchanged.
3. **While running.** Inside the relaxation loop, `dijkstra()` checks `!(w >= 0) || !Number.isFinite(w)` again and throws if it fails. This guards against a graph that has been mutated after validation.

A zero distance gives a zero weight, which is allowed. Zero-length edges are already filtered out by the importer (< 0.5 m).

---

## 3. The priority queue: a binary min-heap

`MinHeap<T>` (`minHeap.ts`) is an array-backed binary heap. The children of index i are at 2i+1 and 2i+2, and its parent is at ⌊(i−1)/2⌋.

| Operation | Cost |
|---|---|
| `push(value, priority)` | append, then sift up: O(log n) |
| `pop()` | move the last item to the root, then sift down: O(log n) |
| `peek()`, `size`, `isEmpty()` | O(1) |

Each entry also carries an increasing sequence number `seq`. When two priorities are equal, the entry pushed first is popped first (FIFO). This makes tie-breaking between equal-cost routes **deterministic**: the same graph and query always return the same path.

### Lazy deletion instead of decrease-key

The textbook algorithm uses a *decrease-key* operation when a shorter path to v is found. ResponLink uses **lazy deletion** instead. It pushes a new entry `(v, newDistance)` and leaves the old one in the heap. When an entry is popped for a node that is already settled, it is **stale** and is skipped (`if (settled.has(u)) continue;`). This keeps the heap simple, because no position index is needed. The heap can hold up to one entry per successful relaxation, so its size is O(E) instead of O(V). The asymptotic bound is unchanged (section 4.4).

---

## 4. Dijkstra's algorithm

### 4.1 Pseudocode (matches `dijkstra()` in `dijkstra.ts`)

```
DIJKSTRA(G, s, target = none, metric = time)
  if s ∉ V or (target ≠ none and target ∉ V): throw UnknownNodeError
  dist[s] ← 0                      // every other dist is ∞ (absent from the map)
  prev    ← empty map              // v → arc used to reach v
  settled ← ∅
  H ← empty min-heap; H.push(s, 0)
  while H not empty:
      (u, d_u) ← H.pop()
      if u ∈ settled: continue     // stale entry (lazy deletion)
      settled ← settled ∪ {u}
      if u = target: break         // target finalised: d_u is optimal
      for each arc a = (u, v) in G.adj[u]:
          w ← weight(a, metric)    // travelTimeS or distanceM
          if w < 0 or w is not finite: throw InvalidWeightError
          if v ∈ settled: continue
          if dist[v] undefined or d_u + w < dist[v]:
              dist[v] ← d_u + w
              prev[v] ← a
              H.push(v, dist[v])
  return dist, prev, |settled|, relaxations
```

This follows the nine steps required by the specification (section 5.C): source distance 0, others ∞, a min-priority queue, selection of the smallest unsettled node, relaxation, predecessor update, early stop at the destination (or when the queue empties), path reconstruction, and the returned nodes, distance and time.

### 4.2 Path reconstruction

`reconstructPath(result, target)` follows the predecessor arcs backwards from the target until it reaches the source, then reverses the list:

```
RECONSTRUCT(prev, s, t)
  if t = s: return []                  // empty path, cost 0
  if t has no predecessor: return null // unreachable
  path ← []; x ← t
  while x ≠ s:
      a ← prev[x]; append a to path; x ← a.from
  return reverse(path)
```

`shortestPath()` wraps both steps. It returns `found`, the ordered node list `[s, a₁.to, a₂.to, …]`, the ordered arcs, `totalDistanceM` (the sum of arc distances), `totalTimeS` (the sum of arc travel times) and `settledCount`. An unreachable target gives `found: false` with empty arrays, not an exception. Unknown node ids do throw.

Because `prev` stores the **arc** rather than just the predecessor node, two roads between the same pair of junctions stay distinct. The route also keeps the correct geometry direction (the `reversed` flag).

### 4.3 The two metrics

`metric` selects which arc field Dijkstra minimises (`arcWeight()`):

- `'time'` (the default) minimises the sum of `travelTimeS`. This is the fastest route under the current traffic snapshot.
- `'distance'` minimises the sum of `distanceM`. This is the shortest road route.

Whichever metric is minimised, `shortestPath()` reports **both** totals along the chosen path. A shortest-distance route therefore still shows its travel time, and the reverse. `POST /api/routes/compare` returns both routes and the straight-line distance for the same trip.

### 4.4 Complexity

Let n = |V| and m = |E| (directed arcs).

- Each node is settled at most once. Its outgoing arcs are scanned once at that moment, so there are at most m relaxations in total.
- Each successful relaxation pushes one heap entry, so there are at most m + 1 pushes and the same number of pops. The heap holds at most m + 1 entries, and each push or pop costs O(log m).
- Because m ≤ n², log m ≤ 2 log n, so O(log m) = O(log n).

**Time: O((V + E) log V). Space: O(V + E)**, made up of the adjacency list O(V + E), the `dist`, `prev` and `settled` maps O(V), and the lazy-deletion heap O(E).

With the **early exit** at the target, a point-to-point query usually settles only part of the graph. In the benchmark, a mean of 10,590 of 20,710 nodes were settled (`docs/performance-results.md`, section 1).

Measured times (Intel i7-6700T, Node v24.16.0, from `docs/performance-results.md`):

| Query | Runs | Mean | Median | p95 |
|---|---|---|---|---|
| Point-to-point with early exit | 500 | 11.86 ms | 11.45 ms | 23.12 ms |
| Full single-source (all nodes settled) | 100 | 23.61 ms | 22.90 ms | 32.85 ms |

### 4.5 Correctness evidence

Besides the hand-made cases, the test `matches brute-force shortest distances on a random graph` (`backend/tests/dijkstra.test.ts`) compares Dijkstra against an independent brute-force computation on a randomly generated graph.

---

## 5. Worked example

This example is the test `distinguishes shortest-time from shortest-distance routes` in `backend/tests/dijkstra.test.ts`.

```
           1000 m @ 60 km/h (60 s)        1000 m @ 60 km/h (60 s)
     S ─────────────────────────── X ─────────────────────────── T
     │                                                           │
     └──────────────────── 1000 m @ 10 km/h (360 s) ─────────────┘
```

All three roads are two-way. They are inserted in the order e0 = S–T, e1 = S–X, e2 = X–T, so `adj[S] = [S→T, S→X]` and `adj[X] = [X→S, X→T]`. The weights are 1000 / (10/3.6) = 360 s for S–T and 1000 / (60/3.6) = 60 s each for S–X and X–T.

**Metric = time, source S, target T**

| Step | Pop | Action | dist after | Heap after |
|---|---|---|---|---|
| 0 | – | init | S=0 | (S,0) |
| 1 | (S,0) | settle S; relax S→T: 0+360 → T=360; relax S→X: 0+60 → X=60 | S=0, T=360, X=60 | (X,60), (T,360) |
| 2 | (X,60) | settle X; X→S skipped (S settled); relax X→T: 60+60=120 < 360 → T=120, prev[T]=X→T | T=120 | (T,120), (T,360) |
| 3 | (T,120) | settle T = target, **stop** | | (T,360) is left as a stale entry |

Reconstruction: prev[T] = X→T, prev[X] = S→X, which gives **S → X → T**, 120 s, 2,000 m. Three relaxations were made. The stale entry (T, 360) shows lazy deletion at work: it was never decreased, it was simply never used.

**Metric = distance, same graph**

S→T and S→X both cost 1000 m, so the heap holds (T,1000,seq 1) and (X,1000,seq 2). FIFO tie-breaking pops T first, and it is the target. The result is **S → T**, 1,000 m, but it takes **360 s**. The shortest road is three times slower than the fastest one. This is the basic reason ResponLink ranks providers by time and not by distance.

**Traffic update** (test `reroutes when traffic factors change edge weights`): S–M–T is 2 × 1000 m and S–N–T is 2 × 1100 m, all at 36 km/h (10 m/s). With free flow, S–M–T costs 200 s and S–N–T costs 220 s, so S–M–T wins. After `setTrafficFactor('e0', 0.3)` on S–M, that road costs 1000 / (10 × 0.3) ≈ 333.3 s, so S–M–T costs ≈ 433.3 s. Dijkstra now returns **S–N–T at 220 s**. A factor of −1 is rejected with `InvalidWeightError`.

---

## 6. From coordinates to a route (`routingEngine.ts`)

The pure algorithm works on node ids. `RoutingEngine` connects it to latitude and longitude.

### 6.1 Loading

`load(db)` reads the `road_nodes` and `road_edges` tables (imported from the JSON file on first boot by `importRoadNetworkFile()`) into a new `WeightedGraph`, builds the spatial grid, and computes the largest SCC.

### 6.2 Largest-SCC snapping (Kosaraju)

The importer keeps the largest **weakly** connected component. With one-way streets, that is not enough. Some junctions can be entered but not left, for example the end of a one-way dead end, and some can be left but not entered. If a user or a vehicle were snapped to such a junction, Dijkstra could correctly report "unreachable" even though the two points are only a few hundred metres apart.

`largestStronglyConnectedComponent()` (`scc.ts`) runs **Kosaraju's algorithm** iteratively, so a city-sized graph does not overflow the call stack:

1. A DFS on G records nodes in order of finishing time.
2. A DFS on the reversed graph Gᵀ is run in decreasing finish order. Each DFS tree is one SCC.
3. The largest SCC is returned. It costs O(V + E) time and space.

By definition, every node in an SCC can reach every other node in it by a directed path. Snapping both endpoints into the same SCC therefore **guarantees a route exists**. In Pune, 20,585 of 20,710 nodes (99.4 %) are snapping targets. The other 125 stay in the graph and can still be passed through.

Effect: before SCC snapping was added, random node pairs drawn from the whole graph included one-way dead ends, and **5 of 500** pairs were unreachable. With snapping, the current benchmark reports **0 of 500** unreachable (`docs/performance-results.md`, section 1). Note that the current benchmark draws its pairs from the SCC itself (`backend/scripts/benchmark.ts`, `nodeIds = [...routingEngine.routable]`), so 0/500 is what the SCC guarantees, not an independent measurement. The "5/500 before" figure comes from an earlier benchmark run and is not recorded in the current `performance-results.md`.

### 6.3 Nearest node: a uniform grid index

A naïve nearest-node search scans all 20,710 nodes. Instead, `addNode()` puts every node into a grid cell of `CELL_DEG = 0.004°`. That is about 445 m north–south, and about 420 m east–west at Pune's latitude. `nearestNode(p)`:

1. starts at p's cell and searches outward in square **rings** (ring 0, then 1, then 2, …, up to 12, about 5 km);
2. considers only nodes in the largest SCC;
3. **stops early** once the best distance found is less than `ring × cell width`. Any node in a farther ring must be at least that far away. The east–west cell width (scaled by cos latitude) is used as the conservative bound.

If no SCC node lies within 12 rings, `nearestNode` returns `null` and the route is reported as not found.

### 6.4 Coverage check

`isInsideNetwork(p)` accepts a point inside the graph's bounding box plus a margin of 0.01° (about 1.1 km). `assertInsideNetwork()` in `matchingService.ts` returns **HTTP 422 `OUTSIDE_COVERAGE`** for any other point. Matching, `/api/routes/shortest` and `/api/routes/compare` all apply this check.

### 6.5 Assembling the route, including off-network access legs

`route(from, to, metric)`:

1. snaps `from` to node a and `to` to node b (section 6.3);
2. runs `shortestPath(graph, a, b, metric)`;
3. adds two **access legs**: from the real `from` point to a, and from b to the real `to` point. They are straight-line (haversine) distances, travelled at `OFF_NETWORK_SPEED_KMPH`, which is **12 km/h** by default (`config.dispatch.offNetworkSpeedKmph`). This accounts for the short walk or drive between a building and the nearest modelled junction;
4. builds the **geometry** from the real OSM shape of every arc, reversed when the arc runs against the stored direction. Each arc's distance and time are spread over its shape points in proportion to segment length. This produces the arrays `cumDistanceM[]` and `cumTimeS[]`, which tracking uses later;
5. returns `distanceM` and `durationS` (road plus access legs), `roadDistanceM` and `roadDurationS` (road only), `access.startM` and `access.endM`, the node and settled counts, `computeMs`, the up to six main road names (`via`), and the **`trafficSnapshotId`** in force.

---

## 7. Traffic model: simulated, deterministic and recorded

### 7.1 What is simulated

`simulatedTraffic.ts` produces a **speed factor f(e) ∈ [0.15, 1]** for every road edge from a small set of parameters (preset, seed, jitter, hotspots):

```
f(e) = classBase(preset, roadClass(e))
     × (1 − jitter × h(seed, e.id))
     × Π over hotspots H containing e: (1 − (1 − H.factor) × (0.4 + 0.6 × strength))
f(e) = clamp(round(f, 3 d.p.), 0.15, 1)
```

- `h` is the **FNV-1a hash** of `(seed, edgeId)` mapped to [0, 1). The same parameters therefore always give the same factors. Snapshots are **deterministic and reproducible**, not random noise.
- The **presets** set a base factor for major roads (motorway, trunk, primary, secondary and their links) and for minor roads:

  | Preset | Major | Minor | Jitter |
  |---|---|---|---|
  | FREE_FLOW | 1.00 | 1.00 | 0.0 |
  | LIGHT | 0.90 | 0.95 | 0.1 |
  | MODERATE | 0.70 | 0.85 | 0.2 |
  | PEAK | 0.45 | 0.70 | 0.3 |

  `TIME_OF_DAY` chooses a preset from the server clock: PEAK for 08:00–11:00 and 17:00–21:00, MODERATE for the rest of 07:00–22:00, and LIGHT otherwise.
- **Hotspots** (an admin-placed circle with a radius and a factor) slow edges whose midpoint lies inside the circle. The effect is strongest at the centre (`strength = 1 − d / radius`) and fades linearly towards the edge.
- Only edges with f < 1 are stored. Edges that are not listed are treated as free flow.

### 7.2 Snapshots and recording

`createTrafficSnapshot()` (`trafficService.ts`):

1. deactivates the previous snapshot and inserts a new row in `traffic_snapshots` (`source` = `SIMULATED` or `FREE_FLOW`, a label such as "Simulated peak traffic", and the parameters as JSON), all in one transaction;
2. generates the factors and calls `routingEngine.applyTrafficFactors(id, factors)`. That calls `graph.setTrafficFactor()` on **every** edge, so each weight is re-validated and unlisted edges go back to 1. The factor applies to both directions of a two-way road;
3. writes an audit entry, pushes `traffic:updated` to admins, and emits the domain event `traffic:changed`.

Every route result carries the `trafficSnapshotId` that was active when it was computed. That id is stored in `route_calculations.traffic_snapshot_id` (see `recordRoute()` in `trackingService.ts`) and in `emergency_requests.traffic_snapshot_id`. Any ETA can therefore be traced back to the exact, reproducible weight set that produced it. On startup, `loadActiveTraffic()` regenerates the factors from the stored parameters of the active snapshot.

`TRAFFIC_MODE=none` (the default when `APP_MODE=real`) keeps every factor at 1. `trafficStatus()` (returned by `GET /api/meta/config`, `GET /api/admin/traffic` and `POST /api/routes/compare`) carries the note *"Traffic speeds are SIMULATED for demonstration. They are not live traffic measurements."* whenever simulated mode is on.

### 7.3 Re-routing when traffic changes

`trackingService.ts` subscribes to `traffic:changed`, which triggers `recalculateAll('TRAFFIC_UPDATE')`. For every active tracking session, it re-runs Dijkstra from the vehicle's **current** position to its target with the new weights, records the new route calculation with trigger `TRAFFIC_UPDATE`, restarts any running simulation from the new route, and pushes a `tracking:update` to the request room and to the provider organisation. (Requests that are still waiting in `OFFERED` keep the ETAs computed when they were created. See `docs/project-limitations.md`.)

---

## 8. Why an external API is never the router

The specification requires Dijkstra to be implemented independently and never "silently delegated to a third-party routing API" (spec section 5). ResponLink follows that rule:

- **All** routes are computed by `dijkstra.ts` on the OSM graph. This covers provider ranking, the hospital leg, tracking, re-routing and the comparison endpoint.
- `mapboxComparison.ts` can call the Mapbox Directions API with the `driving-traffic` profile, **only** when `MAPBOX_TOKEN` is set on the server. The token never reaches the browser. Mapbox returns a whole route and its duration, **not per-segment speeds that map onto our OSM edge ids**, so its traffic data cannot honestly become our edge weights. Its result (`provider`, `profile`, `durationS`, `distanceM`, `fetchedAt`) is returned **separately** as `externalComparison` by `POST /api/routes/compare`. It is labelled with its source and timestamp and is never fed into the graph.
- Without a token, `fetchExternalEta()` returns `null` and the platform works entirely offline, apart from map tiles and the optional address search.
- Whether Mapbox actually has live traffic coverage for Pune was **not verified** (see `docs/research/existing-solutions-comparison.md`).

---

## 9. Provider ranking (`matching.ts`, `matchingService.ts`)

`matchProviders()` runs three stages: **filter → route → rank**.

### 9.1 Candidate loading

- For **UNIT** categories such as MEDICAL, AMBULANCE, FIRE, POLICE and ROADSIDE, `loadUnitCandidates()` loads units of that category whose organisation is `VERIFIED`. Verification is enforced in the SQL itself. Each unit's current position, status, capabilities, organisation availability, service areas and a "busy" flag (it already holds an `ACTIVE` assignment) are attached.
- For **FACILITY** categories, `loadFacilityCandidates()` loads facilities of verified organisations that offer the category, with their declared specialties, resources (each with its own status), emergency-department flag and `updatedAt` timestamp.

### 9.2 Eligibility filters (`eligibilityReasons`)

A candidate is **excluded** with human-readable reasons if any of these holds:

1. the organisation is not verified;
2. the organisation's availability is not `AVAILABLE` (it is BUSY, UNAVAILABLE or OFFLINE);
3. for a unit: its status is not `AVAILABLE`, or it is already assigned to another emergency;
4. for a facility: its status is not `OPEN`;
5. it is missing any required capability (capabilities and specialties together are checked);
6. it lacks a required specialty;
7. for hospital-type facility categories: it has no emergency department;
8. a required resource is not listed, or is reported `UNAVAILABLE`;
9. the organisation has service areas and none of them contains the incident (haversine distance to the centre ≤ radius).

Eligible candidates are then **routed** with Dijkstra on the time metric. For a unit, the route runs from the unit to the incident. For a facility, it runs from the person to the facility. A candidate with no drivable route is excluded with the reason "No drivable road route found".

### 9.3 Ranking and tie-break (`compareRanked`)

Candidates are sorted by:

1. **estimated travel time ascending**, where two ETAs that differ by less than 1 s count as tied; then
2. **road distance ascending**, where distances that differ by less than 1 m count as tied; then
3. **more matched capabilities first**; then
4. the **candidate key** (`unit:12`, `facility:4`) as a stable final tie-break.

The top candidate is marked `recommended`.

### 9.4 Recommendation reason text

The top candidate receives a sentence such as:

> Recommended because it is available, supports ALS and has the lowest estimated road travel time (6 min, 2.6 km).

If the **straight-line-nearest** candidate (eligible or not) is not the recommendation, the reason explains why:

- "… *X* is closer in a straight line but its road route is slower (11 min)." or
- "… *X* is closer in a straight line but was not eligible: unit is dispatched."

Every other ranked candidate gets "Estimated *n* min slower than the recommended option." The response also lists every excluded candidate with its reasons, and every result carries `etaSeconds`, `distanceM`, `straightLineM`, `trafficSnapshotId`, `updatedAt` and `isDemo`.

### 9.5 Offers in ranked order

`createRequest()` stores the top `MAX_OFFER_ROUNDS` candidates (default 5). A preferred provider chosen by the user is moved to the front. `offerNext()` offers the request to **one provider at a time**, re-checking that each one is still eligible. If an offer is rejected or not answered within `OFFER_TIMEOUT_SECONDS` (default 60 s), the next candidate is tried. When the list runs out, the request becomes `NO_PROVIDER` and the user is told to call the emergency number.

---

## 10. Hospital destination: a separate decision

The specification (section 5.F) separates the ambulance leg from the hospital leg. In ResponLink:

- **Leg 1** (unit → incident) is decided by the provider ranking above.
- **Leg 2** (incident → hospital) is decided by `rankDestinationHospitals(incident, specialty)` when the provider **accepts** an ambulance-type request (`category.needsDestination`). If no destination was chosen then, it runs again when the status changes to `TRANSPORTING`. It uses the same `evaluateCandidates()` with these requirements:
  - candidates are facilities of **verified** organisations offering the `HOSPITAL` service;
  - the organisation is AVAILABLE and the facility is OPEN;
  - the facility has an **emergency department**;
  - the request's **required specialty** is listed, if the request has one;
  - the incident lies inside the hospital organisation's service area, if it has one;
  - candidates are ranked by **Dijkstra travel time from the incident**, not by straight-line distance.
- The chosen facility and its reason text are stored in `service_assignments.destination_facility_id` and `destination_reason`. The planned route is recorded as `INCIDENT_TO_HOSPITAL_PLAN`. When the status becomes `TRANSPORTING`, tracking switches to phase `TO_DESTINATION` and routes to the hospital.
- **No bed counts are invented.** Facilities expose only provider-declared specialties and resources, each with a status (AVAILABLE, LIMITED, UNAVAILABLE or UNKNOWN) and an `updatedAt` timestamp. The current leg-2 call does **not** pass a required resource, so a resource marked UNAVAILABLE does not by itself exclude a hospital from the destination ranking. The resource filter exists in `matching.ts` and is unit-tested, but no API path supplies a resource requirement yet (see `docs/project-limitations.md`).

---

## 11. Live tracking (`trackingService.ts`)

When a unit's assignment is accepted, `startTracking()` computes the route from the unit to the incident (or to the hospital in the `TO_DESTINATION` phase) and keeps an in-memory **session**.

### 11.1 Projection onto the route

Each location fix comes from browser GPS, the server simulator (`SIMULATED`) or manual placement. `handleLocation()` stores the fix in `vehicle_locations`, then **projects** it onto the route polyline:

- `remainingFrom()` finds the closest point on the route. It searches forward from the last matched segment (`lastIndex − 2` onward) so that a route that doubles back does not make the marker jump. It uses a local equirectangular projection, clamped to each segment, and a haversine distance.
- The distance already travelled along the route is `cumDistanceM[i] + t × segment length`. Interpolating `cumTimeS` the same way gives the elapsed modelled time.
- **ETA = route durationS − elapsed time**, and **remaining distance = route distanceM − distance travelled** (both are ≥ 0). The remaining geometry is drawn from the vehicle's position onward.

### 11.2 Deviation re-route

If the perpendicular distance from the fix to the route is greater than **`ROUTE_DEVIATION_THRESHOLD_M` = 60 m** (`config.dispatch.deviationThresholdM`), Dijkstra runs again **from the vehicle's actual position** to the same target. The new route is recorded with trigger `DEVIATION`, and the pushed update has `trigger: 'REROUTED_DEVIATION'`.

### 11.3 Arrival

A unit counts as **arrived** when its straight-line distance to the target is at most **`ARRIVAL_THRESHOLD_M` = 40 m**, or when the remaining route distance is at most 40 m (`config.dispatch.arrivalThresholdM`). This fires once per session. In the `TO_INCIDENT` phase, the request status moves to `ARRIVED` automatically.

The first location update after acceptance also moves the request from `ACCEPTED` to `EN_ROUTE` (domain event `unit:moving`).

### 11.4 Simulated movement (demo mode only)

`startSimulation()` moves the unit along its own Dijkstra route on the server. Each tick (1 s, or 50 ms in tests) advances the modelled time by `tick × speedup`, where the speed-up is clamped to between 0.5× and 30×. It then places the unit at the point the route's `cumTimeS` array gives for that time, so the vehicle moves faster on fast roads and slower in simulated congestion. Each fix goes through `handleLocation()` with the source **`SIMULATED`**, and the payload carries `simulated: true` so the UI can label it. The simulation is refused when `APP_MODE=real` (`ALLOW_VEHICLE_SIMULATION` defaults to false). A real GPS fix from the device stops a running simulation (`unitRoutes.ts`).

### 11.5 What every tracking update contains

`requestId`, `assignmentId`, `phase`, the unit position and its `source`, `etaSeconds`, `remainingDistanceM`, the remaining `routeGeometry`, `routeCalculationId`, `trafficSnapshotId`, `trigger` (ACCEPTED, LOCATION_UPDATE, REROUTED_DEVIATION, TRAFFIC_UPDATE, TRANSPORT_STARTED or SERVER_RESTART), `simulated`, `simulationRunning` and `updatedAt`. The update is sent to the request's private room (the requester) and to the assigned organisation's room.

---

## 12. How the platform maps to Graph Theory

| Graph Theory concept | Where it appears in ResponLink |
|---|---|
| Vertex | Road junction (OSM node shared by ≥ 2 ways, or a way end) |
| Directed arc / edge | Road segment, one per legal direction of travel |
| Edge weight | Travel time = distance / (speed × traffic factor), or distance |
| Directed vs undirected | One-way streets give one arc; two-way streets give two arcs |
| Adjacency list | `WeightedGraph.adjacency` |
| Weakly connected component | Import-time pruning of fragments (`import-osm.ts`) |
| Strongly connected component | Snapping targets that guarantee mutual reachability (`scc.ts`) |
| Single-source shortest path | Dijkstra with a binary heap (`dijkstra.ts`) |
| Shortest-path tree / predecessor map | `prev` map and path reconstruction |
| Re-weighting | Traffic snapshots that change arc weights, followed by recomputation |
| Multi-source comparison | Ranking k providers by their shortest-path cost to one incident |

In the user interface these appear as product language: "estimated arrival", "fastest road route", "recommended because…". The underlying graph details (node counts, settled nodes, snapshot ids) appear mainly in admin views, API responses and this document.
