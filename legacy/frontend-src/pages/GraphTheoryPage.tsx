import type { GraphData } from '../types/graph'
import { km } from '../utils/format'

const PSEUDOCODE = `DIJKSTRA(G, w, s, t)
  for each vertex v in V:
      dist[v] ← ∞ ;  prev[v] ← NIL
  dist[s] ← 0
  Q ← min-priority queue containing (0, s)
  visited ← ∅
  while Q is not empty:
      (d, u) ← EXTRACT-MIN(Q)
      if u ∈ visited: continue          // outdated entry
      visited ← visited ∪ {u}
      if u = t: break                   // destination finalised
      for each edge (u, v) with weight w(u, v):
          if v ∉ visited and dist[u] + w(u, v) < dist[v]:   // relax
              dist[v] ← dist[u] + w(u, v)
              prev[v] ← u
              INSERT(Q, (dist[v], v))
  if dist[t] = ∞: return "no route"
  path ← follow prev[] from t back to s, then reverse
  return path, dist[t]`

const SYLLABUS = [
  ['Graphs, vertices, edges', 'Locations are vertices V, roads are edges E.'],
  ['Directed / undirected graphs', 'Two-way roads are undirected; one-way roads (e.g. B → D) are directed.'],
  ['Graph representation', 'Backend stores an adjacency list; the adjacency matrix is shown below.'],
  ['Degree of a vertex', 'Number of roads at each location (with in/out degree for one-way roads).'],
  ['Paths and cycles', 'A route is a path; A–F–C–A is a cycle, which Dijkstra handles via the visited set.'],
  ['Connected components', 'K and L form a separate component, so no route exists to them from A.'],
  ['Weighted graphs', 'Each road carries a non-negative weight w(u, v) in km.'],
  ['Single-source shortest path', "Dijkstra's algorithm from the chosen source s."],
  ['Trees', 'The prev[] links form a shortest-path tree rooted at s (not a minimum spanning tree).'],
  ['Propositional logic', 'Validation: source exists ∧ destination exists ∧ w(u, v) ≥ 0.'],
  ['Sets & relations', 'V and E are sets; adjacency is a relation on V (symmetric for two-way roads).'],
  ['Functions', 'The API maps a (source, destination) pair to a route or a "no route" result.'],
]

