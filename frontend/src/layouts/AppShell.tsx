import { Bell, LogOut, Menu, Phone, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { homeFor, useApp } from '../context/AppContext'
import { useConnectionStatus, useSocketEvent } from '../hooks/useSocket'
import { get, post } from '../services/api'
import { telHref, timeAgo } from '../utils/format'

interface Notification {
  id: number
  requestId: number | null
  type: string
  title: string
  body: string
  readAt: string | null
  createdAt: string
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 shadow-sm">
        <Plus className="h-5 w-5 text-white" strokeWidth={3.5} />
      </span>
      <span className={`text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
        Respon<span className="text-brand-600">Link</span>
      </span>
    </span>
  )
}

export function EmergencyStrip() {
  const { config } = useApp()
  const numbers = config?.emergencyNumbers ?? [{ label: 'Emergency', number: '112' }]
  const primary = numbers[0]
  return (
    <div className="bg-slate-900 text-xs text-slate-200">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5">
        <span className="font-medium text-white">Life-threatening emergency?</span>
        <a href={telHref(primary.number)} className="inline-flex items-center gap-1 rounded bg-brand-600 px-2 py-0.5 font-bold text-white hover:bg-brand-500">
          <Phone className="h-3 w-3" /> Call {primary.number}
        </a>
        <span className="hidden gap-3 sm:flex">
          {numbers.slice(1).map((n) => (
            <a key={n.number} href={telHref(n.number)} className="hover:text-white">
              {n.label}: <b>{n.number}</b>
            </a>
          ))}
        </span>
      </div>
    </div>
  )
}

function NotificationsBell() {
  const { user } = useApp()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Notification[]>([])
  const [unread, setUnread] = useState(0)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    if (!user) return
    try {
      const d = await get<{ unread: number; items: Notification[] }>('/users/notifications')
      setItems(d.items)
      setUnread(d.unread)
    } catch {
      /* ignore */
    }
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  useSocketEvent<Notification>('notification', (n) => {
    setItems((prev) => [{ ...n, readAt: null }, ...prev].slice(0, 50))
    setUnread((u) => u + 1)
    toast(n.title, { description: n.body || undefined })
  }, !!user)

  const toggle = async () => {
    setOpen((o) => !o)
    if (!open && unread) {
      setUnread(0)
      await post('/users/notifications/read').catch(() => undefined)
    }
  }

  return (
    <div className="relative">
      <button className="btn-ghost relative px-2.5" onClick={toggle} aria-label={`Notifications (${unread} unread)`}>
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[1100]" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-[1101] mt-2 w-80 max-w-[90vw] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <p className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">Notifications</p>
            <div className="max-h-96 overflow-y-auto">
              {items.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">No notifications yet.</p>}
              {items.map((n) => (
                <button
                  key={n.id}
                  className="block w-full border-b border-slate-50 px-4 py-2.5 text-left hover:bg-slate-50"
                  onClick={() => {
                    setOpen(false)
                    if (n.requestId) navigate(user?.role === 'PROVIDER' ? '/provider' : `/requests/${n.requestId}`)
                  }}
                >
                  <p className="text-sm font-medium text-slate-900">{n.title}</p>
                  {n.body && <p className="text-xs text-slate-500">{n.body}</p>}
                  <p className="mt-0.5 text-[11px] text-slate-400">{timeAgo(n.createdAt)}</p>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function ConnectionDot() {
  const connected = useConnectionStatus()
  return (
    <span className="hidden items-center gap-1.5 text-xs text-slate-500 md:flex" title={connected ? 'Real-time connection active' : 'Reconnecting…'}>
      <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'animate-pulse bg-amber-500'}`} />
      {connected ? 'Live' : 'Reconnecting'}
    </span>
  )
}

export function AppShell() {
  const { user, logout, config, ready } = useApp()
  const [menu, setMenu] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => setMenu(false), [location.pathname])

  const links: { to: string; label: string }[] = []
  if (!user || user.role === 'USER') links.push({ to: '/emergency', label: 'Get help' })
  if (user?.role === 'USER') links.push({ to: '/my-requests', label: 'My requests' })
  if (user?.role === 'PROVIDER') links.push({ to: '/provider', label: 'Provider console' })
  if (user?.role === 'ADMIN') links.push({ to: '/admin', label: 'Admin' })
  if (!user) links.push({ to: '/provider/register', label: 'For providers' })

  const doLogout = async () => {
    await logout()
    toast.success('Signed out')
    navigate('/')
  }

  return (
    <div className="flex min-h-full flex-col">
      <EmergencyStrip />
      {ready && !config && (
        <div role="alert" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
          Cannot reach the ResponLink server, so maps and services can’t load. Start the backend (<code className="kbd">npm run dev</code> in <code className="kbd">backend/</code>). This page reconnects automatically.
        </div>
      )}
      <header className="sticky top-0 z-[1000] border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
          <Link to={homeFor(user)} className="shrink-0" aria-label="ResponLink home">
            <Logo />
          </Link>
          {config?.appMode === 'demo' && <span className="hidden rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 sm:inline">DEMO MODE</span>}
          <nav className="ml-4 hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.to === '/provider'} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <ConnectionDot />
            {user ? (
              <>
                <NotificationsBell />
                <Link to="/profile" className="hidden items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-100 sm:flex">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">{user.name.charAt(0)}</span>
                  <span className="max-w-[10rem] truncate text-sm font-medium">{user.name}</span>
                </Link>
                <button className="btn-ghost hidden px-2.5 sm:inline-flex" onClick={doLogout} aria-label="Sign out" title="Sign out">
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/login" className="btn-ghost">Sign in</Link>
                <Link to="/register" className="btn-dark">Create account</Link>
              </div>
            )}
            <button className="btn-ghost px-2.5 md:hidden" onClick={() => setMenu((m) => !m)} aria-label="Menu">
              {menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="border-t border-slate-100 bg-white px-4 py-3 md:hidden">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
                {l.label}
              </NavLink>
            ))}
            {user ? (
              <>
                <NavLink to="/profile" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Profile</NavLink>
                <button onClick={doLogout} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-700 hover:bg-red-50">Sign out</button>
              </>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Link to="/login" className="btn-outline">Sign in</Link>
                <Link to="/register" className="btn-dark">Create account</Link>
              </div>
            )}
          </nav>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}

export function Disclaimer() {
  const { config } = useApp()
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl space-y-2 px-4 py-6 text-xs text-slate-500">
        <p>
          <b className="text-slate-700">Academic prototype.</b> {config?.disclaimer ?? 'ResponLink is not connected to official emergency services.'} All organisations shown in demo mode are fictional.
        </p>
        <p>
          Map data {config?.network.attribution ?? '© OpenStreetMap contributors'}, available under the Open Database License (ODbL). Routes are computed by ResponLink’s own Dijkstra engine on an
          OpenStreetMap road-network extract{config?.network.osmTimestamp ? ` (data as of ${new Date(config.network.osmTimestamp).toLocaleDateString()})` : ''}. {config?.traffic.note}
        </p>
      </div>
    </footer>
  )
}
