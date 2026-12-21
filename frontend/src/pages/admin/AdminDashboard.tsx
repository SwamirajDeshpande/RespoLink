import { Activity, BarChart3, Building2, CarFront, CheckCircle2, ClipboardList, Gauge, Layers, Plus, ScrollText, ShieldAlert, TrafficCone, Users, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Circle, Marker, Polyline, Popup, Tooltip, useMapEvents } from 'react-leaflet'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { MapView, NetworkBoundary, pinIcon } from '../../components/map/MapView'
import { AvailabilityBadge, Badge, CardSkeleton, ConfirmDialog, DemoBadge, EmptyState, ErrorState, Field, Modal, SimulatedBadge, Spinner, Stat, StatusBadge, Tabs } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useSocketEvent } from '../../hooks/useSocket'
import { errorMessage, get, post, put } from '../../services/api'
import type { Category, LatLng, MapLayer, Organization, RequestStatus } from '../../types'
import { formatDateTime, formatEta, humanize, timeAgo } from '../../utils/format'

type Tab = 'overview' | 'verification' | 'providers' | 'requests' | 'users' | 'categories' | 'traffic' | 'audit'

interface Analytics {
  totals: { users: number; organizations: number; verified: number; pending: number; facilities: number; units: number; activeRequests: number; totalRequests: number }
  byStatus: { status: string; n: number }[]
  byCategory: { code: string; n: number }[]
  offers: { status: string; n: number }[]
  averageAcceptanceSeconds: number | null
  acceptedRequests: number
  routing: { calculations: number; avgComputeMs: number | null; maxComputeMs: number | null; avgSettledNodes: number | null }
  daily: { day: string; n: number }[]
  availability: { id: number; name: string; orgType: string; availability: string; updatedAt: string; isDemo: boolean; unitsAvailable: number; unitsTotal: number }[]
}

interface AdminOrg {
  id: number; name: string; orgType: string; licenseNumber: string | null; address: string; phone: string; email: string
  verificationStatus: Organization['verificationStatus']; verificationNote: string | null; availability: string; availabilityUpdatedAt: string
  isDemo: boolean; createdAt: string; verifiedAt: string | null; documents: { name: string; reference: string }[]; lat: number; lng: number
  ownerName: string; ownerEmail: string; units: number; facilities: number
}

interface AdminRequest {
  id: number; publicCode: string; status: RequestStatus; category: { code: string; name: string; color: string }
  createdAt: string; acceptedAt: string | null; closedAt: string | null; location: LatLng & { address: string | null }
  isGuest: boolean; providerName: string | null; unitCallSign: string | null; offers: number
}

interface AdminUser { id: number; name: string; email: string; phone: string | null; role: string; status: string; createdAt: string; staffRole: string | null; orgName: string | null }
interface AuditRow { id: number; actor: string; action: string; entityType: string; entityId: number | null; details: Record<string, unknown>; createdAt: string }
interface TrafficInfo {
  mode: string; isSimulated: boolean; externalComparisonAvailable: boolean; note: string
  snapshot: null | { id: number; source: string; label: string; createdAt: string; congestedEdgeCount: number; params: { preset?: string; seed?: number; hotspots?: Hotspot[] } }
  congested: { id: string; factor: number; geometry: [number, number][] }[]
}
interface Hotspot { lat: number; lng: number; radiusM: number; factor: number; label?: string }

// ------------------------------------------------------------------------------------------------

function useLoader<T>(url: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    try {
      setData(await get<T>(url))
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [url])
  useEffect(() => {
    void load()
  }, [load])
  return { data, error, load }
}

function Loading({ error, retry }: { error: string | null; retry: () => void }) {
  return error ? <ErrorState message={error} onRetry={retry} /> : <CardSkeleton rows={5} />
}

