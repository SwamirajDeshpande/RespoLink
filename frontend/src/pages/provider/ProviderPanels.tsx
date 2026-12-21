import { Home, Plus, Save, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { LocationPicker, MapView } from '../../components/map/MapView'
import { AvailabilityBadge, Badge, CapabilityChips, EmptyState, ErrorState, Field, Modal, Spinner } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { errorMessage, get, post, put } from '../../services/api'
import type { Facility, LatLng, Organization, Resource, Unit, User } from '../../types'
import { formatDateTime, formatEta, humanize, timeAgo } from '../../utils/format'

// ---------------------------------------------------------------- Fleet

export function FleetPanel({ units, org, me, reload }: { units: Unit[]; org: Organization; me: User; reload: () => void }) {
  const { categories } = useApp()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ callSign: '', unitType: '', categoryCode: '', capabilities: [] as string[] })
  const [base, setBase] = useState<LatLng | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const canManage = ['OWNER', 'DISPATCHER'].includes(me.staff!.staffRole)
  const unitCategories = categories.filter((c) => c.dispatchMode === 'UNIT' && c.code === c.fulfilledBy && org.services.some((s) => s.code === c.code))
  const catCaps = categories.find((c) => c.code === form.categoryCode)?.capabilities ?? []

  const create = async (e: FormEvent) => {
    e.preventDefault()
    if (!base) return toast.error('Tap the map to set the base location')
    setBusy('create')
    try {
      await post('/units', { ...form, baseLat: base.lat, baseLng: base.lng })
      toast.success('Unit added')
      setOpen(false)
      reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const act = async (u: Unit, fn: () => Promise<unknown>, key: string) => {
    setBusy(`${u.id}${key}`)
    try {
      await fn()
      reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">{units.length} vehicle(s). Unit status controls whether a vehicle can be offered new requests.</p>
        {canManage && unitCategories.length > 0 && <button className="btn-dark btn-sm" onClick={() => { setForm({ callSign: '', unitType: '', categoryCode: unitCategories[0].code, capabilities: [] }); setOpen(true) }}><Plus className="h-4 w-4" /> Add vehicle</button>}
      </div>
      {units.length === 0 && <EmptyState title="No vehicles yet">{unitCategories.length ? 'Add your first vehicle to start receiving requests.' : 'Your organisation provides facility-based services only.'}</EmptyState>}
      <div className="grid gap-3 md:grid-cols-2">
        {units.map((u) => (
          <div key={u.id} className="card p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-ink">{u.callSign}</p>
                <p className="text-sm text-slate-500">{u.unitType}</p>
              </div>
              <AvailabilityBadge status={u.status} />
            </div>
            <div className="mt-2"><CapabilityChips codes={u.capabilities} /></div>
            <p className="mt-2 text-xs text-slate-400">Location: {humanize(u.locationSource)} · {timeAgo(u.locationUpdatedAt)} {u.simulating && '· simulating'}</p>
            {u.activeAssignment && <p className="mt-1 text-xs font-medium text-blue-700">On assignment {u.activeAssignment.publicCode} ({humanize(u.activeAssignment.status)})</p>}
            {!u.activeAssignment && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(['AVAILABLE', 'UNAVAILABLE', 'OFFLINE'] as const).filter((s) => s !== u.status).map((s) => (
                  <button key={s} className="btn-outline btn-sm" disabled={!!busy} onClick={() => act(u, () => put(`/units/${u.id}/status`, { status: s }), s)}>
                    {busy === `${u.id}${s}` && <Spinner />} Set {humanize(s).toLowerCase()}
                  </button>
                ))}
                <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => act(u, () => post(`/units/${u.id}/return-to-base`), 'base')} title="Move the vehicle marker back to its base (demo convenience)">
                  <Home className="h-3.5 w-3.5" /> Return to base
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add vehicle" size="max-w-2xl">
        <form onSubmit={create} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Call sign"><input className="input" required value={form.callSign} onChange={(e) => setForm({ ...form, callSign: e.target.value })} placeholder="AMB-104" /></Field>
            <Field label="Type"><input className="input" required value={form.unitType} onChange={(e) => setForm({ ...form, unitType: e.target.value })} placeholder="ALS ambulance" /></Field>
            <Field label="Service">
              <select className="input" value={form.categoryCode} onChange={(e) => setForm({ ...form, categoryCode: e.target.value, capabilities: [] })}>
                {unitCategories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {catCaps.map((c) => {
              const on = form.capabilities.includes(c.code)
              return <button type="button" key={c.code} onClick={() => setForm({ ...form, capabilities: on ? form.capabilities.filter((x) => x !== c.code) : [...form.capabilities, c.code] })} className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300'}`}>{c.label}</button>
            })}
          </div>
          <div className="h-56 overflow-hidden rounded-xl border border-slate-200">
            <MapView center={{ lat: org.lat, lng: org.lng }} zoom={14}><LocationPicker value={base} onChange={setBase} /></MapView>
          </div>
          <p className="text-xs text-slate-500">Tap the map to set the vehicle’s base location.</p>
          <button className="btn-dark w-full" disabled={busy === 'create'}>{busy === 'create' && <Spinner />} Add vehicle</button>
        </form>
      </Modal>
    </div>
  )
}

// ---------------------------------------------------------------- Facilities

const RESOURCE_STATES: Resource['status'][] = ['AVAILABLE', 'LIMITED', 'UNAVAILABLE', 'UNKNOWN']

export function FacilitiesPanel({ me }: { me: User }) {
  const [items, setItems] = useState<Facility[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<number, Resource[]>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [newRes, setNewRes] = useState<Record<number, { code: string; label: string }>>({})
  const canEdit = ['OWNER', 'FACILITY_STAFF'].includes(me.staff!.staffRole)

  const load = useCallback(async () => {
    try {
      const f = await get<Facility[]>('/facilities')
      setItems(f)
      setDrafts(Object.fromEntries(f.map((x) => [x.id, x.resources])))
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const save = async (f: Facility) => {
    setBusy(f.id)
    try {
      await put(`/facilities/${f.id}/resources`, { resources: drafts[f.id] })
      toast.success('Availability published')
      void load()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }
  const setStatus = async (f: Facility, status: Facility['status']) => {
    try {
      await put(`/facilities/${f.id}`, { status })
      void load()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!items) return <Spinner />
  if (!items.length) return <EmptyState title="No facilities">Facilities (hospitals, stations, blood banks) registered by your organisation appear here.</EmptyState>
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Resource status is <b>declared by your staff</b> and shown to users with its last-updated time. Keep it current; ResponLink never invents capacity figures.</p>
      {items.map((f) => (
        <div key={f.id} className="card space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-ink">{f.name}</p>
              <p className="text-sm text-slate-500">{f.facilityType} · {f.address}</p>
            </div>
            <div className="flex items-center gap-2">
              <AvailabilityBadge status={f.status} />
              {canEdit && (
                <select className="input py-1.5 text-xs" value={f.status} onChange={(e) => setStatus(f, e.target.value as Facility['status'])} aria-label="Facility status">
                  <option value="OPEN">Open</option><option value="DIVERTING">Diverting</option><option value="CLOSED">Closed</option>
                </select>
              )}
            </div>
          </div>
          <CapabilityChips codes={f.specialties} />
          {f.hasEmergencyDept && <Badge tone="bg-red-50 text-red-700 border-red-200">Emergency department</Badge>}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <tbody>
                {(drafts[f.id] ?? []).map((r, i) => (
                  <tr key={r.code} className="border-b border-slate-100 last:border-0">
                    <td className="px-3 py-2 font-medium">{r.label}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        {RESOURCE_STATES.map((s) => (
                          <button key={s} disabled={!canEdit} onClick={() => setDrafts({ ...drafts, [f.id]: drafts[f.id].map((x, j) => (j === i ? { ...x, status: s } : x)) })}
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold ${r.status === s ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                            {humanize(s)}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <input className="input w-32" placeholder="CODE" value={newRes[f.id]?.code ?? ''} onChange={(e) => setNewRes({ ...newRes, [f.id]: { ...(newRes[f.id] ?? { label: '' }), code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') } })} />
              <input className="input flex-1" placeholder="Resource label (e.g. ICU beds)" value={newRes[f.id]?.label ?? ''} onChange={(e) => setNewRes({ ...newRes, [f.id]: { ...(newRes[f.id] ?? { code: '' }), label: e.target.value } })} />
              <button className="btn-outline btn-sm" onClick={() => {
                const n = newRes[f.id]
                if (!n?.code || !n.label) return
                setDrafts({ ...drafts, [f.id]: [...(drafts[f.id] ?? []), { code: n.code, label: n.label, status: 'UNKNOWN' }] })
                setNewRes({ ...newRes, [f.id]: { code: '', label: '' } })
              }}><Plus className="h-4 w-4" /> Add resource</button>
              <button className="btn-dark btn-sm ml-auto" onClick={() => save(f)} disabled={busy === f.id}>{busy === f.id ? <Spinner /> : <Save className="h-4 w-4" />} Publish update</button>
            </div>
          )}
          <p className="text-xs text-slate-400">Last updated {formatDateTime(f.resourcesUpdatedAt)} ({timeAgo(f.resourcesUpdatedAt)})</p>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- Staff

interface StaffRow { id: number; userId: number; name: string; email: string; phone: string | null; staffRole: string; status: string; unit: string | null }

export function StaffPanel({ me }: { me: User }) {
  const [rows, setRows] = useState<StaffRow[] | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', staffRole: 'DISPATCHER' })
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => setRows(await get<StaffRow[]>('/providers/staff')), [])
  useEffect(() => {
    void load()
  }, [load])
  const create = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await post('/providers/staff', { ...form, phone: form.phone || null })
      toast.success('Staff account created')
      setOpen(false)
      void load()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">Owners manage the organisation, dispatchers handle requests, drivers operate their assigned vehicle, facility staff update resources.</p>
        {me.staff!.staffRole === 'OWNER' && <button className="btn-dark btn-sm" onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" /> Add staff</button>}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Vehicle</th></tr></thead>
          <tbody>
            {rows?.map((r) => (
              <tr key={r.id} className="border-t border-slate-100"><td className="px-4 py-2 font-medium">{r.name}</td><td className="px-4 py-2"><Badge>{humanize(r.staffRole)}</Badge></td><td className="px-4 py-2 text-slate-500">{r.email}</td><td className="px-4 py-2">{r.unit ?? '—'}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add staff member">
        <form onSubmit={create} className="space-y-3">
          <Field label="Name"><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Email"><input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Role">
            <select className="input" value={form.staffRole} onChange={(e) => setForm({ ...form, staffRole: e.target.value })}>
              <option value="DISPATCHER">Dispatcher</option><option value="DRIVER">Driver / responding unit</option><option value="FACILITY_STAFF">Facility staff</option>
            </select>
          </Field>
          <Field label="Temporary password" hint="8+ characters with a letter and a number."><input className="input" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <button className="btn-dark w-full" disabled={busy}>{busy && <Spinner />} Create account</button>
        </form>
      </Modal>
    </div>
  )
}

// ---------------------------------------------------------------- History

interface HistoryRow { offerId: number; offerStatus: string; rank: number; offeredAt: string; respondedAt: string | null; reason: string | null; etaSeconds: number | null; requestId: number; publicCode: string; requestStatus: string; category: string; address: string | null; unitCallSign: string | null; completedAt: string | null }

export function HistoryPanel() {
  const [rows, setRows] = useState<HistoryRow[] | null>(null)
  useEffect(() => {
    get<HistoryRow[]>('/providers/requests').then(setRows).catch(() => setRows([]))
  }, [])
  if (!rows) return <Spinner />
  if (!rows.length) return <EmptyState title="No history yet">Every request offered to your organisation is recorded here.</EmptyState>
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-2">Request</th><th className="px-4 py-2">Service</th><th className="px-4 py-2">Your response</th><th className="px-4 py-2">Unit</th><th className="px-4 py-2">ETA</th><th className="px-4 py-2">Outcome</th><th className="px-4 py-2">Offered</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.offerId} className="border-t border-slate-100">
              <td className="px-4 py-2 font-mono text-xs">{r.publicCode}</td>
              <td className="px-4 py-2">{humanize(r.category)}</td>
              <td className="px-4 py-2"><AvailabilityBadge status={r.offerStatus === 'ACCEPTED' ? 'AVAILABLE' : r.offerStatus === 'PENDING' ? 'LIMITED' : 'OFFLINE'} /> <span className="text-xs">{humanize(r.offerStatus)}</span>{r.reason && <span className="block text-[11px] text-slate-400">{r.reason}</span>}</td>
              <td className="px-4 py-2">{r.unitCallSign ?? '—'}</td>
              <td className="px-4 py-2">{formatEta(r.etaSeconds)}</td>
              <td className="px-4 py-2">{humanize(r.requestStatus)}</td>
              <td className="px-4 py-2 text-xs text-slate-500">{formatDateTime(r.offeredAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---------------------------------------------------------------- Organisation

export function OrganizationPanel({ org, me, reload }: { org: Organization; me: User; reload: () => void }) {
  const [form, setForm] = useState({ name: org.name, description: org.description, address: org.address, phone: org.phone, email: org.email, operatingHours: org.operatingHours })
  const [busy, setBusy] = useState(false)
  const isOwner = me.staff!.staffRole === 'OWNER'
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await put('/providers/profile', form)
      toast.success('Organisation updated')
      reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={save} className="card grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Name"><input className="input" disabled={!isOwner} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
      <Field label="Phone"><input className="input" disabled={!isOwner} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
      <Field label="Email"><input className="input" disabled={!isOwner} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
      <Field label="Operating hours"><input className="input" disabled={!isOwner} value={form.operatingHours} onChange={(e) => setForm({ ...form, operatingHours: e.target.value })} /></Field>
      <Field label="Address" className="sm:col-span-2"><input className="input" disabled={!isOwner} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
      <Field label="Description" className="sm:col-span-2"><textarea className="input" disabled={!isOwner} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      <div className="text-sm text-slate-600 sm:col-span-2">
        <p><b>Services:</b> {org.services.map((s) => s.name).join(', ')}</p>
        <p><b>Licence:</b> {org.licenseNumber ?? '—'} · <b>Coverage:</b> {org.serviceAreas.map((a) => `${a.radiusKm} km`).join(', ')}</p>
        <p><b>Verification:</b> {humanize(org.verificationStatus)} {org.verifiedAt && `on ${formatDateTime(org.verifiedAt)}`} {org.verificationNote && `— “${org.verificationNote}”`}</p>
      </div>
      {isOwner && <button className="btn-dark sm:col-span-2" disabled={busy}>{busy ? <Spinner /> : <Save className="h-4 w-4" />} Save changes</button>}
    </form>
  )
}
