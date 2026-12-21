import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../services/api'
import type { GraphData, Location, LocationType } from '../types/graph'
import { km, LOCATION_TYPES, TYPE_LABEL } from '../utils/format'

interface Props {
  graph: GraphData
  onChanged: (graph?: GraphData) => Promise<void> | void
}

type Notice = { kind: 'success' | 'error'; text: string } | null

const emptyLocation = { id: '', name: '', type: 'junction' as LocationType, x: '50', y: '50' }
const emptyRoad = { fromLocationId: '', toLocationId: '', distanceKm: '', oneWay: false }

export default function NetworkManagerPage({ graph, onChanged }: Props) {
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)
  const [locationForm, setLocationForm] = useState(emptyLocation)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [roadForm, setRoadForm] = useState(emptyRoad)

  const names = new Map(graph.locations.map((l) => [l.id, l.name]))

  /** Run an API call, show the outcome and reload the graph. */
  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    setNotice(null)
    try {
      await action()
      await onChanged()
      setNotice({ kind: 'success', text: success })
      return true
    } catch (error) {
      setNotice({ kind: 'error', text: errorMessage(error) })
      return false
    } finally {
      setBusy(false)
    }
  }

  // ------------------------------------------------------------- locations
  async function submitLocation(e: FormEvent) {
    e.preventDefault()
    const payload = {
      name: locationForm.name.trim(),
      type: locationForm.type,
      x: locationForm.x === '' ? null : Number(locationForm.x),
      y: locationForm.y === '' ? null : Number(locationForm.y),
    }
    const ok = editingId
      ? await run(() => api.updateLocation(editingId, payload), `Location ${editingId} updated.`)
      : await run(
          () => api.createLocation({ ...payload, id: locationForm.id.trim() }),
          `Location ${locationForm.id.trim()} added.`,
        )
    if (ok) {
      setLocationForm(emptyLocation)
      setEditingId(null)
    }
  }

  function startEdit(loc: Location) {
    setEditingId(loc.id)
    setLocationForm({
      id: loc.id,
      name: loc.name,
      type: loc.type,
      x: loc.x === null ? '' : String(loc.x),
      y: loc.y === null ? '' : String(loc.y),
    })
  }

  async function removeLocation(loc: Location) {
    const deg = graph.properties.degrees[loc.id]?.degree ?? 0
    if (!confirm(`Delete ${loc.id} · ${loc.name}? Its ${deg} road(s) will also be removed.`)) return
    await run(() => api.deleteLocation(loc.id), `Location ${loc.id} and its ${deg} road(s) deleted.`)
  }

  // ------------------------------------------------------------- roads
  const distance = roadForm.distanceKm === '' ? NaN : Number(roadForm.distanceKm)
  const roadProblem =
    roadForm.fromLocationId && roadForm.toLocationId && roadForm.fromLocationId === roadForm.toLocationId
      ? 'Start and end must be different locations.'
      : roadForm.distanceKm !== '' && (!Number.isFinite(distance) || distance < 0)
        ? 'Distance must be a non-negative number (Dijkstra requires w(u, v) ≥ 0).'
        : null

  async function submitRoad(e: FormEvent) {
    e.preventDefault()
    if (roadProblem) return
    const ok = await run(
      () =>
        api.createRoad({
          fromLocationId: roadForm.fromLocationId,
          toLocationId: roadForm.toLocationId,
          distanceKm: distance,
          isBidirectional: !roadForm.oneWay,
        }),
      `Road ${roadForm.fromLocationId} ${roadForm.oneWay ? '→' : '↔'} ${roadForm.toLocationId} added.`,
    )
    if (ok) setRoadForm(emptyRoad)
  }

  async function resetNetwork() {
    if (!confirm('Replace the whole network with the original demo data?')) return
    setBusy(true)
    try {
      const fresh = await api.resetGraph()
      await onChanged(fresh)
      setNotice({ kind: 'success', text: 'Demo network restored.' })
      setEditingId(null)
    } catch (error) {
      setNotice({ kind: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  const locationSelect = (value: string, onChange: (v: string) => void) => (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} required>
      <option value="">Select…</option>
      {graph.locations.map((l) => (
        <option key={l.id} value={l.id}>
          {l.id} · {l.name}
        </option>
      ))}
    </select>
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Add or remove vertices and edges, then return to the Route Finder — Dijkstra always runs on the
          current data in the database.
        </p>
        <button className="btn-danger" onClick={resetNetwork} disabled={busy}>
          ↺ Reset demo network
        </button>
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-2 text-sm ${
            notice.kind === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-green-200 bg-green-50 text-green-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {/* ------------------------------ Locations ------------------------------ */}
        <section className="card">
          <h2 className="card-title">Locations (vertices) · {graph.locations.length}</h2>
          <form onSubmit={submitLocation} className="mb-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-6">
            <div className="sm:col-span-1">
              <label className="label">ID</label>
              <input
                className="input"
                value={locationForm.id}
                onChange={(e) => setLocationForm({ ...locationForm, id: e.target.value })}
                placeholder="M"
                maxLength={20}
                pattern="[A-Za-z0-9_\-]+"
                title="Letters, digits, _ or -"
                disabled={!!editingId}
                required
              />
            </div>
            <div className="col-span-1 sm:col-span-3">
              <label className="label">Name</label>
              <input
                className="input"
                value={locationForm.name}
                onChange={(e) => setLocationForm({ ...locationForm, name: e.target.value })}
                placeholder="Fire Station"
                maxLength={100}
                required
              />
            </div>
            <div className="col-span-2 sm:col-span-2">
              <label className="label">Type</label>
              <select
                className="input"
                value={locationForm.type}
                onChange={(e) => setLocationForm({ ...locationForm, type: e.target.value as LocationType })}
              >
                {LOCATION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-1">
              <label className="label">x (0–100)</label>
              <input
                className="input"
                type="number"
                min={0}
                max={100}
                step="any"
                value={locationForm.x}
                onChange={(e) => setLocationForm({ ...locationForm, x: e.target.value })}
              />
            </div>
            <div className="sm:col-span-1">
              <label className="label">y (0–100)</label>
              <input
                className="input"
                type="number"
                min={0}
                max={100}
                step="any"
                value={locationForm.y}
                onChange={(e) => setLocationForm({ ...locationForm, y: e.target.value })}
              />
            </div>
            <div className="col-span-2 flex items-end gap-2 sm:col-span-4">
              <button className="btn-primary" disabled={busy}>
                {editingId ? 'Save changes' : 'Add location'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEditingId(null)
                    setLocationForm(emptyLocation)
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th className="text-right">Degree</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {graph.locations.map((loc) => (
                  <tr key={loc.id} className={editingId === loc.id ? 'bg-indigo-50' : undefined}>
                    <td className="font-mono font-semibold">{loc.id}</td>
                    <td>{loc.name}</td>
                    <td className="text-slate-500">{TYPE_LABEL[loc.type]}</td>
                    <td className="text-right font-mono">{graph.properties.degrees[loc.id]?.degree ?? 0}</td>
                    <td className="text-right whitespace-nowrap">
                      <button className="mr-3 text-xs text-indigo-600 hover:underline" onClick={() => startEdit(loc)}>
                        Edit
                      </button>
                      <button
                        className="text-xs text-rose-600 hover:underline"
                        onClick={() => removeLocation(loc)}
                        disabled={busy}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ------------------------------ Roads ------------------------------ */}
        <section className="card">
          <h2 className="card-title">Roads (edges) · {graph.roads.length}</h2>
          <form onSubmit={submitRoad} className="mb-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-6">
            <div className="col-span-1 sm:col-span-2">
              <label className="label">From (u)</label>
              {locationSelect(roadForm.fromLocationId, (v) => setRoadForm({ ...roadForm, fromLocationId: v }))}
            </div>
            <div className="col-span-1 sm:col-span-2">
              <label className="label">To (v)</label>
              {locationSelect(roadForm.toLocationId, (v) => setRoadForm({ ...roadForm, toLocationId: v }))}
            </div>
            <div className="col-span-2 sm:col-span-2">
              <label className="label">Distance w(u, v) km</label>
              <input
                className="input"
                type="number"
                step="any"
                min={0}
                value={roadForm.distanceKm}
                onChange={(e) => setRoadForm({ ...roadForm, distanceKm: e.target.value })}
                placeholder="2.5"
                required
              />
            </div>
            <label className="col-span-2 flex items-center gap-2 text-sm text-slate-700 sm:col-span-3">
              <input
                type="checkbox"
                checked={roadForm.oneWay}
                onChange={(e) => setRoadForm({ ...roadForm, oneWay: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
              One-way road (directed edge u → v)
            </label>
            <div className="col-span-2 flex items-center sm:col-span-3 sm:justify-end">
              <button className="btn-primary" disabled={busy || !!roadProblem}>
                Add road
              </button>
            </div>
            {roadProblem && <p className="col-span-2 text-xs text-rose-700 sm:col-span-6">{roadProblem}</p>}
          </form>

          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Road</th>
                  <th className="text-right">km</th>
                  <th>Kind</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {graph.roads.map((r) => (
                  <tr key={r.id}>
                    <td className="text-slate-400">{r.id}</td>
                    <td>
                      <b>{r.fromLocationId}</b> {names.get(r.fromLocationId)}{' '}
                      <span className="text-slate-400">{r.isBidirectional ? '↔' : '→'}</span>{' '}
                      <b>{r.toLocationId}</b> {names.get(r.toLocationId)}
                    </td>
                    <td className="text-right font-mono">{km(r.distanceKm)}</td>
                    <td className="text-xs text-slate-500">{r.isBidirectional ? 'two-way' : 'one-way'}</td>
                    <td className="text-right">
                      <button
                        className="text-xs text-rose-600 hover:underline"
                        disabled={busy}
                        onClick={() =>
                          confirm(`Delete road #${r.id}?`) && run(() => api.deleteRoad(r.id), `Road #${r.id} deleted.`)
                        }
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
