import type { Location } from '../types/graph'
import { TYPE_LABEL } from '../utils/format'

interface Props {
  locations: Location[]
  sourceId: string
  destinationId: string
  loading: boolean
  onSourceChange: (id: string) => void
  onDestinationChange: (id: string) => void
  onSubmit: () => void
}

/** Ready-made demo cases for the viva. Only used if those locations exist. */
const DEMOS = [
  { source: 'A', destination: 'H', label: 'A → H', hint: 'Base to City Hospital' },
  { source: 'A', destination: 'I', label: 'A → I', hint: 'Base to incident' },
  { source: 'D', destination: 'B', label: 'D → B', hint: 'Against a one-way road' },
  { source: 'A', destination: 'K', label: 'A → K', hint: 'Disconnected: no route' },
]

export default function RouteForm({
  locations,
  sourceId,
  destinationId,
  loading,
  onSourceChange,
  onDestinationChange,
  onSubmit,
}: Props) {
  const ids = new Set(locations.map((l) => l.id))
  const demos = DEMOS.filter((d) => ids.has(d.source) && ids.has(d.destination))

  const select = (value: string, onChange: (id: string) => void, id: string) => (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select a location…</option>
      {locations.map((l) => (
        <option key={l.id} value={l.id}>
          {l.id} · {l.name} ({TYPE_LABEL[l.type]})
        </option>
      ))}
    </select>
  )

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <h2 className="card-title">1. Choose start and destination</h2>
      <div className="space-y-3">
        <div>
          <label className="label" htmlFor="source">
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-green-600" />
            Start <span className="normal-case">(source s)</span>
          </label>
          {select(sourceId, onSourceChange, 'source')}
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            className="rounded-full border border-slate-200 px-3 py-0.5 text-xs text-slate-500 hover:bg-slate-50"
            onClick={() => {
              onSourceChange(destinationId)
              onDestinationChange(sourceId)
            }}
            title="Swap start and destination"
          >
            ⇅ swap direction
          </button>
        </div>

        <div>
          <label className="label" htmlFor="destination">
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-red-600" />
            Destination <span className="normal-case">(target t)</span>
          </label>
          {select(destinationId, onDestinationChange, 'destination')}
        </div>

        <button
          type="submit"
          className="btn-primary w-full"
          disabled={loading || !sourceId || !destinationId}
        >
          {loading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Running Dijkstra…
            </>
          ) : (
            'Find Shortest Route'
          )}
        </button>
        <p className="text-xs text-slate-500">Tip: click a node in the graph to pick the start, then the destination.</p>
      </div>

      {demos.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3">
          <p className="label">Demo cases</p>
          <div className="flex flex-wrap gap-2">
            {demos.map((d) => (
              <button
                key={d.label}
                type="button"
                title={d.hint}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs hover:border-indigo-300 hover:bg-indigo-50"
                onClick={() => {
                  onSourceChange(d.source)
                  onDestinationChange(d.destination)
                }}
              >
                <span className="font-semibold">{d.label}</span>
                <span className="ml-1 text-slate-500">{d.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  )
}
