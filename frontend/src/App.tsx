import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { Toaster } from 'sonner'
import { Spinner } from './components/ui'
import { AppProvider, homeFor, useApp } from './context/AppContext'
import { AppShell } from './layouts/AppShell'
import LandingPage from './pages/LandingPage'
import type { Role } from './types'

const LoginPage = lazy(() => import('./pages/auth/LoginPage'))
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'))
const EmergencyPage = lazy(() => import('./pages/emergency/EmergencyPage'))
const RequestTrackingPage = lazy(() => import('./pages/emergency/RequestTrackingPage'))
const MyRequestsPage = lazy(() => import('./pages/emergency/MyRequestsPage'))
const ProviderRegisterPage = lazy(() => import('./pages/provider/ProviderRegisterPage'))
const ProviderDashboard = lazy(() => import('./pages/provider/ProviderDashboard'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))

function FullPageSpinner() {
  return (
    <div className="flex h-[60vh] items-center justify-center text-slate-500">
      <Spinner className="h-6 w-6" />
    </div>
  )
}

function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, ready } = useApp()
  const location = useLocation()
  if (!ready) return <FullPageSpinner />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />
  return <>{children}</>
}

function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-5xl font-bold text-slate-300">404</p>
      <p className="mt-3 text-slate-600">This page does not exist.</p>
      <a href="/" className="btn-dark mt-6">Go home</a>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Suspense fallback={<FullPageSpinner />}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<LandingPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="emergency" element={<EmergencyPage />} />
              <Route path="requests/:id" element={<RequestTrackingPage />} />
              <Route path="my-requests" element={<RequireRole roles={['USER']}><MyRequestsPage /></RequireRole>} />
              <Route path="provider/register" element={<ProviderRegisterPage />} />
              <Route path="provider" element={<RequireRole roles={['PROVIDER']}><ProviderDashboard /></RequireRole>} />
              <Route path="admin" element={<RequireRole roles={['ADMIN']}><AdminDashboard /></RequireRole>} />
              <Route path="profile" element={<RequireRole roles={['USER', 'PROVIDER', 'ADMIN']}><ProfilePage /></RequireRole>} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster position="top-center" richColors closeButton />
    </AppProvider>
  )
}
