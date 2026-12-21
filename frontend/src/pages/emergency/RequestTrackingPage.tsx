import { Ambulance, ArrowLeft, Hospital, Phone, Radio, Route as RouteIcon, XCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Marker, Popup } from 'react-leaflet'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { FitBounds, MapView, RouteLine, incidentIcon, pinIcon } from '../../components/map/MapView'
import { StatusSteps, Timeline } from '../../components/RequestTimeline'
import { AvailabilityBadge, CardSkeleton, ConfirmDialog, DemoBadge, ErrorState, Field, SimulatedBadge, StatusBadge } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useNow } from '../../hooks/useNow'
import { useRequestRoom, useSocketEvent } from '../../hooks/useSocket'
import { errorMessage, get, guestToken, post } from '../../services/api'
import type { RequestView, TrackingPayload } from '../../types'
import { ACTIVE_STATUSES, STATUS_META, formatDistance, formatEta, humanize, telHref, timeAgo } from '../../utils/format'

export default function RequestTrackingPage() {
  const { id } = useParams()
  const requestId = Number(id)
  const token = guestToken(requestId)
  const { config } = useApp()
  const [view, setView] = useState<RequestView | null>(null)
  const [tracking, setTracking] = useState<TrackingPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const now = useNow(1000)
  const lastStatus = useRef<string | null>(null)

  const applyView = useCallback((v: RequestView) => {
    setView(v)
    setTracking((t) => (v.tracking && (!t || v.tracking.updatedAt >= t.updatedAt) ? v.tracking : v.assignment ? t : null))
    if (lastStatus.current && lastStatus.current !== v.status) toast.info(STATUS_META[v.status].label, { description: STATUS_META[v.status].description })
    lastStatus.current = v.status
  }, [])

  const load = useCallback(async () => {
    try {
      applyView(await get<RequestView>(`/requests/${requestId}`, undefined, token ? { 'X-Guest-Token': token } : undefined))
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [requestId, token, applyView])

  useEffect(() => {
    void load()
  }, [load])

  // Join the private request room; the server sends the latest persisted state on every (re)join.
  useRequestRoom<RequestView>(requestId, token, applyView)
  useSocketEvent<{ requestId: number }>('request:updated', (p) => p.requestId === requestId && void load())
  useSocketEvent<TrackingPayload>('tracking:update', (p) => p.requestId === requestId && setTracking(p))

  const fit = useMemo(() => {
    if (!view) return [] as [number, number][]
    const pts: [number, number][] = [[view.location.lat, view.location.lng]]
    if (tracking) pts.push([tracking.unit.lat, tracking.unit.lng])
    if (view.destination && (view.status === 'TRANSPORTING' || !tracking)) pts.push([view.destination.lat, view.destination.lng])
    if (view.assignment?.facility) pts.push([view.assignment.facility.lat, view.assignment.facility.lng])
    return pts
  }, [view, tracking])
  // Re-fit only when the phase changes, not on every GPS tick.
  const fitKey = `${view?.status}-${tracking?.phase}-${tracking?.routeCalculationId}-${!!tracking}`

  const cancel = async () => {
    setBusy(true)
    try {
      applyView(await post<RequestView>(`/requests/${requestId}/cancel`, { reason: reason || null }, token ? { 'X-Guest-Token': token } : undefined))
      toast.success('Request cancelled')
      setCancelOpen(false)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (error && !view) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <ErrorState message={error} onRetry={load} />
        <Link to="/" className="btn-outline mt-4"><ArrowLeft className="h-4 w-4" /> Home</Link>
      </div>
    )
  }
  if (!view) return <div className="mx-auto max-w-lg space-y-3 px-4 py-10"><CardSkeleton rows={5} /></div>

  const active = ACTIVE_STATUSES.includes(view.status)
  const primary = view.emergencyNumbers[0]
  const offerLeft = view.pendingOffer ? Math.max(0, Math.round((new Date(view.pendingOffer.expiresAt).getTime() - now) / 1000)) : 0
  const unitPos = tracking?.unit ?? (view.assignment?.unit ? { ...view.assignment.unit, source: view.assignment.unit.locationSource, updatedAt: view.assignment.unit.locationUpdatedAt } : null)
  const showLegTwo = view.destination && view.status !== 'TRANSPORTING' && view.status !== 'COMPLETED'

  return (
    <div className="flex flex-col lg:h-[calc(100vh-5.5rem)] lg:flex-row">
      <div className="relative h-[45vh] shrink-0 lg:order-2 lg:h-full lg:flex-1">
        <MapView center={view.location} zoom={15}>
          <Marker position={[view.location.lat, view.location.lng]} icon={incidentIcon} zIndexOffset={500}>
            <Popup>Emergency location</Popup>
          </Marker>
          {tracking && tracking.routeGeometry.length > 1 && <RouteLine geometry={tracking.routeGeometry} color={tracking.phase === 'TO_DESTINATION' ? '#7c3aed' : '#2563eb'} />}
          {showLegTwo && view.destination!.geometry.length > 1 && <RouteLine geometry={view.destination!.geometry} color="#7c3aed" weight={4} dashed opacity={0.7} />}
          {view.facilityRoute && view.facilityRoute.geometry.length > 1 && <RouteLine geometry={view.facilityRoute.geometry} color="#059669" />}
          {view.destination && (
            <Marker position={[view.destination.lat, view.destination.lng]} icon={pinIcon('HOSPITAL', { square: true, size: 30 })}>
              <Popup><b>{view.destination.name}</b><br />Suggested destination</Popup>
            </Marker>
          )}
          {view.assignment?.facility && (
            <Marker position={[view.assignment.facility.lat, view.assignment.facility.lng]} icon={pinIcon(view.category.code === 'BLOOD_BANK' ? 'BLOOD_BANK' : 'HOSPITAL', { square: true, size: 32 })}>
              <Popup><b>{view.assignment.facility.name}</b></Popup>
            </Marker>
          )}
          {unitPos && active && (
            <Marker position={[unitPos.lat, unitPos.lng]} icon={pinIcon(view.category.code === 'MEDICAL' ? 'AMBULANCE' : view.category.code, { size: 36, pulse: true })} zIndexOffset={1000}>
              <Popup><b>{unitPos.callSign}</b><br />Location: {humanize(unitPos.source)} · {timeAgo(unitPos.updatedAt, now)}</Popup>
            </Marker>
          )}
          <FitBounds points={fit} deps={fitKey} padding={60} />
        </MapView>
        {tracking && active && (
          <div className="absolute right-3 bottom-3 left-3 z-[500] lg:right-auto lg:w-80">
            <div className="card flex items-center justify-between p-3 shadow-lg">
              <div>
                <p className="text-xs font-semibold text-slate-500">{tracking.phase === 'TO_DESTINATION' ? 'ETA to hospital' : 'Estimated arrival'}</p>
                <p className="text-2xl font-bold text-ink tabular-nums">{formatEta(tracking.etaSeconds)}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold text-slate-700">{formatDistance(tracking.remainingDistanceM)}</p>
                <p className="text-[11px] text-slate-400">updated {timeAgo(tracking.updatedAt, now)}</p>
                {tracking.simulated && <SimulatedBadge label="Simulated movement" />}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="w-full bg-slate-50 lg:order-1 lg:h-full lg:w-[420px] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-slate-200">
        <div className="space-y-4 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-xs text-slate-400">{view.publicCode}</p>
              <h1 className="text-xl font-bold text-ink">{view.category.name}</h1>
              <p className="text-sm text-slate-500">{STATUS_META[view.status].description}</p>
            </div>
            <StatusBadge status={view.status} />
          </div>
          <StatusSteps view={view} />

          {view.status === 'NO_PROVIDER' && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="font-semibold text-red-800">No registered provider could accept this request.</p>
              <a href={telHref(primary.number)} className="btn-primary mt-3 w-full py-3 text-base"><Phone className="h-5 w-5" /> Call {primary.number} now</a>
            </div>
          )}

          {view.pendingOffer && (
            <div className="card border-amber-200 bg-amber-50/60 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <Radio className="h-4 w-4 animate-pulse" /> Waiting for {view.pendingOffer.orgName}
              </div>
              <p className="mt-1 text-sm text-amber-900/80">
                {view.pendingOffer.unitCallSign ?? view.pendingOffer.facilityName} · option #{view.pendingOffer.rank} · ETA {formatEta(view.pendingOffer.etaSeconds)}
              </p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-amber-100">
                <div className="h-full bg-amber-500 transition-all" style={{ width: `${Math.min(100, (offerLeft / (config?.offerTimeoutSeconds ?? 60)) * 100)}%` }} />
              </div>
              <p className="mt-1 text-xs text-amber-800">{offerLeft}s left before it moves to the next provider</p>
            </div>
          )}

          {view.assignment && (
            <div className="card p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">Responding provider</p>
                {view.assignment.org.isDemo && <DemoBadge />}
              </div>
              <p className="mt-1 font-semibold text-ink">{view.assignment.org.name}</p>
              {view.assignment.unit && (
                <p className="flex items-center gap-1.5 text-sm text-slate-600">
                  <Ambulance className="h-4 w-4" /> {view.assignment.unit.callSign} · {view.assignment.unit.unitType}
                </p>
              )}
              {view.assignment.facility && <p className="text-sm text-slate-600">{view.assignment.facility.name} · {view.assignment.facility.address}</p>}
              {view.facilityRoute && <p className="mt-1 text-sm text-slate-600">Travel time to facility: <b>{formatEta(view.facilityRoute.etaSeconds)}</b> ({formatDistance(view.facilityRoute.distanceM)})</p>}
              {unitPos && <p className="mt-1 text-xs text-slate-400">Vehicle location: {humanize(unitPos.source)} · {timeAgo(unitPos.updatedAt, now)}</p>}
              <a href={telHref(view.assignment.facility?.phone ?? view.assignment.org.phone)} className="btn-success mt-3 w-full py-3">
                <Phone className="h-4 w-4" /> Call {view.assignment.org.name.replace(/^Demo /, '')}
              </a>
            </div>
          )}

          {view.destination && (
            <div className="card p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Hospital className="h-4 w-4" /> Suggested hospital</p>
              <p className="mt-1 font-semibold text-ink">{view.destination.name}</p>
              <p className="text-xs text-slate-500">{view.destination.address}</p>
              {view.destination.etaSeconds != null && (
                <p className="mt-1 flex items-center gap-1 text-sm text-slate-600"><RouteIcon className="h-4 w-4" /> {formatEta(view.destination.etaSeconds)} from the incident · {formatDistance(view.destination.distanceM)}</p>
              )}
              {view.destination.reason && <p className="mt-2 text-xs text-slate-600">{view.destination.reason}</p>}
              {view.destination.resources.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {view.destination.resources.map((r) => <span key={r.code} className="text-xs"><AvailabilityBadge status={r.status} /> <span className="text-slate-600">{r.label}</span></span>)}
                </div>
              )}
              <p className="mt-2 text-[11px] text-slate-400">
                Resource status is declared by the provider, last updated {timeAgo(view.destination.resourcesUpdatedAt, now)}. It is not a live bed count. The ambulance crew confirms the destination.
              </p>
            </div>
          )}

          <div className="card p-4">
            <p className="mb-3 text-xs font-semibold text-slate-500">Activity</p>
            <Timeline items={view.timeline} />
          </div>

          {view.description && (
            <div className="card p-4 text-sm">
              <p className="text-xs font-semibold text-slate-500">Your description</p>
              <p className="mt-1 text-slate-700">{view.description}</p>
            </div>
          )}

          {active && view.status !== 'TRANSPORTING' && (view.access === 'OWNER' || view.access === 'ADMIN') && (
            <button className="btn-outline w-full text-red-700" onClick={() => setCancelOpen(true)}><XCircle className="h-4 w-4" /> Cancel request</button>
          )}
          <a href={telHref(primary.number)} className="btn-ghost w-full text-brand-700"><Phone className="h-4 w-4" /> Call {primary.label} {primary.number}</a>
        </div>
      </div>

      <ConfirmDialog open={cancelOpen} title="Cancel this request?" confirmLabel="Cancel request" busy={busy} onCancel={() => setCancelOpen(false)} onConfirm={cancel}
        message="The provider will be told immediately and the unit released. Only cancel if help is no longer needed.">
        <Field label="Reason (optional)" className="mt-3">
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        </Field>
      </ConfirmDialog>
    </div>
  )
}
