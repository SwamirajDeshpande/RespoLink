import { ArrowRight, BadgeCheck, Building2, Clock3, MapPinned, Phone, Radio, Route as RouteIcon, Search, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Marker, Popup } from 'react-leaflet'
import { Link, useNavigate } from 'react-router'
import { MapView, NetworkBoundary, pinIcon } from '../components/map/MapView'
import { DemoBadge, iconFor, Skeleton } from '../components/ui'
import { useApp } from '../context/AppContext'
import { Disclaimer } from '../layouts/AppShell'
import { get } from '../services/api'
import type { MapLayer } from '../types'
import { telHref } from '../utils/format'

export default function LandingPage() {
  const { categories, config, user } = useApp()
  const [layer, setLayer] = useState<MapLayer | null>(null)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    get<MapLayer>('/services/map-layer').then(setLayer).catch(() => setLayer({ facilities: [], units: [] }))
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return categories
    return categories.filter((c) => `${c.name} ${c.description} ${c.capabilities.map((x) => x.label).join(' ')}`.toLowerCase().includes(q))
  }, [categories, query])

  const primary = config?.emergencyNumbers[0] ?? { number: '112', label: 'Emergency' }
  const available = layer?.units.filter((u) => u.status === 'AVAILABLE').length ?? 0

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-white to-slate-50">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-10 pb-12 lg:grid-cols-2 lg:pt-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> {available} responder units available now
            </span>
            <h1 className="mt-5 text-4xl leading-tight font-bold tracking-tight text-ink sm:text-5xl">
              The right emergency help, <span className="text-brand-600">fastest</span>.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-slate-600">
              ResponLink connects you with verified ambulances, hospitals, fire, police and roadside services, recommends the one that can reach you soonest by road, and lets you track it live.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link to="/emergency" className="btn-primary px-6 py-3.5 text-base">
                Request emergency help <ArrowRight className="h-5 w-5" />
              </Link>
              <a href={telHref(primary.number)} className="btn-outline px-6 py-3.5 text-base">
                <Phone className="h-5 w-5 text-brand-600" /> Call {primary.number}
              </a>
            </div>
            <p className="mt-3 text-xs text-slate-500">No account needed in an emergency — you can request help as a guest.</p>

            <div className="mt-8">
              <label className="relative block max-w-xl">
                <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className="input pl-9" placeholder="Search services, e.g. “ventilator”, “towing”, “burns”" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search services" />
              </label>
            </div>
          </div>

          <div className="card relative h-80 overflow-hidden lg:h-auto lg:min-h-[420px]">
            {config ? (
              <MapView bounds={config.network.bounds} zoom={13} className="absolute inset-0">
                <NetworkBoundary bounds={config.network.bounds} />
                {layer?.facilities.map((f) => (
                  <Marker key={`f${f.id}`} position={[f.lat, f.lng]} icon={pinIcon(f.category, { square: true, size: 28 })}>
                    <Popup>
                      <b>{f.name}</b>
                      <br />
                      {f.facilityType} {f.isDemo && '· demo data'}
                    </Popup>
                  </Marker>
                ))}
                {layer?.units.map((u) => (
                  <Marker key={`u${u.id}`} position={[u.lat, u.lng]} icon={pinIcon(u.category, { size: 24, muted: u.status !== 'AVAILABLE' })}>
                    <Popup>
                      <b>{u.callSign}</b> · {u.orgName}
                      <br />
                      {u.unitType} — {u.status.toLowerCase()}
                    </Popup>
                  </Marker>
                ))}
              </MapView>
            ) : (
              <Skeleton className="absolute inset-0" />
            )}
            <div className="pointer-events-none absolute top-3 left-3 z-[500] flex gap-2">
              <span className="rounded-lg bg-white/95 px-2.5 py-1 text-xs font-semibold shadow">Live provider map</span>
              {config?.appMode === 'demo' && <DemoBadge label="Fictional demo providers" />}
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-ink">What do you need?</h2>
            <p className="text-slate-600">Choose a service to see available providers ranked by estimated arrival time.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {categories.length === 0 && Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-32" />)}
          {filtered.map((c) => {
            const Icon = iconFor(c.icon)
            return (
              <button
                key={c.code}
                onClick={() => navigate(`/emergency?category=${c.code}`)}
                className="card group flex flex-col items-start p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: c.color }}>
                  <Icon className="h-6 w-6" />
                </span>
                <span className="mt-3 font-semibold text-ink">{c.name}</span>
                <span className="mt-1 text-sm text-slate-500">{c.description}</span>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 opacity-80 group-hover:opacity-100">
                  Find help <ArrowRight className="h-4 w-4" />
                </span>
              </button>
            )
          })}
          {categories.length > 0 && filtered.length === 0 && <p className="text-sm text-slate-500">No service matches “{query}”.</p>}
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14">
          <h2 className="text-2xl font-bold text-ink">How it works</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-4">
            {[
              { icon: MapPinned, title: 'Share your location', text: 'Use GPS with your permission, search an address, or drop a pin on the map.' },
              { icon: RouteIcon, title: 'We compare real road routes', text: 'Every eligible provider is routed over the actual road network by estimated travel time — not straight-line distance.' },
              { icon: BadgeCheck, title: 'Verified, capable, available', text: 'Only admin-verified providers that are available and have the capabilities you need are recommended.' },
              { icon: Radio, title: 'Track the response live', text: 'See acceptance instantly, follow the vehicle on the map, and watch the ETA update.' },
            ].map((s, i) => (
              <div key={s.title}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <s.icon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-xs font-semibold text-slate-400">STEP {i + 1}</p>
                <p className="font-semibold text-ink">{s.title}</p>
                <p className="mt-1 text-sm text-slate-600">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Providers */}
      <section className="mx-auto max-w-7xl px-4 py-14">
        <div className="grid items-center gap-8 rounded-3xl bg-ink p-8 text-white md:grid-cols-2 md:p-12">
          <div>
            <h2 className="text-2xl font-bold">Run an emergency service?</h2>
            <p className="mt-2 text-slate-300">
              Hospitals, ambulance operators, fire &amp; rescue, roadside assistance and other eligible organisations can register, get verified, manage availability, and receive requests in real time.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/provider/register" className="btn bg-white text-ink hover:bg-slate-100">
                <Building2 className="h-4 w-4" /> Register your organisation
              </Link>
              {!user && <Link to="/login" className="btn border border-white/30 text-white hover:bg-white/10">Provider sign in</Link>}
            </div>
          </div>
          <ul className="grid gap-3 text-sm text-slate-200">
            {[
              [ShieldCheck, 'Admin verification before you appear to the public'],
              [Clock3, 'Live availability with “last updated” timestamps'],
              [Radio, 'Instant request notifications, accept or decline'],
              [MapPinned, 'Fleet tracking with GPS or simulation for training'],
            ].map(([Icon, text]) => {
              const I = Icon as typeof ShieldCheck
              return (
                <li key={text as string} className="flex items-center gap-3 rounded-xl bg-white/5 px-4 py-3">
                  <I className="h-5 w-5 text-brand-500" /> {text as string}
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      <Disclaimer />
    </div>
  )
}
