import { useCallback, useEffect, useState } from 'react'
import GraphTheoryPage from './pages/GraphTheoryPage'
import NetworkManagerPage from './pages/NetworkManagerPage'
import RouteFinderPage, { type RouteState } from './pages/RouteFinderPage'
import { api, errorMessage } from './services/api'
import type { GraphData } from './types/graph'

const TABS = [
  { id: 'route', label: 'Route Finder' },
  { id: 'theory', label: 'Graph Theory' },
  { id: 'manage', label: 'Manage Network' },
] as const
type TabId = (typeof TABS)[number]['id']

const initialRoute: RouteState = {
  sourceId: 'A',
  destinationId: 'H',
  result: null,
  error: null,
  loading: false,
  stepIndex: null,
}

export default function App() {
  const [tab, setTab] = useState<TabId>('route')
  const [graph, setGraph] = useState<GraphData | null>(null)
  const [graphError, setGraphError] = useState<string | null>(null)
  const [route, setRouteState] = useState<RouteState>(initialRoute)

  const setRoute = useCallback((update: Partial<RouteState>) => setRouteState((s) => ({ ...s, ...update })), [])

  const loadGraph = useCallback(async (fresh?: GraphData) => {
    try {
      const data = fresh ?? (await api.getGraph())
      setGraph(data)
      setGraphError(null)
      // The network changed: an old route may no longer be valid.
      const ids = new Set(data.locations.map((l) => l.id))
      setRouteState((s) => ({
        ...s,
        result: null,
        error: null,
        stepIndex: null,
        sourceId: ids.has(s.sourceId) ? s.sourceId : '',
        destinationId: ids.has(s.destinationId) ? s.destinationId : '',
      }))
    } catch (error) {
      setGraphError(errorMessage(error))
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch
    void loadGraph()
  }, [loadGraph])

  async function findRoute() {
    if (!route.sourceId || !route.destinationId) return
    setRoute({ loading: true, error: null, result: null, stepIndex: null })
    try {
      const result = await api.findShortestRoute(route.sourceId, route.destinationId)
      setRoute({ result, loading: false })
    } catch (error) {
      setRoute({ error: errorMessage(error), loading: false })
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <p className="text-xs font-semibold tracking-widest text-indigo-600 uppercase">
            Discrete Mathematics · Graph Theory Mini Project
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Finding the Optimized Path Using Dijkstra's Algorithm
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            A graph-based route optimisation prototype for an emergency ambulance service. The shortest route is
            calculated on the server from a weighted graph G = (V, E).
          </p>
          <nav className="mt-4 flex gap-1 overflow-x-auto" aria-label="Sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition ${
                  tab === t.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {graphError && (
          <div className="card mb-5 border-rose-200 bg-rose-50" role="alert">
            <p className="font-semibold text-rose-800">Could not load the road network</p>
            <p className="mt-1 text-sm text-rose-700">{graphError}</p>
            <button className="btn-secondary mt-3" onClick={() => loadGraph()}>
              Try again
            </button>
          </div>
        )}

        {!graph && !graphError && (
          <div className="flex items-center gap-3 text-slate-500">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
            Loading road network…
          </div>
        )}

        {graph && tab === 'route' && (
          <RouteFinderPage graph={graph} state={route} setState={setRoute} onFindRoute={findRoute} />
        )}
        {graph && tab === 'theory' && <GraphTheoryPage graph={graph} />}
        {graph && tab === 'manage' && <NetworkManagerPage graph={graph} onChanged={loadGraph} />}
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-slate-500 sm:px-6">
        Academic demonstration only. The network is fictional; results ignore live traffic, closures and real
        emergency conditions and must not be used for real dispatch decisions.
      </footer>
    </div>
  )
}