function Bars({ rows, label }: { rows: { key: string; n: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <div className="card p-4">
      <p className="mb-3 text-sm font-semibold text-ink">{label}</p>
      {rows.length === 0 && <p className="text-sm text-slate-400">No data yet.</p>}
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-2 text-xs">
            <span className="w-28 shrink-0 truncate text-slate-600">{humanize(r.key)}</span>
            <div className="h-2.5 flex-1 rounded-full bg-slate-100"><div className="h-2.5 rounded-full bg-slate-800" style={{ width: `${(r.n / max) * 100}%` }} /></div>
            <span className="w-8 text-right font-semibold tabular-nums">{r.n}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------------------------------------ Overview

function Overview({ goTo }: { goTo: (t: Tab) => void }) {
  const { data, error, load } = useLoader<Analytics>('/admin/analytics')
  const [layer, setLayer] = useState<MapLayer | null>(null)
  const { config } = useApp()
  const loadLayer = useCallback(() => get<MapLayer>('/services/map-layer').then(setLayer).catch(() => undefined), [])
  useEffect(() => {
    void loadLayer()
  }, [loadLayer])
  useSocketEvent('request:updated', () => void load())
  useSocketEvent('admin:activity', () => void load())
  useSocketEvent<{ unitId: number; lat: number; lng: number }>('unit:location', (p) =>
    setLayer((l) => (l ? { ...l, units: l.units.map((u) => (u.id === p.unitId ? { ...u, lat: p.lat, lng: p.lng } : u)) } : l)),
  )
  useSocketEvent('unit:updated', () => void loadLayer())

  if (!data) return <Loading error={error} retry={load} />
  const t = data.totals
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active requests" value={t.activeRequests} icon={Activity} tone={t.activeRequests ? 'text-brand-600' : 'text-slate-900'} sub={`${t.totalRequests} total`} />
        <Stat label="Pending verification" value={t.pending} icon={ShieldAlert} tone={t.pending ? 'text-amber-600' : 'text-slate-900'} sub={<button className="underline" onClick={() => goTo('verification')}>Review queue</button>} />
        <Stat label="Verified providers" value={`${t.verified}/${t.organizations}`} icon={Building2} sub={`${t.units} vehicles · ${t.facilities} facilities`} />
        <Stat label="Avg. time to acceptance" value={data.averageAcceptanceSeconds != null ? formatEta(data.averageAcceptanceSeconds) : '—'} icon={Gauge} sub={`${data.acceptedRequests} accepted requests`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <p className="text-sm font-semibold">Live provider map</p>
            <DemoBadge label="Fictional demo providers" />
          </div>
          <div className="h-[420px]">
            {config && (
              <MapView bounds={config.network.bounds}>
                <NetworkBoundary bounds={config.network.bounds} />
                {layer?.facilities.map((f) => (
                  <Marker key={`f${f.id}`} position={[f.lat, f.lng]} icon={pinIcon(f.category, { square: true, muted: f.status !== 'OPEN' })}>
                    <Tooltip>{f.name} · {humanize(f.status)}</Tooltip>
                  </Marker>
                ))}
                {layer?.units.map((u) => (
                  <Marker key={`u${u.id}`} position={[u.lat, u.lng]} icon={pinIcon(u.category, { size: 26, muted: u.status !== 'AVAILABLE', pulse: u.status === 'DISPATCHED' })}>
                    <Tooltip>{u.callSign} ({u.orgName}) · {humanize(u.status)} · location {humanize(u.locationSource).toLowerCase()} {timeAgo(u.updatedAt)}</Tooltip>
                  </Marker>
                ))}
              </MapView>
            )}
          </div>
        </div>
        <div className="space-y-4">
          <div className="card p-4">
            <p className="mb-2 text-sm font-semibold">Routing engine (Dijkstra)</p>
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-slate-500">Calculations</dt><dd className="text-right font-semibold">{data.routing.calculations}</dd>
              <dt className="text-slate-500">Avg compute</dt><dd className="text-right font-semibold">{data.routing.avgComputeMs != null ? `${data.routing.avgComputeMs.toFixed(2)} ms` : '—'}</dd>
              <dt className="text-slate-500">Max compute</dt><dd className="text-right font-semibold">{data.routing.maxComputeMs != null ? `${data.routing.maxComputeMs.toFixed(2)} ms` : '—'}</dd>
              <dt className="text-slate-500">Avg settled nodes</dt><dd className="text-right font-semibold">{data.routing.avgSettledNodes != null ? Math.round(data.routing.avgSettledNodes) : '—'}</dd>
              <dt className="text-slate-500">Road graph</dt><dd className="text-right font-semibold">{config?.network.nodes} nodes</dd>
            </dl>
          </div>
          <Bars label="Requests by status" rows={data.byStatus.map((r) => ({ key: r.status, n: r.n }))} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Bars label="Requests by service" rows={data.byCategory.map((r) => ({ key: r.code, n: r.n }))} />
        <Bars label="Offer outcomes" rows={data.offers.map((r) => ({ key: r.status, n: r.n }))} />
        <Bars label="Requests per day (14 days)" rows={data.daily.map((r) => ({ key: r.day, n: r.n }))} />
      </div>
      <div className="card overflow-x-auto">
        <p className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">Provider availability (as declared by providers)</p>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-2">Organisation</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Availability</th><th className="px-4 py-2">Vehicles available</th><th className="px-4 py-2">Updated</th></tr></thead>
          <tbody>
            {data.availability.map((a) => (
              <tr key={a.id} className="border-t border-slate-100">
                <td className="px-4 py-2 font-medium">{a.name}</td><td className="px-4 py-2">{humanize(a.orgType)}</td>
                <td className="px-4 py-2"><AvailabilityBadge status={a.availability} /></td>
                <td className="px-4 py-2">{a.unitsTotal ? `${a.unitsAvailable}/${a.unitsTotal}` : '—'}</td>
                <td className="px-4 py-2 text-xs text-slate-500">{timeAgo(a.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------------------------------------ Providers

function OrgDecision({ org, action, onClose, onDone }: { org: AdminOrg; action: 'verify' | 'reject' | 'suspend'; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      await put(`/admin/providers/${org.id}/${action}`, { note: note || null })
      toast.success(`${org.name}: ${action === 'verify' ? 'verified' : action === 'reject' ? 'rejected' : 'suspended'}`)
      onDone()
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  const text = {
    verify: 'The organisation will become visible to the public and can receive emergency requests.',
    reject: 'The registration will be rejected. The owner will be notified with your note.',
    suspend: 'The organisation will be hidden immediately and any pending offers withdrawn and moved to the next provider.',
  }[action]
  return (
    <ConfirmDialog open title={`${humanize(action)} ${org.name}?`} message={text} confirmLabel={humanize(action)} tone={action === 'verify' ? 'btn-dark' : 'btn-primary'} busy={busy} onConfirm={run} onCancel={onClose}>
      <Field label="Note to the organisation (optional)" className="mt-3"><textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={action === 'verify' ? 'Licence checked against registry…' : 'Reason…'} /></Field>
    </ConfirmDialog>
  )
}

function OrgCard({ org, onAction }: { org: AdminOrg; onAction: (a: 'verify' | 'reject' | 'suspend') => void }) {
  return (
    <div className="card space-y-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-ink">{org.name}</p>
          <p className="text-sm text-slate-500">{humanize(org.orgType)} · {org.address}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <AvailabilityBadge status={org.verificationStatus} />
          {org.isDemo && <DemoBadge />}
        </div>
      </div>
      <dl className="grid gap-x-4 gap-y-0.5 text-sm sm:grid-cols-2">
        <div><dt className="inline text-slate-500">Licence: </dt><dd className="inline font-medium">{org.licenseNumber ?? '—'}</dd></div>
        <div><dt className="inline text-slate-500">Owner: </dt><dd className="inline">{org.ownerName} ({org.ownerEmail})</dd></div>
        <div><dt className="inline text-slate-500">Phone: </dt><dd className="inline">{org.phone}</dd></div>
        <div><dt className="inline text-slate-500">Registered: </dt><dd className="inline">{formatDateTime(org.createdAt)}</dd></div>
        <div><dt className="inline text-slate-500">Assets: </dt><dd className="inline">{org.units} vehicles, {org.facilities} facilities</dd></div>
        <div><dt className="inline text-slate-500">Availability: </dt><dd className="inline">{humanize(org.availability)}</dd></div>
      </dl>
      {org.documents.length > 0 && (
        <div className="text-sm"><span className="text-slate-500">Documents declared: </span>{org.documents.map((d) => `${d.name} (${d.reference})`).join('; ')}</div>
      )}
      {org.verificationNote && <p className="text-xs text-slate-500">Note: “{org.verificationNote}”</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        {org.verificationStatus !== 'VERIFIED' && <button className="btn-dark btn-sm" onClick={() => onAction('verify')}><CheckCircle2 className="h-4 w-4" /> Verify</button>}
        {org.verificationStatus === 'PENDING_VERIFICATION' && <button className="btn-outline btn-sm" onClick={() => onAction('reject')}><XCircle className="h-4 w-4" /> Reject</button>}
        {org.verificationStatus === 'VERIFIED' && <button className="btn-outline btn-sm text-red-700" onClick={() => onAction('suspend')}><ShieldAlert className="h-4 w-4" /> Suspend</button>}
      </div>
    </div>
  )
}

function ProvidersPanel({ pendingOnly }: { pendingOnly: boolean }) {
  const [filter, setFilter] = useState<string>('')
  const url = pendingOnly ? '/admin/providers?status=PENDING_VERIFICATION' : `/admin/providers${filter ? `?status=${filter}` : ''}`
  const { data, error, load } = useLoader<AdminOrg[]>(url)
  const [decision, setDecision] = useState<{ org: AdminOrg; action: 'verify' | 'reject' | 'suspend' } | null>(null)
  useSocketEvent('admin:activity', () => void load())
  if (!data) return <Loading error={error} retry={load} />
  return (
    <div className="space-y-3">
      {pendingOnly ? (
        <p className="text-sm text-slate-600">Check each organisation’s licence and documents through official channels before verifying. Unverified organisations are never shown to the public or offered requests — this is enforced by the server.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {['', 'VERIFIED', 'PENDING_VERIFICATION', 'REJECTED', 'SUSPENDED'].map((s) => (
            <button key={s} onClick={() => setFilter(s)} className={`rounded-full border px-3 py-1 text-xs font-medium ${filter === s ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>{s ? humanize(s) : 'All'}</button>
          ))}
        </div>
      )}
      {data.length === 0 && <EmptyState icon={CheckCircle2} title={pendingOnly ? 'Verification queue is empty' : 'No organisations'}>{pendingOnly ? 'New provider registrations will appear here in real time.' : undefined}</EmptyState>}
      <div className="grid gap-3 lg:grid-cols-2">
        {data.map((o) => <OrgCard key={o.id} org={o} onAction={(action) => setDecision({ org: o, action })} />)}
      </div>
      {decision && <OrgDecision org={decision.org} action={decision.action} onClose={() => setDecision(null)} onDone={load} />}
    </div>
  )
}

// ------------------------------------------------------------------------------------------------ Requests

function RequestsPanel() {
  const [status, setStatus] = useState('')
  const { data, error, load } = useLoader<AdminRequest[]>(`/admin/requests${status ? `?status=${status}` : ''}`)
  useSocketEvent('request:updated', () => void load())
  if (!data) return <Loading error={error} retry={load} />
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {['', 'OFFERED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'TRANSPORTING', 'COMPLETED', 'CANCELLED', 'NO_PROVIDER'].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`rounded-full border px-3 py-1 text-xs font-medium ${status === s ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>{s ? humanize(s) : 'All'}</button>
        ))}
      </div>
      {data.length === 0 ? <EmptyState icon={ClipboardList} title="No requests">Requests appear here live as they are created.</EmptyState> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-2">Code</th><th className="px-4 py-2">Service</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Requester</th><th className="px-4 py-2">Provider</th><th className="px-4 py-2">Offers</th><th className="px-4 py-2">Created</th><th /></tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-mono text-xs">{r.publicCode}</td>
                  <td className="px-4 py-2"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: r.category.color }} />{r.category.name}</td>
                  <td className="px-4 py-2"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-2">{r.isGuest ? <Badge>Guest</Badge> : 'Registered'}</td>
                  <td className="px-4 py-2">{r.providerName ?? '—'}{r.unitCallSign && <span className="text-slate-500"> · {r.unitCallSign}</span>}</td>
                  <td className="px-4 py-2">{r.offers}</td>
                  <td className="px-4 py-2 text-xs text-slate-500">{formatDateTime(r.createdAt)}</td>
                  <td className="px-4 py-2 text-right"><Link className="text-xs font-semibold text-blue-700 hover:underline" to={`/requests/${r.id}`}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------------------------------------ Users

function UsersPanel() {
  const { user: me } = useApp()
  const { data, error, load } = useLoader<AdminUser[]>('/admin/users')
  const [target, setTarget] = useState<AdminUser | null>(null)
  const [busy, setBusy] = useState(false)
  if (!data) return <Loading error={error} retry={load} />
  const toggle = async () => {
    if (!target) return
    setBusy(true)
    try {
      await put(`/admin/users/${target.id}/status`, { status: target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })
      toast.success('User updated')
      setTarget(null)
      void load()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Organisation</th><th className="px-4 py-2">Status</th><th /></tr></thead>
          <tbody>
            {data.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="px-4 py-2 font-medium">{u.name}</td>
                <td className="px-4 py-2 text-slate-500">{u.email}</td>
                <td className="px-4 py-2"><Badge>{humanize(u.role)}{u.staffRole && ` · ${humanize(u.staffRole)}`}</Badge></td>
                <td className="px-4 py-2">{u.orgName ?? '—'}</td>
                <td className="px-4 py-2"><AvailabilityBadge status={u.status === 'ACTIVE' ? 'AVAILABLE' : 'UNAVAILABLE'} /> <span className="text-xs">{humanize(u.status)}</span></td>
                <td className="px-4 py-2 text-right">{u.id !== me?.id && <button className="btn-ghost btn-sm" onClick={() => setTarget(u)}>{u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmDialog open={!!target} title={`${target?.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'} ${target?.name}?`} message={target?.status === 'ACTIVE' ? 'The user will be signed out and cannot log in until reactivated.' : 'The user will be able to sign in again.'} busy={busy} onConfirm={toggle} onCancel={() => setTarget(null)} />
    </>
  )
}

// ------------------------------------------------------------------------------------------------ Categories

function CategoriesPanel() {
  const { reloadConfig } = useApp()
  const { data, error, load } = useLoader<Category[]>('/admin/categories')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ code: '', name: '', description: '', color: '#dc2626', dispatchMode: 'UNIT' as 'UNIT' | 'FACILITY', capabilities: '' })
  const [busy, setBusy] = useState(false)
  if (!data) return <Loading error={error} retry={load} />
  const refresh = () => {
    void load()
    void reloadConfig()
  }
  const toggle = async (c: Category) => {
    try {
      await put(`/admin/categories/${c.id}`, { active: !c.active })
      refresh()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  const create = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const capabilities = form.capabilities.split(',').map((s) => s.trim()).filter(Boolean).map((label) => ({ code: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 40), label }))
      await post('/admin/categories', { code: form.code, name: form.name, description: form.description, color: form.color, dispatchMode: form.dispatchMode, capabilities })
      toast.success('Category created')
      setOpen(false)
      refresh()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">Service categories are configuration, not code. Disabled categories disappear from the public emergency page.</p>
        <button className="btn-dark btn-sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> New category</button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {data.map((c) => (
          <div key={c.id} className={`card p-4 ${c.active ? '' : 'opacity-60'}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
                <p className="font-semibold">{c.name}</p>
                <span className="font-mono text-xs text-slate-400">{c.code}</span>
              </div>
              <label className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={c.active} onChange={() => toggle(c)} /> Active
              </label>
            </div>
            <p className="mt-1 text-sm text-slate-500">{c.description}</p>
            <p className="mt-1 text-xs text-slate-500">Dispatch: {c.dispatchMode === 'UNIT' ? 'mobile units come to the incident' : 'user travels to a facility'}{c.fulfilledBy !== c.code && ` · fulfilled by ${humanize(c.fulfilledBy)}`}{c.needsDestination && ' · selects destination hospital'}</p>
            <div className="mt-2 flex flex-wrap gap-1">{c.capabilities.map((k) => <Badge key={k.code}>{k.label}</Badge>)}</div>
          </div>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="New service category">
        <form onSubmit={create} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Code"><input className="input" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="DISASTER" /></Field>
            <Field label="Name"><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          </div>
          <Field label="Description"><input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Dispatch mode">
              <select className="input" value={form.dispatchMode} onChange={(e) => setForm({ ...form, dispatchMode: e.target.value as 'UNIT' | 'FACILITY' })}>
                <option value="UNIT">Mobile unit</option><option value="FACILITY">Facility</option>
              </select>
            </Field>
            <Field label="Colour"><input className="input h-10" type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></Field>
          </div>
          <Field label="Capabilities" hint="Comma-separated, e.g. Rescue boat, Search dog"><input className="input" value={form.capabilities} onChange={(e) => setForm({ ...form, capabilities: e.target.value })} /></Field>
          <button className="btn-dark w-full" disabled={busy}>{busy && <Spinner />} Create</button>
        </form>
      </Modal>
    </div>
  )
}

// ------------------------------------------------------------------------------------------------ Traffic

const PRESETS = [
  { id: 'FREE_FLOW', label: 'Free flow', hint: 'Posted road speeds only' },
  { id: 'LIGHT', label: 'Light', hint: 'Mild slow-downs on arterials' },
  { id: 'MODERATE', label: 'Moderate', hint: 'Typical daytime' },
  { id: 'PEAK', label: 'Peak hour', hint: 'Heavy congestion on main roads' },
  { id: 'TIME_OF_DAY', label: 'By clock', hint: 'Pick a preset from the current hour' },
]

function trafficColor(f: number) {
  return f < 0.4 ? '#b91c1c' : f < 0.55 ? '#ea580c' : '#f59e0b'
}

function TrafficPanel() {
  const { config, reloadConfig } = useApp()
  const { data, error, load } = useLoader<TrafficInfo>('/routes/traffic')
  const [preset, setPreset] = useState('MODERATE')
  const [seed, setSeed] = useState(42)
  const [hotspots, setHotspots] = useState<Hotspot[]>([])
  const [addMode, setAddMode] = useState(false)
  const [busy, setBusy] = useState(false)
  const initialised = useRef(false)
  useSocketEvent('traffic:updated', () => void load())

  useEffect(() => {
    if (data?.snapshot && !initialised.current) {
      initialised.current = true
      const p = data.snapshot.params
      if (p.preset) setPreset(p.preset)
      if (p.seed != null) setSeed(p.seed)
      setHotspots(p.hotspots ?? [])
    }
  }, [data])

  if (!data || !config) return <Loading error={error} retry={load} />
  const apply = async () => {
    setBusy(true)
    try {
      await post('/admin/traffic', { preset, seed, hotspots })
      toast.success('Traffic snapshot applied — active routes are being recalculated')
      void load()
      void reloadConfig()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4">
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <SimulatedBadge label="Simulated traffic" />
          <p className="mt-1.5">{data.note} Changing it re-weights road edges and immediately re-runs Dijkstra for every active vehicle; the snapshot id is stored with each route calculation.</p>
        </div>
        <div className="card space-y-3 p-4">
          <p className="text-sm font-semibold">Active snapshot</p>
          {data.snapshot ? (
            <div className="text-sm">
              <p className="font-medium">#{data.snapshot.id} · {data.snapshot.label}</p>
              <p className="text-xs text-slate-500">{humanize(data.snapshot.source)} · {data.snapshot.congestedEdgeCount} slowed edges · since {formatDateTime(data.snapshot.createdAt)}</p>
            </div>
          ) : <p className="text-sm text-slate-500">None</p>}
          <div className="grid gap-1.5">
            {PRESETS.map((p) => (
              <label key={p.id} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm ${preset === p.id ? 'border-slate-900 bg-slate-50' : 'border-slate-200'}`}>
                <input type="radio" name="preset" className="mt-1" checked={preset === p.id} onChange={() => setPreset(p.id)} />
                <span><span className="font-medium">{p.label}</span><span className="block text-xs text-slate-500">{p.hint}</span></span>
              </label>
            ))}
          </div>
          <Field label="Random seed" hint="Same seed + preset = same traffic pattern (reproducible experiments)."><input className="input" type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></Field>
          <div>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Incident hotspots ({hotspots.length}/10)</p>
              <button className={`btn-sm ${addMode ? 'btn-dark' : 'btn-outline'}`} onClick={() => setAddMode(!addMode)}><TrafficCone className="h-4 w-4" /> {addMode ? 'Click the map…' : 'Add'}</button>
            </div>
            <div className="mt-2 space-y-1.5">
              {hotspots.map((h, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span className="flex-1">{h.label ?? `Hotspot ${i + 1}`}</span>
                  <select className="input w-24 py-1 text-xs" value={h.factor} onChange={(e) => setHotspots(hotspots.map((x, j) => (j === i ? { ...x, factor: Number(e.target.value) } : x)))} aria-label="Speed factor">
                    <option value={0.15}>Blocked</option><option value={0.3}>Severe</option><option value={0.5}>Heavy</option><option value={0.75}>Slow</option>
                  </select>
                  <select className="input w-24 py-1 text-xs" value={h.radiusM} onChange={(e) => setHotspots(hotspots.map((x, j) => (j === i ? { ...x, radiusM: Number(e.target.value) } : x)))} aria-label="Radius">
                    {[150, 300, 500, 800, 1200].map((r) => <option key={r} value={r}>{r} m</option>)}
                  </select>
                  <button className="text-red-600" onClick={() => setHotspots(hotspots.filter((_, j) => j !== i))} aria-label="Remove hotspot"><XCircle className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </div>
          <button className="btn-dark w-full" onClick={apply} disabled={busy}>{busy && <Spinner />} Apply traffic snapshot</button>
          {data.externalComparisonAvailable && <p className="text-xs text-slate-500">An external traffic provider is configured for ETA comparison only (labelled on the routes API); it never replaces the in-house Dijkstra routing.</p>}
        </div>
      </div>
      <div className="card overflow-hidden lg:col-span-2">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-sm">
          <span className="font-semibold">Congestion overlay ({data.congested.length} edges at ≤70% of free-flow speed)</span>
          <span className="flex items-center gap-2 text-xs text-slate-500"><i className="inline-block h-1 w-4 bg-amber-500" /> slow <i className="inline-block h-1 w-4 bg-orange-600" /> heavy <i className="inline-block h-1 w-4 bg-red-700" /> severe</span>
        </div>
        <div className={`h-[560px] ${addMode ? 'cursor-crosshair' : ''}`}>
          <MapView bounds={config.network.bounds}>
            <NetworkBoundary bounds={config.network.bounds} />
            <HotspotPicker active={addMode} onPick={(p) => { setHotspots([...hotspots, { ...p, radiusM: 500, factor: 0.3, label: `Hotspot ${hotspots.length + 1}` }].slice(0, 10)); setAddMode(false) }} />
            {data.congested.map((e) => <Polyline key={e.id} positions={e.geometry} pathOptions={{ color: trafficColor(e.factor), weight: 4, opacity: 0.85 }} />)}
            {hotspots.map((h, i) => (
              <Circle key={i} center={[h.lat, h.lng]} radius={h.radiusM} pathOptions={{ color: '#7c3aed', dashArray: '6 6', weight: 2, fillOpacity: 0.08 }}>
                <Popup>{h.label} · speed ×{h.factor}</Popup>
              </Circle>
            ))}
          </MapView>
        </div>
      </div>
    </div>
  )
}

function HotspotPicker({ active, onPick }: { active: boolean; onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => active && onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  return null
}

// ------------------------------------------------------------------------------------------------ Audit

function AuditPanel() {
  const { data, error, load } = useLoader<AuditRow[]>('/admin/audit-logs?limit=200')
  if (!data) return <Loading error={error} retry={load} />
  return (
    <div className="card overflow-x-auto">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5"><p className="text-sm font-semibold">Most recent 200 actions</p><button className="btn-ghost btn-sm" onClick={load}>Refresh</button></div>
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-2">Time</th><th className="px-4 py-2">Actor</th><th className="px-4 py-2">Action</th><th className="px-4 py-2">Entity</th><th className="px-4 py-2">Details</th></tr></thead>
        <tbody>
          {data.map((l) => (
            <tr key={l.id} className="border-t border-slate-100 align-top">
              <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-500">{formatDateTime(l.createdAt)}</td>
              <td className="px-4 py-2">{l.actor}</td>
              <td className="px-4 py-2 font-mono text-xs">{l.action}</td>
              <td className="px-4 py-2 text-xs">{l.entityType}{l.entityId != null && ` #${l.entityId}`}</td>
              <td className="max-w-md truncate px-4 py-2 font-mono text-[11px] text-slate-500" title={JSON.stringify(l.details)}>{Object.keys(l.details).length ? JSON.stringify(l.details) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ------------------------------------------------------------------------------------------------

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('overview')
  const [pending, setPending] = useState(0)
  const loadPending = useCallback(() => get<AdminOrg[]>('/admin/providers?status=PENDING_VERIFICATION').then((l) => setPending(l.length)).catch(() => undefined), [])
  useEffect(() => {
    void loadPending()
  }, [loadPending])
  useSocketEvent<{ type: string }>('admin:activity', (a) => {
    if (a.type === 'PROVIDER_REGISTERED') toast.info('New provider registration awaiting verification')
    void loadPending()
  })

  const tabs: { id: Tab; label: string; count?: number; icon: typeof Activity }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'verification', label: 'Verification', count: pending, icon: ShieldAlert },
    { id: 'providers', label: 'Providers', icon: Building2 },
    { id: 'requests', label: 'Requests', icon: ClipboardList },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'categories', label: 'Services', icon: Layers },
    { id: 'traffic', label: 'Traffic simulation', icon: CarFront },
    { id: 'audit', label: 'Audit log', icon: ScrollText },
  ]
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Administration</h1>
        <p className="text-sm text-slate-500">Verify providers, monitor requests, configure services and control the traffic simulation.</p>
      </div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'overview' && <Overview goTo={setTab} />}
      {tab === 'verification' && <ProvidersPanel pendingOnly />}
      {tab === 'providers' && <ProvidersPanel pendingOnly={false} />}
      {tab === 'requests' && <RequestsPanel />}
      {tab === 'users' && <UsersPanel />}
      {tab === 'categories' && <CategoriesPanel />}
      {tab === 'traffic' && <TrafficPanel />}
      {tab === 'audit' && <AuditPanel />}
    </div>
  )
}
