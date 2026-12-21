import { useEffect, useState } from 'react'
import type { Location, RouteResult } from '../types/graph'
import { km } from '../utils/format'

interface Props {
  result: RouteResult
  locations: Location[]
  /** null = show the final route instead of a step */
  stepIndex: number | null
  onStepChange: (index: number | null) => void
}

export default function DijkstraTrace({ result, locations, stepIndex, onStepChange }: Props) {
  const [playing, setPlaying] = useState(false)
  const steps = result.steps
  const last = steps.length - 1
  const step = stepIndex === null ? null : steps[stepIndex]

  // Auto-play: advance one step every 1.4 s.
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (stepIndex === null || stepIndex < last) onStepChange(stepIndex === null ? 0 : stepIndex + 1)
      else setPlaying(false)
    }, 1400)
    return () => clearTimeout(timer)
  }, [playing, stepIndex, last, onStepChange])

  const previousDistances = stepIndex && stepIndex > 0 ? steps[stepIndex - 1].distances : null
  const visited = new Set(step?.visited ?? [])

  return (
    <div className="card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="card-title mb-0">3. Dijkstra step by step</h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <button className="btn-secondary px-2.5 py-1" onClick={() => onStepChange(0)} title="First step">
            ⏮
          </button>
          <button
            className="btn-secondary px-2.5 py-1"
            disabled={stepIndex === null || stepIndex === 0}
            onClick={() => onStepChange(Math.max(0, (stepIndex ?? 0) - 1))}
          >
            ◀ Prev
          </button>
          <span className="min-w-24 text-center text-sm font-medium text-slate-600">
            {stepIndex === null ? 'Final route' : `Step ${stepIndex + 1} / ${steps.length}`}
          </span>
          <button
            className="btn-secondary px-2.5 py-1"
            disabled={stepIndex === last}
            onClick={() => onStepChange(stepIndex === null ? 0 : stepIndex + 1)}
          >
            Next ▶
          </button>
          <button
            className="btn-secondary px-2.5 py-1"
            onClick={() => {
              if (!playing && (stepIndex === null || stepIndex === last)) onStepChange(0)
              setPlaying(!playing)
            }}
          >
            {playing ? '⏸ Pause' : '▶ Play'}
          </button>
          <button
            className="btn-secondary px-2.5 py-1"
            disabled={stepIndex === null}
            onClick={() => {
              setPlaying(false)
              onStepChange(null)
            }}
          >
            Show route
          </button>
        </div>
      </div>

      {step ? (
        <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          <p>
            <b>Step {step.number}:</b> take <b>{step.current}</b> out of the priority queue — it has the
            smallest tentative distance, <b>{km(step.currentDistance)} km</b>, so it is now{' '}
            <b>final</b> (visited).
          </p>
          {step.relaxations.length === 0 ? (
            <p className="mt-1 text-amber-800">No unvisited neighbours to relax.</p>
          ) : (
            <ul className="mt-2 space-y-1 font-mono text-xs">
              {step.relaxations.map((r) => (
                <li key={`${r.neighbour}-${r.roadId}`} className={r.updated ? 'text-green-800' : 'text-slate-500'}>
                  relax {step.current}→{r.neighbour}: {km(step.currentDistance)} + {km(r.edgeWeight)} ={' '}
                  {km(r.candidateDistance)} {r.updated ? '<' : '≥'} {km(r.previousDistance)}{' '}
                  {r.updated
                    ? `✔ update dist[${r.neighbour}] = ${km(r.candidateDistance)}, prev[${r.neighbour}] = ${step.current}`
                    : '✘ keep the old distance'}
                </li>
              ))}
            </ul>
          )}
          {step.current === result.destinationId && (
            <p className="mt-2 font-semibold text-green-800">
              The destination is finalised → stop and rebuild the path by following prev[] backwards.
            </p>
          )}
        </div>
      ) : (
        <p className="mb-4 text-sm text-slate-600">
          Press <b>Play</b> or <b>Next</b> to watch how the algorithm finalises one vertex at a time. Orange
          edges are being relaxed in the current step (dashed = no improvement); blue edges form the
          shortest-path tree built so far.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Vertex v</th>
              <th className="text-right">dist[v] (km)</th>
              <th>prev[v]</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {locations.map((loc) => {
              const source = step ?? steps[last]
              const dist = source?.distances[loc.id] ?? null
              const changed = previousDistances !== null && previousDistances[loc.id] !== dist
              const status = step
                ? loc.id === step.current
                  ? 'current'
                  : visited.has(loc.id)
                    ? 'visited'
                    : dist !== null
                      ? 'in queue'
                      : 'unreached'
                : result.visitedOrder.includes(loc.id)
                  ? 'visited'
                  : dist !== null
                    ? 'in queue'
                    : 'unreached'
              return (
                <tr key={loc.id} className={changed ? 'bg-green-50' : undefined}>
                  <td>
                    <b>{loc.id}</b> <span className="text-slate-500">{loc.name}</span>
                  </td>
                  <td className="text-right font-mono">{km(dist)}</td>
                  <td className="font-mono">{source?.predecessors[loc.id] ?? '—'}</td>
                  <td>
                    <span
                      className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                        {
                          current: 'bg-amber-100 text-amber-800',
                          visited: 'bg-slate-800 text-white',
                          'in queue': 'bg-sky-100 text-sky-800',
                          unreached: 'bg-slate-100 text-slate-500',
                        }[status]
                      }`}
                    >
                      {status}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Order in which vertices were finalised: <b>{result.visitedOrder.join(' → ')}</b>. The algorithm stops as
        soon as the destination is finalised, so some vertices may stay unvisited.
      </p>
    </div>
  )
}
