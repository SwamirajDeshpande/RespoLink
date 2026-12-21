import { UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ErrorState, Field, Spinner } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { errorMessage } from '../../services/api'

export default function RegisterPage() {
  const { register } = useApp()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await register({ ...form, phone: form.phone || undefined })
      toast.success('Account created')
      navigate('/emergency')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <form onSubmit={submit} className="card space-y-4 p-6">
        <div>
          <h1 className="text-2xl font-bold text-ink">Create your account</h1>
          <p className="text-sm text-slate-500">Save your details for faster requests and keep a history of your requests.</p>
        </div>
        {error && <ErrorState message={error} />}
        <Field label="Full name">
          <input className="input" required minLength={2} value={form.name} onChange={set('name')} autoComplete="name" />
        </Field>
        <Field label="Email">
          <input className="input" type="email" required value={form.email} onChange={set('email')} autoComplete="email" />
        </Field>
        <Field label="Phone" hint="Shared only with the provider that accepts your request.">
          <input className="input" type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="+91 98xxx xxxxx" />
        </Field>
        <Field label="Password" hint="At least 8 characters, including a letter and a number.">
          <input className="input" type="password" required minLength={8} value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        <button className="btn-dark w-full py-3" disabled={busy}>
          {busy ? <Spinner /> : <UserPlus className="h-4 w-4" />} Create account
        </button>
        <p className="text-center text-sm text-slate-500">
          Already registered? <Link className="font-semibold text-brand-700" to="/login">Sign in</Link>
        </p>
      </form>
    </div>
  )
}
