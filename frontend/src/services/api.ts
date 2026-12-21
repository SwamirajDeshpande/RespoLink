import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { User } from '../types'

/**
 * API client. All calls go to relative /api URLs, which the Vite dev server proxies to the
 * backend — so the same build works on localhost, on a LAN IP from a phone, and over HTTPS.
 *
 * Session storage is per browser tab (sessionStorage), so one laptop can run e.g. the provider
 * dashboard and the admin dashboard side by side in two tabs.
 */
const SESSION_KEY = 'responlink.session'

interface Session {
  accessToken: string
  refreshToken: string
  user: User
}

let session: Session | null = (() => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null')
  } catch {
    return null
  }
})()

const listeners = new Set<(s: Session | null) => void>()

export function getSession(): Session | null {
  return session
}

export function setSession(s: Session | null): void {
  session = s
  if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s))
  else sessionStorage.removeItem(SESSION_KEY)
  listeners.forEach((fn) => fn(s))
}

export function onSessionChange(fn: (s: Session | null) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const api = axios.create({ baseURL: '/api', timeout: 20000, withCredentials: true })

api.interceptors.request.use((cfg) => {
  if (session?.accessToken) cfg.headers.Authorization = `Bearer ${session.accessToken}`
  return cfg
})

let refreshing: Promise<boolean> | null = null

export async function refreshSession(): Promise<boolean> {
  if (!session?.refreshToken) return false
  refreshing ??= axios
    .post('/api/auth/refresh', { refreshToken: session.refreshToken }, { withCredentials: true })
    .then((r) => {
      const d = r.data.data
      setSession({ accessToken: d.accessToken, refreshToken: d.refreshToken, user: d.user })
      return true
    })
    .catch(() => {
      setSession(null)
      return false
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const cfg = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
    if (error.response?.status === 401 && cfg && !cfg._retried && !cfg.url?.startsWith('/auth/')) {
      cfg._retried = true
      if (await refreshSession()) return api(cfg)
    }
    return Promise.reject(error)
  },
)

/** Unwrap the { success, data } envelope. */
export async function get<T>(url: string, params?: object, headers?: Record<string, string>): Promise<T> {
  return (await api.get(url, { params, headers })).data.data as T
}
export async function post<T>(url: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
  return (await api.post(url, body, { headers })).data.data as T
}
export async function put<T>(url: string, body?: unknown): Promise<T> {
  return (await api.put(url, body)).data.data as T
}

/** Human-readable message from any API error. */
export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const e = err.response?.data?.error
    if (e?.details && Array.isArray(e.details) && e.details.length) {
      return `${e.message}: ${e.details.map((d: { path: string; message: string }) => `${d.path || 'input'} — ${d.message}`).join('; ')}`
    }
    if (e?.message) return e.message
    if (err.code === 'ECONNABORTED') return 'The server took too long to respond'
    if (!err.response) return 'Cannot reach the server. Check that the backend is running and you are on the same network.'
  }
  return err instanceof Error ? err.message : fallback
}

// Guest request tokens are kept on this device so the guest can reopen their tracking page.
const GUEST_KEY = 'responlink.guestTokens'
export function saveGuestToken(requestId: number, token: string) {
  const all = JSON.parse(localStorage.getItem(GUEST_KEY) ?? '{}')
  all[requestId] = token
  localStorage.setItem(GUEST_KEY, JSON.stringify(all))
}
export function guestToken(requestId: number): string | null {
  return JSON.parse(localStorage.getItem(GUEST_KEY) ?? '{}')[requestId] ?? null
}
export function guestRequestIds(): number[] {
  return Object.keys(JSON.parse(localStorage.getItem(GUEST_KEY) ?? '{}')).map(Number)
}
