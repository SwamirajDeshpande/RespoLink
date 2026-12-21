import { Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Badge, Field, Spinner } from '../components/ui'
import { useApp } from '../context/AppContext'
import { errorMessage, put } from '../services/api'
import { humanize } from '../utils/format'

export default function ProfilePage() {
  const { user, reloadUser } = useApp()
  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' })
  const [busy, setBusy] = useState<'profile' | 'password' | null>(null)
  if (!user) return null

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    setBusy('profile')
    try {
      await put('/users/profile', { name, phone: phone || null })
      await reloadUser()
      toast.success('Profile updated')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const changePassword = async (e: FormEvent) => {
    e.preventDefault()
    setBusy('password')
    try {
      await put('/users/password', pw)
      setPw({ currentPassword: '', newPassword: '' })
      toast.success('Password changed. Other sessions were signed out.')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-ink">Your profile</h1>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge>{humanize(user.role)}</Badge>
          {user.staff && <Badge>{humanize(user.staff.staffRole)} · {user.staff.orgName}</Badge>}
        </div>
      </div>
      <form onSubmit={saveProfile} className="card space-y-4 p-6">
        <Field label="Email">
          <input className="input" value={user.email} disabled />
        </Field>
        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </Field>
        <Field label="Phone" hint="Shared with a provider only after they accept your request.">
          <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <button className="btn-dark" disabled={busy === 'profile'}>
          {busy === 'profile' ? <Spinner /> : <Save className="h-4 w-4" />} Save
        </button>
      </form>
      <form onSubmit={changePassword} className="card space-y-4 p-6">
        <h2 className="font-semibold">Change password</h2>
        <Field label="Current password">
          <input className="input" type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
        </Field>
        <Field label="New password" hint="At least 8 characters with a letter and a number.">
          <input className="input" type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required minLength={8} />
        </Field>
        <button className="btn-outline" disabled={busy === 'password'}>
          {busy === 'password' && <Spinner />} Change password
        </button>
      </form>
    </div>
  )
}
