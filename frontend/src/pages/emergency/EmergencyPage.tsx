import { AlertTriangle, ChevronDown, Crosshair, Info, Loader2, MapPin, Phone, Search, Send, Sparkles, Star } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Marker, Popup } from 'react-leaflet'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FitBounds, LocationPicker, MapView, NetworkBoundary, RouteLine, pinIcon } from '../../components/map/MapView'
import {
  AvailabilityBadge, CapabilityChips, CardSkeleton, ConfirmDialog, DemoBadge, EmptyState, ErrorState, Field, SimulatedBadge, Spinner, VerifiedBadge, iconFor,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useCurrentPosition } from '../../hooks/useGeolocation'
import { errorMessage, get, post, saveGuestToken } from '../../services/api'
import type { Category, LatLng, NearbyResult, RankedProvider, RequestView } from '../../types'
import { formatDistance, formatEta, humanize, telHref, timeAgo } from '../../utils/format'

function insideBounds(p: LatLng, b: { south: number; west: number; north: number; east: number }) {
  return p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east
}

function ProviderCard({ p, selected, onSelect, onRequest, highlight, mode }: { p: RankedProvider; selected: boolean; onSelect: () => void; onRequest: () => void; highlight: string[]; mode: 'UNIT' | 'FACILITY' }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => e.key === 'Enter' && onSelect()}
      className={`card cursor-pointer p-4 transition ${selected ? 'ring-2 ring-brand-500' : 'hover:border-slate-300'} ${p.recommended ? 'border-emerald-300 bg-emerald-50/40' : ''}`}
    >
      {p.recommended && (
        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-700 uppercase">
          <Star className="h-3.5 w-3.5 fill-emerald-600 text-emerald-600" /> Recommended
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{p.kind === 'UNIT' ? p.name.split(' · ')[0] : p.name}</p>
          <p className="truncate text-sm text-slate-500">{p.orgName}</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-ink tabular-nums">{formatEta(p.etaSeconds)}</p>
          <p className="text-xs text-slate-500">{formatDistance(p.distanceM)} by road</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {p.verified && <VerifiedBadge />}
        <AvailabilityBadge status={p.status === 'OPEN' ? 'OPEN' : p.availability} />
        {p.isDemo && <DemoBadge />}
      </div>
      <div className="mt-2">
        <CapabilityChips codes={[...p.capabilities, ...p.specialties]} highlight={highlight} />
      </div>
      {p.reason && <p className={`mt-2 text-xs ${p.recommended ? 'text-emerald-800' : 'text-slate-500'}`}>{p.reason}</p>}
      <p className="mt-1 truncate text-xs text-slate-400">
        {p.address} · straight line {formatDistance(p.straightLineM)} · updated {timeAgo(p.updatedAt)}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a href={telHref(p.phone)} onClick={(e) => e.stopPropagation()} className="btn-outline btn-sm py-2">
          <Phone className="h-4 w-4" /> Call
        </a>
        <button
          className={`${p.recommended ? 'btn-primary' : 'btn-dark'} btn-sm py-2`}
          onClick={(e) => {
            e.stopPropagation()
            onRequest()
          }}
        >
          <Send className="h-4 w-4" /> {mode === 'UNIT' ? 'Request' : 'Notify & go'}
        </button>
      </div>
    </div>
  )
}

