import { ChevronRight, ClipboardList } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CardSkeleton, EmptyState, ErrorState, StatusBadge } from '../../components/ui'
import { useSocketEvent } from '../../hooks/useSocket'
import { errorMessage, get } from '../../services/api'
import type { RequestStatus } from '../../types'
import { formatDateTime } from '../../utils/format'

interface Row {
  id: number
  publicCode: string
  status: RequestStatus
  category: { code: string; name: string; color: string }
  description: string
  createdAt: string
  providerName: string | null
  location: { address: string | null }
}

export default function MyRequestsPage() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    try {
      setRows(await get<Row[]>('/requests'))
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])
  useSocketEvent('request:updated', () => void load())

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-5 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-ink">My requests</h1>
        <Link to="/emergency" className="btn-primary">New request</Link>
      </div>
      {error && <ErrorState message={error} onRetry={load} />}
      {!rows && !error && <div className="space-y-3"><CardSkeleton /><CardSkeleton /></div>}
      {rows?.length === 0 && <EmptyState icon={ClipboardList} title="No requests yet">Requests you make will appear here with their status.</EmptyState>}
      <div className="space-y-2">
        {rows?.map((r) => (
          <Link key={r.id} to={`/requests/${r.id}`} className="card flex items-center gap-4 p-4 hover:border-slate-300">
            <span className="h-10 w-1.5 rounded-full" style={{ background: r.category.color }} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-ink">{r.category.name}</p>
                <StatusBadge status={r.status} />
              </div>
              <p className="truncate text-sm text-slate-500">{r.providerName ? `Handled by ${r.providerName}` : r.description || r.location.address || 'No description'}</p>
              <p className="text-xs text-slate-400">{r.publicCode} · {formatDateTime(r.createdAt)}</p>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </Link>
        ))}
      </div>
    </div>
  )
}
