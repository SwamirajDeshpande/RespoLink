import { Check } from 'lucide-react'
import type { RequestView } from '../types'
import { formatTime } from '../utils/format'

const STEPS_UNIT = [
  { key: 'OFFERED', label: 'Request sent' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'EN_ROUTE', label: 'On the way' },
  { key: 'ARRIVED', label: 'Arrived' },
  { key: 'COMPLETED', label: 'Completed' },
]
const ORDER = ['CREATED', 'OFFERED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'TRANSPORTING', 'COMPLETED']

export function StatusSteps({ view }: { view: RequestView }) {
  if (['CANCELLED', 'NO_PROVIDER'].includes(view.status)) return null
  const steps = view.category.needsDestination ? [...STEPS_UNIT.slice(0, 4), { key: 'TRANSPORTING', label: 'To hospital' }, STEPS_UNIT[4]] : STEPS_UNIT
  const current = ORDER.indexOf(view.status)
  return (
    <ol className="flex items-center gap-1" aria-label="Request progress">
      {steps.map((s, i) => {
        const done = ORDER.indexOf(s.key) <= current
        return (
          <li key={s.key} className="flex flex-1 flex-col items-center gap-1 text-center">
            <div className="flex w-full items-center">
              <span className={`h-0.5 flex-1 ${i === 0 ? 'invisible' : done ? 'bg-emerald-500' : 'bg-slate-200'}`} />
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500'}`}>
                {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className={`h-0.5 flex-1 ${i === steps.length - 1 ? 'invisible' : ORDER.indexOf(steps[i + 1].key) <= current ? 'bg-emerald-500' : 'bg-slate-200'}`} />
            </div>
            <span className={`text-[10px] leading-tight font-medium ${done ? 'text-slate-800' : 'text-slate-400'}`}>{s.label}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function Timeline({ items }: { items: RequestView['timeline'] }) {
  return (
    <ol className="relative space-y-3 border-l border-slate-200 pl-4">
      {[...items].reverse().map((t, i) => (
        <li key={`${t.at}-${i}`} className="relative">
          <span className={`absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full ${i === 0 ? 'bg-brand-600' : 'bg-slate-300'}`} />
          <p className="text-sm text-slate-800">{t.message}</p>
          <p className="text-xs text-slate-400">{formatTime(t.at)}</p>
        </li>
      ))}
    </ol>
  )
}
