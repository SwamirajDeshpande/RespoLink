import { Building2, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Circle } from 'react-leaflet'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { LocationPicker, MapView, NetworkBoundary } from '../../components/map/MapView'
import { ErrorState, Field, Spinner } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { errorMessage, post } from '../../services/api'
import type { LatLng, User } from '../../types'

export default function ProviderRegisterPage() {
  const { categories, config, adoptSession } = useApp()
  const navigate = useNavigate()
  const [org, setOrg] = useState({ name: '', orgType: '', licenseNumber: '', description: '', address: '', phone: '', email: '', operatingHours: '24x7', coverageRadiusKm: 10 })
  const [pos, setPos] = useState<LatLng | null>(null)
  const [services, setServices] = useState<Record<string, string[]>>({})
  const [docs, setDocs] = useState<{ name: string; reference: string }[]>([{ name: 'Registration / licence certificate', reference: '' }])
  const [owner, setOwner] = useState({ name: '', email: '', phone: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleService = (code: string) => {
    const next = { ...services }
    if (next[code]) delete next[code]
    else next[code] = []
    setServices(next)
  }
  const toggleCap = (code: string, cap: string) => {
    const list = services[code] ?? []
    setServices({ ...services, [code]: list.includes(cap) ? list.filter((c) => c !== cap) : [...list, cap] })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!pos) return setError('Choose your organisation’s location on the map.')
    if (!Object.keys(services).length) return setError('Select at least one service you provide.')
    setBusy(true)
    try {
      const d = await post<{ accessToken: string; refreshToken: string; user: User }>('/providers/register', {
        organization: {
          ...org,
          orgType: org.orgType,
          licenseNumber: org.licenseNumber || null,
          lat: pos.lat,
          lng: pos.lng,
          services: Object.entries(services).map(([categoryCode, capabilities]) => ({ categoryCode, capabilities })),
          documents: docs.filter((d) => d.name && d.reference),
        },
        owner,
      })
      adoptSession(d)
      toast.success('Registration submitted. An administrator will verify your organisation.')
      navigate('/provider')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const selectable = categories.filter((c) => c.code === c.fulfilledBy)

  return (
    <form onSubmit={submit} className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-ink"><Building2 className="h-6 w-6" /> Register your organisation</h1>
        <p className="text-slate-600">New organisations start as <b>pending verification</b>. You will not appear to the public or receive requests until an administrator approves your registration.</p>
      </div>
      {error && <ErrorState message={error} />}

      <section className="card space-y-4 p-6">
        <h2 className="font-semibold">Organisation</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Organisation name"><input className="input" required minLength={3} value={org.name} onChange={(e) => setOrg({ ...org, name: e.target.value })} /></Field>
          <Field label="Organisation type">
            <select className="input" required value={org.orgType} onChange={(e) => { setOrg({ ...org, orgType: e.target.value }); if (e.target.value && !services[e.target.value]) setServices({ ...services, [e.target.value]: [] }) }}>
              <option value="">Select…</option>
              {selectable.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Registration / licence number" hint="Where applicable."><input className="input" value={org.licenseNumber} onChange={(e) => setOrg({ ...org, licenseNumber: e.target.value })} /></Field>
          <Field label="Operating hours"><input className="input" value={org.operatingHours} onChange={(e) => setOrg({ ...org, operatingHours: e.target.value })} /></Field>
          <Field label="Public contact number"><input className="input" type="tel" required value={org.phone} onChange={(e) => setOrg({ ...org, phone: e.target.value })} /></Field>
          <Field label="Organisation email"><input className="input" type="email" required value={org.email} onChange={(e) => setOrg({ ...org, email: e.target.value })} /></Field>
        </div>
        <Field label="Description"><textarea className="input min-h-[70px]" value={org.description} onChange={(e) => setOrg({ ...org, description: e.target.value })} /></Field>
        <Field label="Address"><input className="input" required minLength={5} value={org.address} onChange={(e) => setOrg({ ...org, address: e.target.value })} /></Field>
        <div>
          <span className="label">Location and coverage area — tap the map to place your base</span>
          <div className="h-72 overflow-hidden rounded-xl border border-slate-200">
            {config && (
              <MapView bounds={config.network.bounds} zoom={13}>
                <NetworkBoundary bounds={config.network.bounds} />
                <LocationPicker value={pos} onChange={setPos} />
                {pos && <Circle center={[pos.lat, pos.lng]} radius={org.coverageRadiusKm * 1000} pathOptions={{ color: '#dc2626', weight: 1, fillOpacity: 0.06 }} />}
              </MapView>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-slate-500">{pos ? `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : 'No location selected'}</span>
            <label className="ml-auto flex items-center gap-2">Coverage radius
              <input className="input w-24" type="number" min={0.5} max={200} step={0.5} value={org.coverageRadiusKm} onChange={(e) => setOrg({ ...org, coverageRadiusKm: Number(e.target.value) })} /> km
            </label>
          </div>
        </div>
      </section>

      <section className="card space-y-3 p-6">
        <h2 className="font-semibold">Services and capabilities</h2>
        {selectable.map((c) => (
          <div key={c.code} className={`rounded-xl border p-3 ${services[c.code] ? 'border-slate-900' : 'border-slate-200'}`}>
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={!!services[c.code]} onChange={() => toggleService(c.code)} /> {c.name}
            </label>
            {services[c.code] && c.capabilities.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 pl-6">
                {c.capabilities.map((cap) => {
                  const on = services[c.code].includes(cap.code)
                  return (
                    <button type="button" key={cap.code} onClick={() => toggleCap(c.code, cap.code)} className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>
                      {cap.label}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ))}
        <p className="text-xs text-slate-500">Vehicles, facilities and their individual capabilities can be added from your console after registering.</p>
      </section>

      <section className="card space-y-3 p-6">
        <h2 className="font-semibold">Verification documents</h2>
        <p className="text-xs text-slate-500">Provide a reference (document number or a link to a hosted copy) for each document. File upload is not part of this prototype.</p>
        {docs.map((d, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input className="input" placeholder="Document name" value={d.name} onChange={(e) => setDocs(docs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <input className="input" placeholder="Reference / link" value={d.reference} onChange={(e) => setDocs(docs.map((x, j) => (j === i ? { ...x, reference: e.target.value } : x)))} />
            <button type="button" className="btn-ghost" onClick={() => setDocs(docs.filter((_, j) => j !== i))} aria-label="Remove document"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        <button type="button" className="btn-outline btn-sm" onClick={() => setDocs([...docs, { name: '', reference: '' }])}><Plus className="h-4 w-4" /> Add document</button>
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="font-semibold">Authorised account owner</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input className="input" required minLength={2} value={owner.name} onChange={(e) => setOwner({ ...owner, name: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" type="tel" required value={owner.phone} onChange={(e) => setOwner({ ...owner, phone: e.target.value })} /></Field>
          <Field label="Sign-in email"><input className="input" type="email" required value={owner.email} onChange={(e) => setOwner({ ...owner, email: e.target.value })} /></Field>
          <Field label="Password" hint="8+ characters with a letter and a number."><input className="input" type="password" required minLength={8} value={owner.password} onChange={(e) => setOwner({ ...owner, password: e.target.value })} /></Field>
        </div>
      </section>

      <button className="btn-dark w-full py-3.5 text-base" disabled={busy}>{busy && <Spinner />} Submit for verification</button>
    </form>
  )
}
