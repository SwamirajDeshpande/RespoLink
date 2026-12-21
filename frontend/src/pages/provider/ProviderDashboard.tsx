import { Building2, Car, Clock3, History, Hospital, Radio, ShieldAlert, Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { AvailabilityBadge, CardSkeleton, DemoBadge, ErrorState, Stat, Tabs } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useSocketEvent } from '../../hooks/useSocket'
import { errorMessage, get, put } from '../../services/api'
import type { OfferView, Organization, Unit, User } from '../../types'
import { humanize, timeAgo } from '../../utils/format'
import { LiveOperations, type ActiveAssignment } from './LiveOperations'
import { FacilitiesPanel, FleetPanel, HistoryPanel, OrganizationPanel, StaffPanel } from './ProviderPanels'

interface Dashboard {
  organization: Organization
  me: User
  pendingOffers: OfferView[]
  activeAssignments: ActiveAssignment[]
  stats: { offers_total: number; offers_accepted: number; offers_missed: number; completed: number; units: number; units_available: number; facilities: number }
}

type Tab = 'live' | 'fleet' | 'facilities' | 'staff' | 'history' | 'org'

/** Short alert tone for new requests (Web Audio, no asset needed). */
function beep() {
  try {
    const ctx = new AudioContext()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.value = 880
    g.gain.setValueAtTime(0.15, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.6)
  } catch {
    /* audio not allowed until user interaction */
  }
}

export default function ProviderDashboard() {
  const { user, reloadUser } = useApp()
  const [data, setData] = useState<Dashboard | null>(null)
  const [units, setUnits] = useState<Unit[]>([])
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('live')
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    try {
      const [d, u] = await Promise.all([get<Dashboard>('/providers/dashboard'), get<Unit[]>('/units')])
      setData(d)
      setUnits(u)
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  // Coalesce bursts of socket events into one reload.
  const scheduleReload = useCallback(() => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current)
    reloadTimer.current = setTimeout(() => void load(), 250)
  }, [load])

  useEffect(() => {
    void load()
  }, [load])

  useSocketEvent<OfferView>('offer:new', (offer) => {
    beep()
    toast.warning(`New ${offer.category.name} request`, { description: offer.description || 'Respond before the timer runs out.', duration: 8000 })
    setData((d) => (d ? { ...d, pendingOffers: [offer, ...d.pendingOffers.filter((o) => o.offerId !== offer.offerId)] } : d))
    setTab('live')
  })
  useSocketEvent<{ offerId: number; status: string }>('offer:closed', (p) => {
    setData((d) => (d ? { ...d, pendingOffers: d.pendingOffers.filter((o) => o.offerId !== p.offerId) } : d))
    if (p.status === 'EXPIRED') toast('A request expired and moved to the next provider')
    if (p.status === 'WITHDRAWN') toast('A request was withdrawn by the requester')
    scheduleReload()
  })
  useSocketEvent('request:updated', scheduleReload)
  useSocketEvent('unit:updated', scheduleReload)
  useSocketEvent<{ unitId: number; lat: number; lng: number; source: string; updatedAt: string }>('unit:location', (p) =>
    setUnits((list) => list.map((u) => (u.id === p.unitId ? { ...u, lat: p.lat, lng: p.lng, locationSource: p.source, locationUpdatedAt: p.updatedAt } : u))),
  )
  useSocketEvent('org:updated', () => {
    void reloadUser()
    scheduleReload()
  })

  const setAvailability = async (status: string) => {
    try {
      await put('/providers/availability', { status })
      toast.success(`Availability set to ${humanize(status).toLowerCase()}`)
      void load()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  if (error && !data) return <div className="mx-auto max-w-3xl p-6"><ErrorState message={error} onRetry={load} /></div>
  if (!data || !user?.staff) return <div className="mx-auto max-w-7xl space-y-3 p-6"><CardSkeleton /><CardSkeleton rows={6} /></div>

  const org = data.organization
  const role = user.staff.staffRole
  const verified = org.verificationStatus === 'VERIFIED'
  const tabs: { id: Tab; label: string; count?: number; icon: typeof Radio }[] = [
    { id: 'live', label: 'Live', count: data.pendingOffers.length, icon: Radio },
    { id: 'fleet', label: role === 'DRIVER' ? 'My vehicle' : 'Fleet', icon: Car },
  ]
  if (role !== 'DRIVER') tabs.push({ id: 'facilities', label: 'Facilities', icon: Hospital }, { id: 'history', label: 'History', icon: History })
  if (role === 'OWNER') tabs.push({ id: 'staff', label: 'Staff', icon: Users })
  tabs.push({ id: 'org', label: 'Organisation', icon: Building2 })

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-ink">{org.name}</h1>
            <AvailabilityBadge status={org.verificationStatus} />
            {org.isDemo && <DemoBadge label="Fictional demo organisation" />}
          </div>
          <p className="text-sm text-slate-500">{humanize(org.orgType)} · signed in as {user.name} ({humanize(role)})</p>
        </div>
        {role !== 'DRIVER' && (
          <div className="card flex items-center gap-3 p-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">Organisation availability</p>
              <p className="flex items-center gap-1 text-[11px] text-slate-400"><Clock3 className="h-3 w-3" /> updated {timeAgo(org.availabilityUpdatedAt)}</p>
            </div>
            <select className="input w-40 py-2" value={org.availability} disabled={!verified} onChange={(e) => setAvailability(e.target.value)} aria-label="Organisation availability">
              {['AVAILABLE', 'BUSY', 'UNAVAILABLE', 'OFFLINE'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
            </select>
          </div>
        )}
      </div>

      {!verified && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Verification status: {humanize(org.verificationStatus)}</p>
            <p className="text-sm">{org.verificationStatus === 'PENDING_VERIFICATION' ? 'An administrator is reviewing your registration. You can set up vehicles and facilities, but you will not be shown to the public or receive requests until approved.' : org.verificationNote ?? 'Contact the platform administrator.'}</p>
          </div>
        </div>
      )}

      {role !== 'DRIVER' && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Incoming now" value={data.pendingOffers.length} icon={Radio} tone={data.pendingOffers.length ? 'text-brand-600' : 'text-slate-900'} />
          <Stat label="Active assignments" value={data.activeAssignments.length} icon={Car} />
          <Stat label="Units available" value={`${data.stats.units_available}/${data.stats.units}`} icon={Car} />
          <Stat label="Accepted / offered" value={`${data.stats.offers_accepted}/${data.stats.offers_total}`} icon={History} sub={`${data.stats.completed} completed`} />
        </div>
      )}

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'live' && <LiveOperations me={user} offers={data.pendingOffers} assignments={data.activeAssignments} units={units} reload={load} verified={verified} />}
      {tab === 'fleet' && <FleetPanel units={units} org={org} me={user} reload={load} />}
      {tab === 'facilities' && <FacilitiesPanel me={user} />}
      {tab === 'staff' && <StaffPanel me={user} />}
      {tab === 'history' && <HistoryPanel />}
      {tab === 'org' && <OrganizationPanel org={org} me={user} reload={load} />}
    </div>
  )
}
