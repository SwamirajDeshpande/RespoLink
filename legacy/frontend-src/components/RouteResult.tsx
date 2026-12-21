import type { RouteResult as Result } from '../types/graph'
import { km } from '../utils/format'

interface Props {
  result: Result | null
  error: string | null
  loading: boolean
  names: Map<string, string>
}

export default function RouteResult({ result, error, loading, names }: Props) {
  if (error) {
    return (
      <div className="card border-rose-200 bg-rose-50" role="alert">
        <h2 className="card-title text-rose-800">Something went wrong</h2>
        <p className="text-sm text-rose-700">{error}</p>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="card animate-pulse">
        <div className="mb-3 h-4 w-32 rounded bg-slate-200" />
        <div className="h-10 w-48 rounded bg-slate-200" />
      </div>
    )
  }

  if (!result) {
    return (
      <div className="card text-sm text-slate-500">
        <h2 className="card-title">2. Result</h2>
        Choose a start and a destination, then press <b>Find Shortest Route</b>. The backend runs
        Dijkstra's algorithm on the stored graph and returns the route.
      </div>
    )
  }

  if (!result.found) {
    return (
      <div className="card border-amber-200 bg-amber-50" role="status">
        <h2 className="card-title text-amber-900">No route found</h2>
        <p className="text-sm text-amber-800">{result.message}</p>
        <p className="mt-2 text-xs text-amber-700">
          Dijkstra finished with dist({result.destinationId}) = ∞: the destination lies in a different
          connected component (or can only be reached against a one-way road).
        </p>
      </div>
    )
  }

  const roads = result.path.length - 1
  const sum = result.segments.map((s) => km(s.distanceKm)).join(' + ')
  const bfs = result.fewestRoadsRoute
  const bfsSame = bfs && bfs.path.map((p) => p.id).join() === result.path.map((p) => p.id).join()

  return (
    <div className="card">
      <h2 className="card-title">2. Shortest route</h2>

      <div className="flex flex-wrap items-end gap-6">
        <div>
          <p className="label">Total distance</p>
          <p className="text-4xl font-bold text-indigo-700">
            {km(result.totalDistanceKm)} <span className="text-lg font-medium text-slate-500">km</span>
          </p>
        </div>
        <div>
          <p className="label">Roads used</p>
          <p className="text-2xl font-semibold text-slate-800">{roads}</p>
        </div>
        <div>
          <p className="label">Vertices finalised</p>
          <p className="text-2xl font-semibold text-slate-800">{result.visitedOrder.length}</p>
        </div>
      </div>

      <p className="label mt-5">Route (in travel order)</p>
      <ol className="flex flex-wrap items-center gap-1.5">
        {result.path.map((p, i) => (
          <li key={p.id} className="flex items-center gap-1.5">
            <span
              className={`rounded-lg px-2.5 py-1 text-sm font-medium ${
                i === 0
                  ? 'bg-green-100 text-green-800'
                  : i === result.path.length - 1
                    ? 'bg-red-100 text-red-800'
                    : 'bg-indigo-50 text-indigo-800'
              }`}
            >
              <b>{p.id}</b> {p.name}
            </span>
            {i < result.path.length - 1 && <span className="text-slate-400">→</span>}
          </li>
        ))}
      </ol>

      {result.segments.length > 0 && (
        <>
          <table className="table mt-4">
            <thead>
              <tr>
                <th>#</th>
                <th>Road</th>
                <th className="text-right">w(u, v) km</th>
              </tr>
            </thead>
            <tbody>
              {result.segments.map((s, i) => (
                <tr key={`${s.fromId}-${s.toId}`}>
                  <td className="text-slate-400">{i + 1}</td>
                  <td>
                    {names.get(s.fromId)} → {names.get(s.toId)}
                  </td>
                  <td className="text-right font-mono">{km(s.distanceKm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600">
            Check: {sum} = <b className="text-indigo-700">{km(result.totalDistanceKm)} km</b>
          </p>
        </>
      )}

      {bfs && roads > 0 && (
        <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
          <p className="font-semibold">Why not just take the route with the fewest roads?</p>
          <p className="mt-1">
            Fewest roads (BFS, ignores weights):{' '}
            <b>{bfs.path.map((p) => p.id).join(' → ')}</b> — {bfs.roadCount} roads, {km(bfs.totalDistanceKm)} km.
          </p>
          <p className="mt-1">
            {bfsSame
              ? 'Here the fewest-roads route happens to also be the shortest one.'
              : bfs.totalDistanceKm > (result.totalDistanceKm ?? 0)
                ? `Dijkstra's route uses ${roads} roads but is ${km(
                    bfs.totalDistanceKm - (result.totalDistanceKm ?? 0),
                  )} km shorter. Fewer edges ≠ less total weight.`
                : 'Both routes have the same total distance (equal-cost shortest routes).'}
          </p>
        </div>
      )}
    </div>
  )
}