export default function EmergencyPage() {
  const { categories, config, user } = useApp()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [categoryCode, setCategoryCode] = useState<string>(params.get('category') ?? '')
  const [location, setLocation] = useState<LatLng | null>(null)
  const [address, setAddress] = useState<string>('')
  const [description, setDescription] = useState('')
  const [caps, setCaps] = useState<string[]>([])
  const [specialty, setSpecialty] = useState('')
  const [result, setResult] = useState<NearbyResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<RankedProvider | 'auto' | null>(null)
  const [guest, setGuest] = useState({ name: '', phone: '' })
  const [sending, setSending] = useState(false)
  const [showExcluded, setShowExcluded] = useState(false)
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState<{ label: string; lat: number; lng: number }[] | null>(null)
  const [searching, setSearching] = useState(false)
  const { state: geo, locate } = useCurrentPosition()
  const panelRef = useRef<HTMLDivElement>(null)

  const category: Category | undefined = categories.find((c) => c.code === categoryCode)
  const bounds = config?.network.bounds
  const outside = !!(location && bounds && !insideBounds(location, bounds))

  useEffect(() => {
    if (categoryCode) setParams({ category: categoryCode }, { replace: true })
    setCaps([])
    setSpecialty('')
  }, [categoryCode, setParams])

  const runSearch = useCallback(async () => {
    if (!category || !location || outside) return
    setLoading(true)
    setError(null)
    try {
      const capList = category.dispatchMode === 'FACILITY' && specialty ? [...caps, specialty] : caps
      const r = await get<NearbyResult>('/services/nearby', { lat: location.lat, lng: location.lng, category: category.code, capabilities: capList.join(',') })
      setResult(r)
      setSelectedKey(r.ranked[0]?.key ?? null)
    } catch (err) {
      setError(errorMessage(err))
      setResult(null)
    } finally {
      setLoading(false)
    }
  }, [category, location, caps, specialty, outside])

  // Re-rank automatically whenever the inputs change (debounced).
  useEffect(() => {
    const t = setTimeout(() => void runSearch(), 350)
    return () => clearTimeout(t)
  }, [runSearch])

  const useMyLocation = async () => {
    const p = await locate()
    if (p) {
      setLocation(p)
      setAddress('Current location (GPS)')
    }
  }

  const doAddressSearch = async () => {
    if (search.trim().length < 3) return
    setSearching(true)
    try {
      setSearchResults(await get('/meta/geocode', { q: search }))
    } catch (err) {
      toast.error(errorMessage(err))
      setSearchResults([])
    } finally {
      setSearching(false)
    }
  }

  const selected = result?.ranked.find((r) => r.key === selectedKey) ?? null
  const fitPoints = useMemo(() => {
    const pts: [number, number][] = []
    if (location) pts.push([location.lat, location.lng])
    if (selected) pts.push([selected.position.lat, selected.position.lng])
    return pts
  }, [location, selected])

  const sendRequest = async () => {
    if (!category || !location || !confirm) return
    if (!user && (guest.name.trim().length < 2 || guest.phone.trim().length < 6)) {
      toast.error('Please enter your name and phone number so the provider can reach you.')
      return
    }
    setSending(true)
    try {
      const capList = category.dispatchMode === 'FACILITY' && specialty ? [...caps, specialty] : caps
      const body = {
        categoryCode: category.code,
        location,
        address: address || null,
        description,
        capabilities: capList,
        specialty: category.dispatchMode === 'UNIT' && specialty ? specialty : null,
        preferredKey: confirm === 'auto' ? null : confirm.key,
        guest: user ? null : guest,
      }
      const d = await post<{ request: RequestView; guestToken: string | null }>('/requests', body)
      if (d.guestToken) saveGuestToken(d.request.id, d.guestToken)
      toast.success(d.request.status === 'NO_PROVIDER' ? 'No provider could take the request — call the emergency number.' : 'Request sent')
      navigate(`/requests/${d.request.id}`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSending(false)
      setConfirm(null)
    }
  }

  const hospitalSpecialties = categories.find((c) => c.code === 'HOSPITAL')?.capabilities ?? []

  return (
    <div className="flex flex-col lg:h-[calc(100vh-5.5rem)] lg:flex-row">
      {/* Map */}
      <div className="relative h-[42vh] shrink-0 lg:order-2 lg:h-full lg:flex-1">
        {bounds ? (
          <MapView bounds={bounds} zoom={14}>
            <NetworkBoundary bounds={bounds} />
            <LocationPicker value={location} onChange={(p) => { setLocation(p); setAddress('Pinned on map') }} />
            {result?.excluded.map((e) => (
              <Marker key={e.key} position={[e.position.lat, e.position.lng]} icon={pinIcon(result.category.fulfilledBy, { size: 22, muted: true })}>
                <Popup><b>{e.name}</b><br />Not eligible: {e.reasons.join('; ')}</Popup>
              </Marker>
            ))}
            {result?.ranked.map((r) => (
              <Marker
                key={r.key}
                position={[r.position.lat, r.position.lng]}
                icon={pinIcon(result.category.fulfilledBy, { size: r.key === selectedKey ? 34 : 26, pulse: r.recommended, square: r.kind === 'FACILITY' })}
                eventHandlers={{ click: () => setSelectedKey(r.key) }}
                zIndexOffset={r.key === selectedKey ? 900 : 0}
              >
                <Popup><b>{r.name}</b><br />ETA {formatEta(r.etaSeconds)} · {formatDistance(r.distanceM)}</Popup>
              </Marker>
            ))}
            {result?.ranked.filter((r) => r.key !== selectedKey).map((r) => r.geometry && <RouteLine key={`g${r.key}`} geometry={r.geometry} color="#94a3b8" weight={3} opacity={0.5} />)}
            {selected?.geometry && <RouteLine geometry={selected.geometry} color={selected.recommended ? '#059669' : '#2563eb'} />}
            <FitBounds points={fitPoints} />
          </MapView>
        ) : (
          <div className="skeleton h-full w-full rounded-none" />
        )}
        <div className="pointer-events-none absolute top-3 left-3 z-[500] flex flex-wrap gap-2">
          {!location && <span className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold shadow">Tap the map to set the emergency location</span>}
          {config?.traffic.isSimulated && <SimulatedBadge label="Traffic: simulated" />}
        </div>
      </div>

      {/* Panel */}
      <div ref={panelRef} className="w-full border-slate-200 bg-slate-50 lg:order-1 lg:h-full lg:w-[440px] lg:shrink-0 lg:overflow-y-auto lg:border-r">
        <div className="space-y-5 p-4">
          {/* 1. Category */}
          <section>
            <h2 className="mb-2 text-sm font-bold text-ink">1 · What do you need?</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
              {categories.map((c) => {
                const Icon = iconFor(c.icon)
                const active = c.code === categoryCode
                return (
                  <button
                    key={c.code}
                    onClick={() => setCategoryCode(c.code)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${active ? 'border-transparent text-white shadow' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}`}
                    style={active ? { background: c.color } : undefined}
                    aria-pressed={active}
                  >
                    <Icon className="h-4 w-4 shrink-0" style={active ? undefined : { color: c.color }} />
                    <span className="leading-tight">{c.name}</span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 2. Location */}
          <section>
            <h2 className="mb-2 text-sm font-bold text-ink">2 · Where?</h2>
            <button className="btn-dark w-full py-3" onClick={useMyLocation} disabled={geo.status === 'locating'}>
              {geo.status === 'locating' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />} Use my current location
            </button>
            {geo.status === 'error' && <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">{geo.message}</p>}
            <div className="mt-2 flex gap-2">
              <input className="input" placeholder="Or search an address / landmark" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doAddressSearch()} />
              <button className="btn-outline px-3" onClick={doAddressSearch} disabled={searching} aria-label="Search address">
                {searching ? <Spinner /> : <Search className="h-4 w-4" />}
              </button>
            </div>
            {searchResults && (
              <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {searchResults.length === 0 && <p className="p-3 text-xs text-slate-500">No matches inside the service area. Tap the map instead.</p>}
                {searchResults.map((r) => (
                  <button key={`${r.lat},${r.lng}`} className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-slate-50" onClick={() => { setLocation({ lat: r.lat, lng: r.lng }); setAddress(r.label); setSearchResults(null) }}>
                    {r.label}
                  </button>
                ))}
              </div>
            )}
            {location && (
              <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
                <span>
                  {address || 'Selected location'} · {location.lat.toFixed(5)}, {location.lng.toFixed(5)} <span className="text-slate-400">(drag the pin to adjust)</span>
                </span>
              </p>
            )}
            {outside && (
              <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mr-1 inline h-4 w-4" /> This point is outside the road network loaded for this deployment ({config?.network.name}). Choose a point inside the highlighted area, or call {config?.emergencyNumbers[0]?.number}.
              </div>
            )}
          </section>

          {/* 3. Details */}
          {category && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-ink">3 · Details <span className="font-normal text-slate-400">(optional)</span></h2>
              <Field label={category.dispatchMode === 'FACILITY' ? 'Required services' : 'Required capabilities'}>
                <div className="flex flex-wrap gap-1.5">
                  {category.capabilities.map((c) => {
                    const on = caps.includes(c.code)
                    return (
                      <button key={c.code} type="button" onClick={() => setCaps(on ? caps.filter((x) => x !== c.code) : [...caps, c.code])}
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'}`}>
                        {c.label}
                      </button>
                    )
                  })}
                </div>
              </Field>
              {category.needsDestination && (
                <Field label="Hospital department needed (for destination choice)" hint="Used to suggest a suitable hospital. This is not a diagnosis.">
                  <select className="input" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
                    <option value="">Any emergency department</option>
                    {hospitalSpecialties.filter((s) => s.code !== 'EMERGENCY').map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
                  </select>
                </Field>
              )}
              <Field label="Short description">
                <textarea className="input min-h-[70px]" maxLength={1000} placeholder="e.g. Elderly man collapsed, breathing. 2nd floor, lift available." value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
            </section>
          )}

          {/* 4. Results */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">4 · Best options</h2>
              {result && <span className="text-xs text-slate-500">{result.explanation}</span>}
            </div>
            {!category && <EmptyState icon={Sparkles} title="Choose a service">Pick what you need above to see verified providers ranked by road travel time.</EmptyState>}
            {category && !location && <EmptyState icon={MapPin} title="Set your location">Use GPS, search an address, or tap the map.</EmptyState>}
            {error && <ErrorState message={error} onRetry={runSearch} />}
            {loading && !result && <div className="space-y-3"><CardSkeleton /><CardSkeleton /></div>}
            {result && (
              <div className={`space-y-3 ${loading ? 'opacity-60' : ''}`}>
                {result.ranked.length === 0 ? (
                  <EmptyState icon={AlertTriangle} title="No eligible provider right now">
                    {result.explanation} Please call <a className="font-bold text-brand-700" href={telHref(config?.emergencyNumbers[0]?.number ?? '112')}>{config?.emergencyNumbers[0]?.number ?? '112'}</a>.
                  </EmptyState>
                ) : (
                  <>
                    <button className="btn-primary w-full py-3.5 text-base" onClick={() => setConfirm('auto')}>
                      <Send className="h-5 w-5" /> Send request to best available
                    </button>
                    <p className="flex items-start gap-1.5 text-xs text-slate-500">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> If the first provider declines or doesn’t answer within {config?.offerTimeoutSeconds ?? 60}s, the request automatically moves to the next one.
                    </p>
                    {result.ranked.map((p) => (
                      <ProviderCard key={p.key} p={p} selected={p.key === selectedKey} onSelect={() => setSelectedKey(p.key)} onRequest={() => setConfirm(p)} highlight={caps} mode={result.category.dispatchMode} />
                    ))}
                  </>
                )}
                {result.excluded.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white">
                    <button className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-slate-600" onClick={() => setShowExcluded((s) => !s)}>
                      Not eligible right now ({result.excluded.length})
                      <ChevronDown className={`h-4 w-4 transition ${showExcluded ? 'rotate-180' : ''}`} />
                    </button>
                    {showExcluded && (
                      <ul className="divide-y divide-slate-100 border-t border-slate-100">
                        {result.excluded.map((e) => (
                          <li key={e.key} className="px-4 py-2.5 text-xs">
                            <p className="font-medium text-slate-800">{e.name}</p>
                            <p className="text-slate-500">{e.reasons.join(' · ')} · {formatDistance(e.straightLineM)} away · updated {timeAgo(e.updatedAt)}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
          <p className="pb-4 text-[11px] text-slate-400">
            ETAs are estimates from ResponLink’s routing engine on OpenStreetMap roads{config?.traffic.isSimulated ? ' with simulated traffic' : ''}. This prototype is not an official dispatch service.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={!!confirm}
        title="Send emergency request?"
        confirmLabel="Send request"
        busy={sending}
        onCancel={() => setConfirm(null)}
        onConfirm={sendRequest}
        message={
          <div className="space-y-2">
            <p>
              {confirm === 'auto'
                ? <>Your request goes first to <b>{result?.ranked[0]?.name}</b> (ETA {formatEta(result?.ranked[0]?.etaSeconds)}), then to the next best option if needed.</>
                : confirm && <>Your request goes first to <b>{confirm.name}</b> (ETA {formatEta(confirm.etaSeconds)}).</>}
            </p>
            <p className="text-xs text-slate-500">Sending a request does not place a phone call. The provider will see your location and description; your phone number is shared only after they accept.</p>
            {category && <p className="text-xs text-slate-500">Service: {category.name}{caps.length ? ` · needs ${caps.map(humanize).join(', ')}` : ''}</p>}
          </div>
        }
      >
        {!user && (
          <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-semibold text-slate-600">Requesting as a guest</p>
            <Field label="Your name"><input className="input" value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} autoComplete="name" /></Field>
            <Field label="Phone number"><input className="input" type="tel" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} autoComplete="tel" /></Field>
          </div>
        )}
      </ConfirmDialog>
    </div>
  )
}
