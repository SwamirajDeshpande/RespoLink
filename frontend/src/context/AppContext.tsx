import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { get, getSession, onSessionChange, post, setSession } from '../services/api'
import type { AppConfig, Category, User } from '../types'

interface AppContextValue {
  user: User | null
  config: AppConfig | null
  categories: Category[]
  ready: boolean
  login: (email: string, password: string) => Promise<User>
  register: (data: { name: string; email: string; phone?: string; password: string }) => Promise<User>
  adoptSession: (data: { accessToken: string; refreshToken: string; user: User }) => void
  logout: () => Promise<void>
  reloadUser: () => Promise<void>
  reloadConfig: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => getSession()?.user ?? null)
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [ready, setReady] = useState(false)

  useEffect(() => onSessionChange((s) => setUser(s?.user ?? null)), [])

  const reloadConfig = useCallback(async () => {
    const [c, cats] = await Promise.all([get<AppConfig>('/meta/config'), get<Category[]>('/services/categories')])
    setConfig(c)
    setCategories(cats)
  }, [])

  const reloadUser = useCallback(async () => {
    const s = getSession()
    if (!s) return
    try {
      const { user: u } = await get<{ user: User }>('/auth/me')
      setSession({ ...getSession()!, user: u })
    } catch {
      /* the api interceptor clears invalid sessions */
    }
  }, [])

  useEffect(() => {
    Promise.allSettled([reloadConfig(), reloadUser()]).finally(() => setReady(true))
  }, [reloadConfig, reloadUser])

  // If the API was unreachable at start-up (backend not running yet), keep retrying so the
  // maps and categories appear as soon as the server comes up, without a manual refresh.
  useEffect(() => {
    if (!ready || config) return
    const t = setInterval(() => void reloadConfig().catch(() => undefined), 4000)
    return () => clearInterval(t)
  }, [ready, config, reloadConfig])

  const adoptSession = useCallback((d: { accessToken: string; refreshToken: string; user: User }) => {
    setSession({ accessToken: d.accessToken, refreshToken: d.refreshToken, user: d.user })
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const d = await post<{ accessToken: string; refreshToken: string; user: User }>('/auth/login', { email, password })
    adoptSession(d)
    return d.user
  }, [adoptSession])

  const register = useCallback(async (data: { name: string; email: string; phone?: string; password: string }) => {
    const d = await post<{ accessToken: string; refreshToken: string; user: User }>('/auth/register', data)
    adoptSession(d)
    return d.user
  }, [adoptSession])

  const logout = useCallback(async () => {
    const s = getSession()
    try {
      await post('/auth/logout', { refreshToken: s?.refreshToken })
    } finally {
      setSession(null)
    }
  }, [])

  const value = useMemo(
    () => ({ user, config, categories, ready, login, register, adoptSession, logout, reloadUser, reloadConfig }),
    [user, config, categories, ready, login, register, adoptSession, logout, reloadUser, reloadConfig],
  )
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}

/** Where each role lands after signing in. */
// eslint-disable-next-line react-refresh/only-export-components
export function homeFor(user: User | null): string {
  if (!user) return '/'
  if (user.role === 'ADMIN') return '/admin'
  if (user.role === 'PROVIDER') return '/provider'
  return '/emergency'
}
