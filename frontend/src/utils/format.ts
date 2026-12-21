import type { RequestStatus } from '../types'

export function formatEta(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—'
  if (seconds < 45) return '< 1 min'
  const m = Math.round(seconds / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${m % 60} min`
}

export function formatDistance(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m)) return '—'
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`
}

export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 10) return 'just now'
  if (s < 60) return `${s}s ago`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} h ago`
  return new Date(iso).toLocaleDateString()
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
}

export function humanize(code: string): string {
  return code
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export const STATUS_META: Record<RequestStatus, { label: string; tone: string; description: string }> = {
  CREATED: { label: 'Created', tone: 'bg-slate-100 text-slate-700 border-slate-200', description: 'Finding the best provider…' },
  OFFERED: { label: 'Waiting for provider', tone: 'bg-amber-50 text-amber-800 border-amber-200', description: 'Your request has been sent to the recommended provider.' },
  ACCEPTED: { label: 'Accepted', tone: 'bg-sky-50 text-sky-800 border-sky-200', description: 'A provider accepted and is preparing to respond.' },
  EN_ROUTE: { label: 'On the way', tone: 'bg-blue-50 text-blue-800 border-blue-200', description: 'The responder is travelling to you.' },
  ARRIVED: { label: 'Arrived', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200', description: 'The responder has reached the location.' },
  TRANSPORTING: { label: 'Transporting', tone: 'bg-violet-50 text-violet-800 border-violet-200', description: 'On the way to the destination facility.' },
  COMPLETED: { label: 'Completed', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200', description: 'This request is complete.' },
  CANCELLED: { label: 'Cancelled', tone: 'bg-slate-100 text-slate-600 border-slate-200', description: 'This request was cancelled.' },
  NO_PROVIDER: { label: 'No provider available', tone: 'bg-red-50 text-red-800 border-red-200', description: 'No registered provider could accept. Call the emergency number now.' },
}

export const ACTIVE_STATUSES: RequestStatus[] = ['CREATED', 'OFFERED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'TRANSPORTING']

export const AVAILABILITY_TONE: Record<string, string> = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OPEN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  LIMITED: 'bg-amber-50 text-amber-800 border-amber-200',
  BUSY: 'bg-amber-50 text-amber-800 border-amber-200',
  DIVERTING: 'bg-amber-50 text-amber-800 border-amber-200',
  DISPATCHED: 'bg-blue-50 text-blue-700 border-blue-200',
  UNAVAILABLE: 'bg-red-50 text-red-700 border-red-200',
  CLOSED: 'bg-red-50 text-red-700 border-red-200',
  OFFLINE: 'bg-slate-100 text-slate-600 border-slate-200',
  UNKNOWN: 'bg-slate-100 text-slate-600 border-slate-200',
  VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PENDING_VERIFICATION: 'bg-amber-50 text-amber-800 border-amber-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  SUSPENDED: 'bg-red-50 text-red-700 border-red-200',
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^+0-9]/g, '')}`
}
