import {
  Ambulance, BadgeCheck, CircleAlert, Droplet, Flame, HeartPulse, Hospital, Inbox, Loader2, Shield, Siren, Wrench, X, type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { AVAILABILITY_TONE, STATUS_META, humanize } from '../utils/format'
import type { RequestStatus } from '../types'

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'heart-pulse': HeartPulse,
  ambulance: Ambulance,
  flame: Flame,
  shield: Shield,
  wrench: Wrench,
  hospital: Hospital,
  droplet: Droplet,
  siren: Siren,
}

/** Icon for a category code (AMBULANCE, FIRE, ...) or icon name. */
export function iconFor(codeOrIcon: string): LucideIcon {
  const byCode: Record<string, LucideIcon> = { MEDICAL: HeartPulse, AMBULANCE: Ambulance, FIRE: Flame, POLICE: Shield, ROADSIDE: Wrench, HOSPITAL: Hospital, BLOOD_BANK: Droplet }
  return byCode[codeOrIcon] ?? CATEGORY_ICONS[codeOrIcon] ?? Siren
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden />
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="card space-y-3 p-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-4 w-2/5" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-3 w-full" />
      ))}
    </div>
  )
}

export function Badge({ children, tone = 'bg-slate-100 text-slate-700 border-slate-200', className = '' }: { children: ReactNode; tone?: string; className?: string }) {
  return <span className={`chip ${tone} ${className}`}>{children}</span>
}

export function StatusBadge({ status }: { status: RequestStatus }) {
  const m = STATUS_META[status]
  return <Badge tone={m.tone}>{m.label}</Badge>
}

export function AvailabilityBadge({ status }: { status: string }) {
  return <Badge tone={AVAILABILITY_TONE[status] ?? AVAILABILITY_TONE.UNKNOWN}>{humanize(status)}</Badge>
}

export function VerifiedBadge() {
  return (
    <Badge tone="bg-emerald-50 text-emerald-700 border-emerald-200">
      <BadgeCheck className="h-3.5 w-3.5" /> Verified
    </Badge>
  )
}

export function DemoBadge({ label = 'Demo data' }: { label?: string }) {
  return (
    <Badge tone="bg-violet-50 text-violet-700 border-violet-200" className="whitespace-nowrap">
      {label}
    </Badge>
  )
}

export function SimulatedBadge({ label = 'Simulated' }: { label?: string }) {
  return (
    <Badge tone="bg-amber-50 text-amber-800 border-amber-300" className="whitespace-nowrap">
      {label}
    </Badge>
  )
}

export function EmptyState({ icon: Icon = Inbox, title, children, action }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
      <Icon className="mb-3 h-8 w-8 text-slate-400" />
      <p className="font-semibold text-slate-800">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-slate-500">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
      <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="flex-1">
        <p>{message}</p>
        {onRetry && (
          <button className="mt-2 font-semibold underline" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer, size = 'max-w-lg' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    ref.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[92vh] w-full ${size} overflow-y-auto rounded-t-2xl bg-white shadow-xl outline-none sm:rounded-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button className="btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open, title, message, confirmLabel = 'Confirm', tone = 'btn-primary', busy, onConfirm, onCancel, children,
}: { open: boolean; title: string; message: ReactNode; confirmLabel?: string; tone?: string; busy?: boolean; onConfirm: () => void; onCancel: () => void; children?: ReactNode }) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <button className="btn-outline" onClick={onCancel} disabled={busy}>
            Back
          </button>
          <button className={tone} onClick={onConfirm} disabled={busy}>
            {busy && <Spinner />} {confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-sm text-slate-600">{message}</div>
      {children}
    </Modal>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number; icon?: LucideIcon }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist">
      {tabs.map((t) => {
        const Icon = t.icon
        const active = t.id === value
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${active ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}
          >
            {Icon && <Icon className="h-4 w-4" />}
            {t.label}
            {t.count != null && t.count > 0 && (
              <span className={`rounded-full px-1.5 text-xs ${active ? 'bg-white/20' : 'bg-brand-600 text-white'}`}>{t.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function Field({ label, hint, error, children, className = '' }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  )
}

export function Stat({ label, value, icon: Icon, tone = 'text-slate-900', sub }: { label: string; value: ReactNode; icon?: LucideIcon; tone?: string; sub?: ReactNode }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-slate-400" />}
      </div>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  )
}

export function CapabilityChips({ codes, highlight = [] }: { codes: string[]; highlight?: string[] }) {
  if (!codes.length) return null
  return (
    <div className="flex flex-wrap gap-1">
      {codes.map((c) => (
        <span key={c} className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${highlight.includes(c) ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
          {humanize(c)}
        </span>
      ))}
    </div>
  )
}
