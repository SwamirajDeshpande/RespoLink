import { useCallback, type ReactNode } from 'react'
import DijkstraTrace from '../components/DijkstraTrace'
import GraphView from '../components/GraphView'
import RouteForm from '../components/RouteForm'
import RouteResult from '../components/RouteResult'
import type { GraphData, RouteResult as Result } from '../types/graph'
import { LOCATION_TYPES, TYPE_COLOR, TYPE_LABEL } from '../utils/format'

export interface RouteState {
  sourceId: string
  destinationId: string
  result: Result | null
  error: string | null
  loading: boolean
  stepIndex: number | null
}

interface Props {
  graph: GraphData
  state: RouteState
  setState: (update: Partial<RouteState>) => void
  onFindRoute: () => void
}

export default function RouteFinderPage({ graph, state, setState, onFindRoute }: Props) {
  const { result } = state
  const names = new Map(graph.locations.map((l) => [l.id, l.name]))
  const showRoute = result?.found && result.sourceId === state.sourceId && result.destinationId === state.destinationId
  const step = showRoute && state.stepIndex !== null ? result.steps[state.stepIndex] : null

  const handleNodeClick = (id: string) => {
    // first click = start, second click = destination, third click starts again
    if (!state.sourceId || (state.sourceId && state.destinationId)) {
      setState({ sourceId: id, destinationId: '', result: null, stepIndex: null })
    } else {
      setState({ destinationId: id })
    }
  }

  const onStepChange = useCallback((stepIndex: number | null) => setState({ stepIndex }), [setState])

  return (
    <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
      <div className="space-y-5">
        <RouteForm
          locations={graph.locations}
          sourceId={state.sourceId}
          destinationId={state.destinationId}
          loading={state.loading}
          onSourceChange={(sourceId) => setState({ sourceId, result: null, stepIndex: null })}
          onDestinationChange={(destinationId) => setState({ destinationId, result: null, stepIndex: null })}
          onSubmit={onFindRoute}
        />
        <div className="card text-sm text-slate-600">
          <h2 className="card-title">How it works</h2>
          <p>
            The road network is a weighted graph <b>G = (V, E)</b>: locations are vertices, roads are edges and
            each road has a non-negative weight <b>w(u, v)</b> = distance in km.
          </p>
          <p className="mt-2">
            <b>Dijkstra's algorithm</b> repeatedly finalises the unvisited vertex with the smallest known
            distance and <i>relaxes</i> its edges: if dist[u] + w(u, v) &lt; dist[v], it updates dist[v]. When the
            destination is finalised, following prev[] backwards gives the shortest route.
          </p>
        </div>
      </div>

      <div className="min-w-0 space-y-5">
        <div className="card p-3 sm:p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-base font-semibold text-slate-900">
              Road network{' '}
              <span className="text-sm font-normal text-slate-500">
                (|V| = {graph.properties.vertexCount}, |E| = {graph.properties.edgeCount})
              </span>
            </h2>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              Fictional demonstration network
            </span>
          </div>
          <div className="rounded-lg bg-slate-50">
            <GraphView
              locations={graph.locations}
              roads={graph.roads}
              sourceId={state.sourceId}
              destinationId={state.destinationId}
              routeRoadIds={new Set(showRoute ? result.segments.map((s) => s.roadId) : [])}
              routeNodeIds={new Set(showRoute ? result.path.map((p) => p.id) : [])}
              step={step}
              onNodeClick={handleNodeClick}
            />
          </div>
          <Legend stepMode={!!step} />
        </div>

        <RouteResult result={result} error={state.error} loading={state.loading} names={names} />

        {showRoute && result.steps.length > 0 && (
          <DijkstraTrace
            result={result}
            locations={graph.locations}
            stepIndex={state.stepIndex}
            onStepChange={onStepChange}
          />
        )}
      </div>
    </div>
  )
}

function Legend({ stepMode }: { stepMode: boolean }) {
  const item = (swatch: ReactNode, label: string) => (
    <span key={label} className="flex items-center gap-1.5">
      {swatch}
      {label}
    </span>
  )
  const line = (color: string, dashed = false) => (
    <span
      className="inline-block w-6 border-t-4"
      style={{ borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }}
    />
  )
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-slate-600">
      {LOCATION_TYPES.map((t) =>
        item(
          <span
            className="inline-block h-3 w-3 rounded-full border-2"
            style={{ background: TYPE_COLOR[t].fill, borderColor: TYPE_COLOR[t].stroke }}
          />,
          TYPE_LABEL[t],
        ),
      )}
      {item(<span className="text-slate-400">→</span>, 'one-way road')}
      {stepMode ? (
        <>
          {item(line('#d97706'), 'relaxed (updated)')}
          {item(line('#d97706', true), 'relaxed (no change)')}
          {item(line('#0ea5e9'), 'shortest-path tree')}
          {item(<span className="inline-block h-3 w-3 rounded-full bg-slate-900" />, 'visited')}
        </>
      ) : (
        item(line('#4f46e5'), 'shortest route')
      )}
    </div>
  )
}
