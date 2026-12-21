import { LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ErrorState, Field, Spinner } from '../../components/ui'
import { homeFor, useApp } from '../../context/AppContext'
import { errorMessage } from '../../services/api'

const DEMO_ACCOUNTS = [
  { label: 'User (mobile demo)', email: 'user@responlink.demo', password: 'User@1234' },
  { label: 'Ambulance owner', email: 'ambulance@responlink.demo', password: 'Provider@1234' },
  { label: 'Ambulance dispatcher', email: 'dispatch@responlink.demo', password: 'Provider@1234' },
  { label: 'Ambulance driver (AMB-101)', email: 'driver@responlink.demo', password: 'Provider@1234' },
  { label: 'Hospital', email: 'hospital@responlink.demo', password: 'Provider@1234' },
  { label: 'Fire & rescue', email: 'fire@responlink.demo', password: 'Provider@1234' },
  { label: 'Police / public safety', email: 'police@responlink.demo', password: 'Provider@1234' },
  { label: 'Roadside', email: 'roadside@responlink.demo', password: 'Provider@1234' },
  { label: 'Blood bank (pending)', email: 'bloodbank@responlink.demo', password: 'Provider@1234' },
  { label: 'Administrator', email: 'admin@responlink.demo', password: 'Admin@1234' },
]

export default function LoginPage() {
  const { login, config } = useApp()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const [params] = useSearchParams()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const user = await login(email, password)
      toast.success(`Welcome, ${user.name}`)
      navigate(params.get('next') || homeFor(user), { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 md:grid-cols-2">
      <form onSubmit={submit} className="card space-y-4 p-6">
        <div>
          <h1 className="text-2xl font-bold text-ink">Sign in</h1>
          <p className="text-sm text-slate-500">Users, provider staff and administrators all sign in here.</p>
        </div>
        {error && <ErrorState message={error} />}
        <Field label="Email">
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <button className="btn-dark w-full py-3" disabled={busy}>
          {busy ? <Spinner /> : <LogIn className="h-4 w-4" />} Sign in
        </button>
        <p className="text-center text-sm text-slate-500">
          New here? <Link className="font-semibold text-brand-700" to="/register">Create an account</Link> · <Link className="font-semibold text-brand-700" to="/provider/register">Register an organisation</Link>
        </p>
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          In an emergency you don’t need to sign in — <Link to="/emergency" className="font-semibold text-brand-700">request help as a guest</Link>.
        </p>
      </form>

      {config?.appMode === 'demo' && (
        <div className="card p-6">
          <h2 className="font-semibold text-ink">Demo accounts</h2>
          <p className="mb-3 text-sm text-slate-500">Fictional accounts seeded for demonstration. Tap one to fill the form.</p>
          <div className="grid gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-slate-300 hover:bg-slate-50"
                onClick={() => {
                  setEmail(a.email)
                  setPassword(a.password)
                }}
              >
                <span className="font-medium text-slate-800">{a.label}</span>
                <span className="truncate pl-3 font-mono text-xs text-slate-500">{a.email}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">Tip: each browser tab keeps its own session, so you can open the provider and admin consoles side by side.</p>
        </div>
      )}
    </div>
  )
}