export default function GraphTheoryPage({ graph }: { graph: GraphData }) {
  const { locations, roads, properties: p } = graph
  const degreeSum = Object.values(p.degrees).reduce((sum, d) => sum + d.degree, 0)

  return (
    <div className="space-y-5">
      <div className="card">
        <h2 className="card-title">Mathematical model G = (V, E)</h2>
        <div className="space-y-3 font-mono text-sm leading-relaxed">
          <p>
            <b>V</b> = {'{'} {locations.map((l) => l.id).join(', ')} {'}'}{' '}
            <span className="text-slate-500">|V| = {p.vertexCount}</span>
          </p>
          <p className="break-words">
            <b>E</b> = {'{'}{' '}
            {roads
              .map((r) =>
                r.isBidirectional
                  ? `{${r.fromLocationId},${r.toLocationId}}`
                  : `(${r.fromLocationId}→${r.toLocationId})`,
              )
              .join(', ')}{' '}
            {'}'} <span className="text-slate-500">|E| = {p.edgeCount}</span>
          </p>
          <p className="text-slate-600">
            w : E → ℝ≥0, e.g.{' '}
            {roads
              .slice(0, 3)
              .map((r) => `w(${r.fromLocationId},${r.toLocationId}) = ${km(r.distanceKm)}`)
              .join(', ')}
            , …
          </p>
          <p className="font-sans text-xs text-slate-500">
            {'{u, v}'} = two-way road (undirected edge), (u → v) = one-way road (directed edge).
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Connected?" value={p.isConnected ? 'Yes' : 'No'} note={`${p.components.length} component(s)`} />
        <Stat label="Contains a cycle?" value={p.hasCycle ? 'Yes' : 'No'} note="in the underlying undirected graph" />
        <Stat label="One-way roads" value={String(p.oneWayCount)} note="directed edges" />
        <Stat label="Handshake lemma" value={`Σ deg = ${degreeSum}`} note={`= 2|E| = ${2 * p.edgeCount}`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card">
          <h2 className="card-title">Connected components</h2>
          <div className="space-y-2">
            {p.components.map((c, i) => (
              <div key={c.join()} className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="mr-1 text-slate-500">C{i + 1}:</span>
                {c.map((id) => (
                  <span key={id} className="rounded bg-slate-100 px-2 py-0.5 font-mono">
                    {id}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Dijkstra can only reach vertices in the source's component; any other destination returns "no route".
          </p>

          <h2 className="card-title mt-6">Degree of each vertex</h2>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Vertex</th>
                  <th className="text-right">deg</th>
                  <th className="text-right">out-deg</th>
                  <th className="text-right">in-deg</th>
                </tr>
              </thead>
              <tbody>
                {locations.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <b>{l.id}</b> <span className="text-slate-500">{l.name}</span>
                    </td>
                    <td className="text-right font-mono">{p.degrees[l.id]?.degree}</td>
                    <td className="text-right font-mono">{p.degrees[l.id]?.outDegree}</td>
                    <td className="text-right font-mono">{p.degrees[l.id]?.inDegree}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Adjacency list (what the algorithm uses)</h2>
          <ul className="space-y-1 font-mono text-sm">
            {locations.map((l) => (
              <li key={l.id}>
                <b>{l.id}</b> →{' '}
                {(p.adjacencyList[l.id] ?? []).length === 0 ? (
                  <span className="text-slate-400">∅</span>
                ) : (
                  (p.adjacencyList[l.id] ?? []).map((n) => `${n.to}(${km(n.weight)})`).join(', ')
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Space O(V + E). A two-way road appears in both lists; the one-way road B → D appears only in B's list.
          </p>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Adjacency matrix (weights in km, · = no direct road)</h2>
        <div className="overflow-x-auto">
          <table className="border-collapse font-mono text-xs">
            <thead>
              <tr>
                <th className="p-1.5" />
                {p.adjacencyMatrix.order.map((id) => (
                  <th key={id} className="bg-slate-50 p-1.5 text-slate-600">
                    {id}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.adjacencyMatrix.order.map((rowId, i) => (
                <tr key={rowId}>
                  <th className="bg-slate-50 p-1.5 text-slate-600">{rowId}</th>
                  {p.adjacencyMatrix.matrix[i].map((w, j) => (
                    <td
                      key={j}
                      className={`border border-slate-100 p-1.5 text-center ${
                        w === null ? 'text-slate-300' : 'bg-indigo-50 font-semibold text-indigo-800'
                      }`}
                    >
                      {w === null ? '·' : km(w)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          The matrix is symmetric except where a road is one-way. It needs O(V²) space, which is why the backend
          uses the adjacency list instead.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card">
          <h2 className="card-title">Pseudocode (as implemented in backend/api/algorithms/dijkstra.py)</h2>
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">
            {PSEUDOCODE}
          </pre>
        </div>
        <div className="card space-y-3 text-sm text-slate-700">
          <h2 className="card-title">Complexity and correctness</h2>
          <p>
            <b>Time:</b> O((V + E) log V) with an adjacency list and a binary min-heap. Each edge causes at most
            one heap insertion (log V) and each vertex is extracted once. A simple array scan instead of a heap
            would give O(V² + E).
          </p>
          <p>
            <b>Space:</b> O(V + E) for the adjacency list, dist[], prev[] and the heap.
          </p>
          <p>
            <b>Why weights must be non-negative:</b> once a vertex is extracted with the smallest distance, no later
            path can be shorter, because every further edge adds ≥ 0. A negative edge could make a later path
            cheaper and break this guarantee, so the API rejects negative weights (Bellman-Ford would be needed
            instead).
          </p>
          <p>
            <b>Shortest-path tree:</b> the prev[] links from all finalised vertices form a tree rooted at the
            source. This is different from a <i>minimum spanning tree</i> (Prim / Kruskal), which minimises the
            total weight of all edges, not the distance from one source.
          </p>
          <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
            <b>Limitation:</b> "shortest" means minimum total distance on this fictional network. It does not
            include live traffic, road closures or real emergency conditions.
          </p>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Syllabus mapping</h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Discrete Mathematics topic</th>
                <th>Where it appears in this project</th>
              </tr>
            </thead>
            <tbody>
              {SYLLABUS.map(([topic, use]) => (
                <tr key={topic}>
                  <td className="font-medium whitespace-nowrap">{topic}</td>
                  <td className="text-slate-600">{use}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card">
      <p className="label">{label}</p>
      <p className="text-2xl font-bold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{note}</p>
    </div>
  )
}
