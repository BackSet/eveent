import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { isAnalyticsEnabled, trackPageView } from './lib/analytics'
import { AuthProvider, useAuth } from './hooks/useAuth'
import ProtectedRoute from './components/ProtectedRoute'
import { Layout } from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import { SimplePageSkeleton } from '@/components/ui/page-skeletons'
import { ToastProvider } from '@/components/ui/toast'
import { ConfirmDialogProvider } from '@/components/ui/confirm-dialog'
import { setOnUnauthorized } from './services/api'

const Login = lazy(() => import('./pages/Login'))
const CompletarPerfilPage = lazy(() => import('./pages/CompletarPerfilPage'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const DeportesPage = lazy(() => import('./pages/DeportesPage'))
const ConvocatoriasPage = lazy(() => import('./pages/ConvocatoriasPage'))
const ConvocatoriaDetailPage = lazy(() => import('./pages/ConvocatoriaDetailPage'))
const ConvocatoriaFormPage = lazy(() => import('./pages/ConvocatoriaFormPage'))
const MisAsistenciasPage = lazy(() => import('./pages/MisAsistenciasPage'))
const PerfilPage = lazy(() => import('./pages/PerfilPage'))
const UsuariosPage = lazy(() => import('./pages/UsuariosPage'))
const GruposPage = lazy(() => import('./pages/GruposPage'))
const CuentasPage = lazy(() => import('./pages/CuentasPage'))
const CobroPage = lazy(() => import('./pages/CobroPage'))
const RolesPage = lazy(() => import('./pages/RolesPage'))
const PermisosPage = lazy(() => import('./pages/PermisosPage'))
const InvitacionPage = lazy(() => import('./pages/InvitacionPage'))
const PartidoRapidoPage = lazy(() => import('./pages/PartidoRapidoPage'))
const VotacionDetailPage = lazy(() => import('./pages/VotacionDetailPage'))
const VotacionPublicaPage = lazy(() => import('./pages/VotacionPublicaPage'))

function PageLoader() {
  return (
    <div className="page-shell">
      <SimplePageSkeleton />
    </div>
  )
}

function AnalyticsListener() {
  const location = useLocation()

  useEffect(() => {
    if (!isAnalyticsEnabled()) return
    trackPageView(location.pathname + location.search, document.title)
  }, [location.pathname, location.search])

  return null
}

function AppWithApiSetup() {
  const navigate = useNavigate()
  const { logout } = useAuth()

  useEffect(() => {
    // Sesión caducada o token inválido: limpiar el estado de React (no solo localStorage)
    // para que /login no vuelva a redirigir al panel y se forme un bucle.
    setOnUnauthorized(() => {
      logout()
      const { pathname, search } = window.location
      const from = pathname.startsWith('/login') ? undefined : pathname + search
      navigate('/login', { replace: true, state: { from, sessionExpired: true } })
    })
  }, [navigate, logout])

  return (
    <ErrorBoundary>
      <AnalyticsListener />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/completar-perfil" element={<CompletarPerfilPage />} />
          {/* Pública: invitación por enlace o QR, con o sin cuenta */}
          <Route path="/i/:token" element={<InvitacionPage />} />
          <Route path="/v/:token" element={<VotacionPublicaPage />} />
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/deportes" element={
              <ProtectedRoute requiredPermission="gestionar_deportes"><DeportesPage /></ProtectedRoute>
            } />
            <Route path="/convocatorias" element={<ConvocatoriasPage />} />
            <Route path="/convocatorias/new" element={
              <ProtectedRoute requiredPermission="crear_convocatorias"><ConvocatoriaFormPage /></ProtectedRoute>
            } />
            <Route path="/convocatorias/rapido" element={
              <ProtectedRoute requiredPermission="crear_convocatorias"><PartidoRapidoPage /></ProtectedRoute>
            } />
            <Route path="/convocatorias/recurrentes/new" element={
              <ProtectedRoute requiredPermission="crear_convocatorias"><ConvocatoriaFormPage recurrente /></ProtectedRoute>
            } />
            <Route path="/convocatorias/:id" element={<ConvocatoriaDetailPage />} />
            <Route path="/convocatorias/:id/edit" element={
              <ProtectedRoute requiredAnyPermissions={["editar_convocatorias", "crear_convocatorias"]}><ConvocatoriaFormPage /></ProtectedRoute>
            } />
            <Route path="/convocatorias/recurrentes/:id/edit" element={
              <ProtectedRoute requiredPermission="crear_convocatorias"><ConvocatoriaFormPage recurrente /></ProtectedRoute>
            } />
            <Route path="/votaciones/:id" element={<VotacionDetailPage />} />
            <Route path="/mis-asistencias" element={<MisAsistenciasPage />} />
            <Route path="/perfil" element={<PerfilPage />} />
            <Route path="/usuarios" element={
              <ProtectedRoute requiredPermission="ver_usuarios"><UsuariosPage /></ProtectedRoute>
            } />
            {/* Dirección antigua: ver y organizar grupos es ahora la misma pantalla. */}
            <Route path="/grupos" element={<Navigate to="/mis-grupos" replace />} />
            <Route path="/mis-grupos" element={
              <ProtectedRoute requiredPermission="ver_grupos"><GruposPage /></ProtectedRoute>
            } />
            <Route path="/mis-grupos/:grupoId/cuentas" element={
              <ProtectedRoute requiredPermission="ver_grupos"><CuentasPage /></ProtectedRoute>
            } />
            <Route path="/mis-grupos/:grupoId/cuentas/:cobroId" element={
              <ProtectedRoute requiredPermission="ver_grupos"><CobroPage /></ProtectedRoute>
            } />
            <Route path="/roles" element={
              <ProtectedRoute requiredPermission="ver_roles"><RolesPage /></ProtectedRoute>
            } />
            <Route path="/permisos" element={
              <ProtectedRoute requiredAnyPermissions={["ver_permisos", "gestionar_roles"]}><PermisosPage /></ProtectedRoute>
            } />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <ConfirmDialogProvider>
          <AppWithApiSetup />
        </ConfirmDialogProvider>
      </ToastProvider>
    </AuthProvider>
  )
}

export default App
