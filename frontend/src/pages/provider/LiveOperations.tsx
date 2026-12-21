import { Check, Crosshair, MapPin, Pause, Phone, Play, Radio, Siren, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Marker, Popup } from 'react-leaflet'
import { toast } from 'sonner'
import { FitBounds, MapView, RouteLine, incidentIcon, pinIcon } from '../../components/map/MapView'
import { Timeline } from '../../components/RequestTimeline'
import { CapabilityChips, ConfirmDialog, EmptyState, Field, SimulatedBadge, Spinner, StatusBadge } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useWatchPosition } from '../../hooks/useGeolocation'
import { useNow } from '../../hooks/useNow'
import { useSocketEvent } from '../../hooks/useSocket'
import { errorMessage, get, post, put } from '../../services/api'
import type { OfferView, RequestView, TrackingPayload, Unit, User } from '../../types'
import { formatDistance, formatEta, humanize, telHref, timeAgo } from '../../utils/format'

export interface ActiveAssignment {
  assignmentId: number
  requestId: number
  publicCode: string
  status: string
  category: string
  description: string
  location: { lat: number; lng: number; address: string | null }
  createdAt: string
  unit: { id: number; callSign: string } | null
  facilityId: number | null
}

function OfferCard({ offer, selected, onSelect, onDone, canRespond }: { offer: OfferView; selected: boolean; onSelect: () => void; onDone: () => void; canRespond: boolean }) {
  const now = useNow(500)
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState('')
  const total = Math.max(1, new Date(offer.expiresAt).getTime() - new Date(offer.offeredAt).getTime())
  const left = Math.max(0, new Date(offer.expiresAt).getTime() - now)

  const accept = async () => {
    setBusy('accept')
    try {
      await post(`/requests/${offer.requestId}/accept`)
      toast.success(`Accepted ${offer.publicCode}`)
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
      onDone()
    } finally {
      setBusy(null)
    }
  }
  const reject = async () => {
    setBusy('reject')
    try {
      await post(`/requests/${offer.requestId}/reject`, { reason: reason || null })
      toast('Declined — the request moves to the next provider')
      setRejectOpen(false)
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div onClick={onSelect} className={`card cursor-pointer overflow-hidden border-2 ${selected ? 'border-brand-500' : 'border-brand-200'} bg-white`}>
      <div className="h-1.5 bg-brand-100">
        <div className="h-full bg-brand-600 transition-all" style={{ width: `${(left / total) * 100}%` }} />
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-brand-700 uppercase"><Siren className="h-3.5 w-3.5" /> New request · {offer.category.name}</p>
            <p className="mt-0.5 font-mono text-xs text-slate-400">{offer.publicCode}</p>
          </div>
          <span className="rounded-lg bg-brand-50 px-2 py-1 text-sm font-bold text-brand-700 tabular-nums">{Math.ceil(left / 1000)}s</span>
        </div>
        {offer.description && <p className="mt-2 text-sm text-slate-800">“{offer.description}”</p>}
        <CapabilityChips codes={offer.requiredCapabilities} highlight={offer.requiredCapabilities} />
        <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-slate-50 p-2">
            <p className="text-[11px] text-slate-500">{offer.unit ? `${offer.unit.callSign} ETA` : 'Patient travel time'}</p>
            <p className="font-bold">{formatEta(offer.etaSeconds)}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-2">
            <p className="text-[11px] text-slate-500">Road distance</p>
            <p className="font-bold">{formatDistance(offer.distanceM)}</p>
          </div>
        </div>
        <p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" /> {offer.incident.address ?? `${offer.incident.lat.toFixed(5)}, ${offer.incident.lng.toFixed(5)}`}</p>
        {canRespond ? (
          <div className="mt-3 grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
            <button className="btn-outline" onClick={() => setRejectOpen(true)} disabled={!!busy}><X className="h-4 w-4" /> Decline</button>
            <button className="btn-success" onClick={accept} disabled={!!busy}>{busy === 'accept' ? <Spinner /> : <Check className="h-4 w-4" />} Accept</button>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">Only owners and dispatchers can respond.</p>
        )}
      </div>
      <ConfirmDialog open={rejectOpen} title="Decline this request?" confirmLabel="Decline" tone="btn-dark" busy={busy === 'reject'} onCancel={() => setRejectOpen(false)} onConfirm={reject}
        message="It will be offered to the next most suitable provider immediately.">
        <Field label="Reason (optional)" className="mt-3"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Crew attending another call" /></Field>
      </ConfirmDialog>
    </div>
  )
}

const NEXT_ACTIONS: Record<string, { status: string; label: string; tone: string }[]> = {
  ACCEPTED: [{ status: 'EN_ROUTE', label: 'Start — en route', tone: 'btn-dark' }, { status: 'ARRIVED', label: 'Mark arrived', tone: 'btn-outline' }],
  EN_ROUTE: [{ status: 'ARRIVED', label: 'Mark arrived', tone: 'btn-dark' }],
  ARRIVED: [{ status: 'TRANSPORTING', label: 'Start transport to hospital', tone: 'btn-dark' }, { status: 'COMPLETED', label: 'Complete', tone: 'btn-success' }],
  TRANSPORTING: [{ status: 'COMPLETED', label: 'Complete — handed over', tone: 'btn-success' }],
}

function AssignmentPanel({ a, view, tracking, unit, me, onChanged }: { a: ActiveAssignment; view: RequestView | null; tracking: TrackingPayload | null; unit: Unit | undefined; me: User; onChanged: () => void }) {
  const { config } = useApp()
  const [busy, setBusy] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const [speed, setSpeed] = useState(4)
  const lastSent = useRef(0)
  const now = useNow(1000)
  const role = me.staff!.staffRole
  const canOperateUnit = !!unit && (role !== 'DRIVER' || unit.driverUserId === me.id) && role !== 'FACILITY_STAFF'

  const gpsError = useWatchPosition(sharing && !!unit, (fix) => {
    if (!unit || Date.now() - lastSent.current < 2500) return
    lastSent.current = Date.now()
    put(`/units/${unit.id}/location`, { lat: fix.lat, lng: fix.lng, heading: fix.heading, speedMps: fix.speed, accuracyM: fix.accuracy, source: 'GPS' }).catch((err) => toast.error(errorMessage(err)))
  })

  const setStatus = async (status: string) => {
    setBusy(status)
    try {
      await put(`/requests/${a.requestId}/status`, { status })
      onChanged()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const simulate = async (action: 'start' | 'stop') => {
    if (!unit) return
    setBusy('sim')
    try {
      if (action === 'start') setSharing(false)
      await post(`/units/${unit.id}/simulate`, { action, speedup: speed })
      onChanged()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const simRunning = tracking?.simulationRunning ?? unit?.simulating ?? false
  const actions = (NEXT_ACTIONS[view?.status ?? a.status] ?? []).filter((x) => x.status !== 'TRANSPORTING' || view?.category.needsDestination)

  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-mono text-xs text-slate-400">{a.publicCode}</p>
          <p className="font-semibold text-ink">{humanize(a.category)} {a.unit && `· ${a.unit.callSign}`}</p>
        </div>
        {view && <StatusBadge status={view.status} />}
      </div>
      {a.description && <p className="text-sm text-slate-700">“{a.description}”</p>}
      {tracking && (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-slate-50 p-2"><p className="text-[11px] text-slate-500">{tracking.phase === 'TO_DESTINATION' ? 'ETA to hospital' : 'ETA to incident'}</p><p className="text-lg font-bold">{formatEta(tracking.etaSeconds)}</p></div>
          <div className="rounded-lg bg-slate-50 p-2"><p className="text-[11px] text-slate-500">Remaining</p><p className="text-lg font-bold">{formatDistance(tracking.remainingDistanceM)}</p></div>
        </div>
      )}
      {tracking && <p className="text-[11px] text-slate-400">Location {humanize(tracking.unit.source)} · {timeAgo(tracking.unit.updatedAt, now)} {tracking.trigger.startsWith('REROUTED') && '· route recalculated'}</p>}
      {view?.requester && (
        <div className="flex items-center justify-between rounded-lg border border-slate-200 p-2 text-sm">
          <span>Requester: <b>{view.requester.name}</b></span>
          {view.requester.phone && <a className="btn-outline btn-sm" href={telHref(view.requester.phone)}><Phone className="h-3.5 w-3.5" /> Call</a>}
        </div>
      )}
      {view?.destination && (
        <p className="rounded-lg bg-violet-50 p-2 text-xs text-violet-900">Suggested destination: <b>{view.destination.name}</b> ({formatEta(view.destination.etaSeconds)} from incident). {view.destination.reason}</p>
      )}

      <div className="flex flex-wrap gap-2">
        {actions.map((x) => (
          <button key={x.status} className={`${x.tone} btn-sm`} onClick={() => setStatus(x.status)} disabled={!!busy}>
            {busy === x.status && <Spinner />} {x.label}
          </button>
        ))}
      </div>

      {canOperateUnit && (
        <div className="space-y-2 rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-semibold text-slate-600">Vehicle location</p>
          <button className={`${sharing ? 'btn-success' : 'btn-outline'} btn-sm w-full`} onClick={() => setSharing((s) => !s)}>
            <Crosshair className="h-4 w-4" /> {sharing ? 'Sharing live GPS — tap to stop' : 'Share this device’s GPS location'}
          </button>
          {sharing && <p className="text-[11px] text-slate-500">Your device location is sent every few seconds while this is on. It only works when you are physically inside the mapped area.</p>}
          {gpsError && <p className="text-[11px] text-amber-700">{gpsError}</p>}
          {config?.simulationAllowed && (
            <div className="flex items-center gap-2">
              {simRunning ? (
                <button className="btn-dark btn-sm flex-1" onClick={() => simulate('stop')} disabled={busy === 'sim'}><Pause className="h-4 w-4" /> Stop simulation</button>
              ) : (
                <button className="btn-dark btn-sm flex-1" onClick={() => simulate('start')} disabled={busy === 'sim'}><Play className="h-4 w-4" /> Simulate driving</button>
              )}
              <select className="input w-24 py-1.5 text-xs" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Simulation speed">
                {[1, 2, 4, 8, 15].map((s) => <option key={s} value={s}>{s}× speed</option>)}
              </select>
              <SimulatedBadge label="Demo" />
            </div>
          )}
        </div>
      )}
      {view && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-slate-500">Activity</summary>
          <div className="mt-2"><Timeline items={view.timeline} /></div>
        </details>
      )}
    </div>
  )
}

export function LiveOperations({ me, offers, assignments, units, reload, verified }: { me: User; offers: OfferView[]; assignments: ActiveAssignment[]; units: Unit[]; reload: () => void; verified: boolean }) {
  const [selected, setSelected] = useState<string | null>(null)
  const [views, setViews] = useState<Record<number, RequestView>>({})
  const [tracks, setTracks] = useState<Record<number, TrackingPayload>>({})
  const canRespond = ['OWNER', 'DISPATCHER', 'FACILITY_STAFF'].includes(me.staff!.staffRole)

  const loadView = useCallback(async (requestId: number) => {
    try {
      const v = await get<RequestView>(`/requests/${requestId}`)
      setViews((m) => ({ ...m, [requestId]: v }))
      if (v.tracking) setTracks((m) => ({ ...m, [requestId]: !m[requestId] || v.tracking!.updatedAt >= m[requestId].updatedAt ? v.tracking! : m[requestId] }))
    } catch {
      /* lost access (e.g. cancelled) */
    }
  }, [])

  const assignmentIds = assignments.map((a) => a.requestId).join(',')
  useEffect(() => {
    assignments.forEach((a) => void loadView(a.requestId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentIds, loadView])

  useSocketEvent<TrackingPayload>('tracking:update', (p) => setTracks((m) => ({ ...m, [p.requestId]: p })))
  useSocketEvent<{ requestId: number }>('request:updated', (p) => {
    if (assignments.some((a) => a.requestId === p.requestId)) void loadView(p.requestId)
  })

  // Default selection: newest offer, else first active assignment.
  useEffect(() => {
    const keys = [...offers.map((o) => `o${o.offerId}`), ...assignments.map((a) => `a${a.requestId}`)]
    if (!selected || !keys.includes(selected)) setSelected(keys[0] ?? null)
  }, [offers, assignments, selected])

  const selOffer = selected?.startsWith('o') ? offers.find((o) => `o${o.offerId}` === selected) : undefined
  const selAssign = selected?.startsWith('a') ? assignments.find((a) => `a${a.requestId}` === selected) : undefined
  const selTrack = selAssign ? tracks[selAssign.requestId] : undefined
  const selView = selAssign ? views[selAssign.requestId] : undefined

  const fit = useMemo(() => {
    const pts: [number, number][] = []
    if (selOffer) {
      pts.push([selOffer.incident.lat, selOffer.incident.lng])
      if (selOffer.unit) pts.push([selOffer.unit.lat, selOffer.unit.lng])
      if (selOffer.facility) pts.push([selOffer.facility.lat, selOffer.facility.lng])
    } else if (selAssign) {
      pts.push([selAssign.location.lat, selAssign.location.lng])
      if (selTrack) pts.push([selTrack.unit.lat, selTrack.unit.lng])
    } else units.forEach((u) => pts.push([u.lat, u.lng]))
    return pts
  }, [selOffer, selAssign, selTrack, units])
  const fitKey = `${selected}-${selTrack?.phase}-${selTrack?.routeCalculationId}-${units.length}`

  return (
    <div className="grid gap-4 lg:grid-cols-[400px_1fr]">
      <div className="space-y-3">
        {!verified && <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Your organisation is not verified yet, so it cannot receive requests.</p>}
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink"><Radio className="h-4 w-4 text-brand-600" /> Incoming requests ({offers.length})</h3>
        {offers.length === 0 && <EmptyState icon={Radio} title="No incoming requests">New requests appear here instantly, with a sound and a notification.</EmptyState>}
        {offers.map((o) => <OfferCard key={o.offerId} offer={o} selected={selected === `o${o.offerId}`} onSelect={() => setSelected(`o${o.offerId}`)} onDone={reload} canRespond={canRespond} />)}
        <h3 className="pt-2 text-sm font-bold text-ink">Active assignments ({assignments.length})</h3>
        {assignments.length === 0 && <p className="text-sm text-slate-500">No active assignments.</p>}
        {assignments.map((a) => (
          <div key={a.requestId} onClick={() => setSelected(`a${a.requestId}`)} className={selected === `a${a.requestId}` ? 'rounded-2xl ring-2 ring-blue-500' : ''}>
            <AssignmentPanel a={a} view={views[a.requestId] ?? null} tracking={tracks[a.requestId] ?? null} unit={units.find((u) => u.id === a.unit?.id)} me={me} onChanged={() => { reload(); void loadView(a.requestId) }} />
          </div>
        ))}
      </div>
      <div className="card relative h-[60vh] overflow-hidden lg:sticky lg:top-20 lg:h-[calc(100vh-7rem)]">
        <MapView zoom={14} center={fit[0] ? { lat: fit[0][0], lng: fit[0][1] } : undefined}>
          {units.filter((u) => !selTrack || u.id !== selTrack.unit.id).map((u) => (
            <Marker key={u.id} position={[u.lat, u.lng]} icon={pinIcon(u.categoryCode, { size: 26, muted: u.status !== 'AVAILABLE' && u.status !== 'DISPATCHED' })}>
              <Popup><b>{u.callSign}</b> · {humanize(u.status)}<br />{humanize(u.locationSource)} · {timeAgo(u.locationUpdatedAt)}</Popup>
            </Marker>
          ))}
          {selOffer && (
            <>
              <Marker position={[selOffer.incident.lat, selOffer.incident.lng]} icon={incidentIcon} />
              <RouteLine geometry={selOffer.routeGeometry} color="#dc2626" />
            </>
          )}
          {selAssign && (
            <>
              <Marker position={[selAssign.location.lat, selAssign.location.lng]} icon={incidentIcon} />
              {selTrack && <RouteLine geometry={selTrack.routeGeometry} color={selTrack.phase === 'TO_DESTINATION' ? '#7c3aed' : '#2563eb'} />}
              {selView?.destination && selView.status !== 'TRANSPORTING' && <RouteLine geometry={selView.destination.geometry} color="#7c3aed" weight={4} dashed opacity={0.6} />}
              {selView?.destination && <Marker position={[selView.destination.lat, selView.destination.lng]} icon={pinIcon('HOSPITAL', { square: true })} />}
              {selView?.facilityRoute && <RouteLine geometry={selView.facilityRoute.geometry} color="#059669" />}
              {selTrack && <Marker position={[selTrack.unit.lat, selTrack.unit.lng]} icon={pinIcon(units.find((u) => u.id === selTrack.unit.id)?.categoryCode ?? 'AMBULANCE', { size: 36, pulse: true })} zIndexOffset={1000} />}
            </>
          )}
          <FitBounds points={fit} deps={fitKey} padding={50} />
        </MapView>
        {selTrack?.simulated && <div className="absolute top-3 left-3 z-[500]"><SimulatedBadge label="Simulated vehicle movement" /></div>}
      </div>
    </div>
  )
}
