import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import AuthenticatedShell from './AuthenticatedShell'
import {
  ApiError,
  createUser,
  getSession,
  getCoordinationSettings,
  listUsers,
  login,
  logout,
  resetUserPassword,
  updateUser,
} from '../services/api'
import type {
  CoordinationSettings,
  ManagedUser,
  SessionUser,
  UserRole,
} from '../services/api'
import {
  getVisibleNavigation,
  type SectionId,
} from './navigation'
import MonaguillosPage from '../features/monaguillos/MonaguillosPage'
import AttendancePage from '../features/attendance/AttendancePage'
import EvaluationPage from '../features/evaluations/EvaluationPage'
import CelebrationsPage from '../features/celebrations/CelebrationsPage'
import MassSchedulesPage from '../features/mass-schedules/MassSchedulesPage'
import SettingsPage from '../features/settings/SettingsPage'
import AuditPage from '../features/audit/AuditPage'
import { DashboardPage, SectionPlaceholder } from './WorkspacePages'
import './App.css'

type AppState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'anonymous'; csrfToken: string }
  | {
      status: 'authenticated'
      csrfToken: string
      user: SessionUser
    }

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function App() {
  const [appState, setAppState] = useState<AppState>({ status: 'loading' })
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [apiUnavailable, setApiUnavailable] = useState(false)
  const [sessionRefresh, setSessionRefresh] = useState(0)
  const [page, setPage] = useState<SectionId>('home')
  const [coordinationSettings, setCoordinationSettings] =
    useState<CoordinationSettings>({ organizationName: null })
  const [settingsLoadError, setSettingsLoadError] = useState('')

  useEffect(() => {
    if (!isOnline) {
      return
    }

    const controller = new AbortController()

    getSession(controller.signal)
      .then((session) => {
        setAppState(
          session.authenticated && session.user
            ? {
                status: 'authenticated',
                user: session.user,
                csrfToken: session.csrfToken,
              }
            : { status: 'anonymous', csrfToken: session.csrfToken },
        )
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setAppState({ status: 'error', message: errorMessage(error) })
        }
      })

    return () => controller.abort()
  }, [isOnline, sessionRefresh])

  useEffect(() => {
    function handleOffline() {
      setIsOnline(false)
    }

    function handleOnline() {
      setIsOnline(true)
      setApiUnavailable(false)
      setAppState({ status: 'loading' })
      setCoordinationSettings({ organizationName: null })
      setSettingsLoadError('')
      setPage('home')
      setSessionRefresh((current) => current + 1)
    }

    function handleApiUnavailable() {
      setApiUnavailable(true)
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    window.addEventListener('app:connection-lost', handleApiUnavailable)

    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('app:connection-lost', handleApiUnavailable)
    }
  }, [])

  function retryConnection() {
    if (!navigator.onLine) {
      setIsOnline(false)
      return
    }

    setIsOnline(true)
    setApiUnavailable(false)
    setAppState({ status: 'loading' })
    setCoordinationSettings({ organizationName: null })
    setSettingsLoadError('')
    setPage('home')
    setSessionRefresh((current) => current + 1)
  }

  async function handleLogin(username: string, password: string) {
    if (appState.status !== 'anonymous') {
      return
    }

    const session = await login(username, password, appState.csrfToken)

    if (session.user) {
      setAppState({
        status: 'authenticated',
        user: session.user,
        csrfToken: session.csrfToken,
      })
      setPage('home')
    }
  }

  async function handleLogout() {
    if (appState.status !== 'authenticated') {
      return
    }

    try {
      await logout(appState.csrfToken)
      const session = await getSession()
      setAppState({ status: 'anonymous', csrfToken: session.csrfToken })
      setCoordinationSettings({ organizationName: null })
      setSettingsLoadError('')
      setPage('home')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        const session = await getSession()
        setAppState({ status: 'anonymous', csrfToken: session.csrfToken })
        setCoordinationSettings({ organizationName: null })
        setSettingsLoadError('')
        setPage('home')
        return
      }

      throw error
    }
  }

  const handleSessionExpired = useCallback(() => {
    setAppState({ status: 'loading' })
    setCoordinationSettings({ organizationName: null })
    setSettingsLoadError('')
    getSession()
      .then((session) => {
        setAppState({ status: 'anonymous', csrfToken: session.csrfToken })
        setPage('home')
      })
      .catch((error: unknown) => {
        setAppState({ status: 'error', message: errorMessage(error) })
      })
  }, [])

  const authenticatedUserId =
    appState.status === 'authenticated' ? appState.user.id : null

  useEffect(() => {
    if (authenticatedUserId === null) {
      return
    }

    const controller = new AbortController()
    getCoordinationSettings(controller.signal)
      .then((settings) => {
        setCoordinationSettings(settings)
        setSettingsLoadError('')
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && error.status === 401) {
            handleSessionExpired()
            return
          }
          setSettingsLoadError(
            'No se pudo cargar el nombre de la coordinación configurado.',
          )
        }
      })

    return () => controller.abort()
  }, [authenticatedUserId, handleSessionExpired])

  if (!isOnline || apiUnavailable) {
    return (
      <main className="session-screen">
        <section
          className="session-card offline-card"
          aria-labelledby="offline-title"
        >
          <span className="brand-mark" aria-hidden="true">
            C
          </span>
          <h1 id="offline-title">No hay conexión</h1>
          <p>Necesitas recuperar la conexión con el servidor para continuar.</p>
          <p>
            La aplicación no guarda cambios sin conexión y los datos privados
            dejan de mostrarse hasta que se restablezca el acceso.
          </p>
          <button
            className="button button-primary"
            onClick={retryConnection}
            type="button"
          >
            Reintentar conexión
          </button>
        </section>
      </main>
    )
  }

  if (appState.status === 'loading') {
    return (
      <main className="session-screen" aria-live="polite">
        <div className="session-card">
          <span className="brand-mark" aria-hidden="true">
            C
          </span>
          <p>Verificando el acceso seguro…</p>
        </div>
      </main>
    )
  }

  if (appState.status === 'error') {
    return (
      <main className="session-screen">
        <div className="session-card">
          <span className="brand-mark" aria-hidden="true">
            C
          </span>
          <h1>No se pudo verificar la sesión</h1>
          <p role="alert">{appState.message}</p>
          <button className="button button-primary" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        </div>
      </main>
    )
  }

  if (appState.status === 'anonymous') {
    return <LoginScreen onLogin={handleLogin} />
  }

  const visibleNavigation = getVisibleNavigation(appState.user.permissions)
  const activePage = visibleNavigation.some((item) => item.id === page)
    ? page
    : 'home'

  return (
    <AuthenticatedShell
      page={activePage}
      user={appState.user}
      organizationName={coordinationSettings.organizationName}
      organizationNameError={settingsLoadError}
      onNavigate={setPage}
      onLogout={handleLogout}
    >
      {activePage === 'home' ? (
        <DashboardPage user={appState.user} onNavigate={setPage} />
      ) : activePage === 'monaguillos' ? (
        <MonaguillosPage
          user={appState.user}
          csrfToken={appState.csrfToken}
          onSessionExpired={handleSessionExpired}
        />
      ) : activePage === 'attendance' ? (
        <AttendancePage
          user={appState.user}
          csrfToken={appState.csrfToken}
          onSessionExpired={handleSessionExpired}
        />
      ) : activePage === 'evaluations' ? (
        <EvaluationPage
          user={appState.user}
          csrfToken={appState.csrfToken}
          onSessionExpired={handleSessionExpired}
        />
      ) : activePage === 'celebrations' ? (
        <CelebrationsPage
          user={appState.user}
          csrfToken={appState.csrfToken}
          onSessionExpired={handleSessionExpired}
        />
      ) : activePage === 'services' ? (
        <MassSchedulesPage
          user={appState.user}
          csrfToken={appState.csrfToken}
          onSessionExpired={handleSessionExpired}
        />
      ) : activePage === 'users' ? (
        <UserAdministrationPanel
          actor={appState.user}
          csrfToken={appState.csrfToken}
          onSessionExpired={handleSessionExpired}
        />
      ) : activePage === 'settings' ? (
        <SettingsPage
          user={appState.user}
          csrfToken={appState.csrfToken}
          onNavigate={setPage}
          onSessionExpired={handleSessionExpired}
          onSettingsSaved={(settings) => {
            setCoordinationSettings(settings)
            setSettingsLoadError('')
          }}
        />
      ) : activePage === 'audit' ? (
        <AuditPage onSessionExpired={handleSessionExpired} />
      ) : (
        <SectionPlaceholder page={activePage} />
      )}
    </AuthenticatedShell>
  )
}

function LoginScreen({
  onLogin,
}: {
  onLogin: (username: string, password: string) => Promise<void>
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')

    try {
      await onLogin(username, password)
    } catch (loginError) {
      setError(errorMessage(loginError))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="login-layout">
      <header className="login-header">
        <a className="brand" href="/" aria-label="Coordinación de monaguillos">
          <span className="brand-mark" aria-hidden="true">
            C
          </span>
          <span className="brand-copy">
            <strong>Coordinación</strong>
            <span>Monaguillos</span>
          </span>
        </a>
        <span className="topbar-caption">Acceso para operadores</span>
      </header>

      <section className="login-main" aria-labelledby="login-title">
        <div className="login-intro">
          <p className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            COORDINACIÓN
          </p>
          <h1>Un espacio para servir en equipo.</h1>
          <p>
            Ingresa con la cuenta que te proporcionó el administrador de la
            coordinación.
          </p>
        </div>

        <form className="login-card" onSubmit={handleSubmit}>
          <div className="login-card-heading">
            <span className="card-label">CUENTA DE OPERADOR</span>
            <h2 id="login-title">Iniciar sesión</h2>
            <p>Usa tu nombre de usuario y contraseña.</p>
          </div>

          <label className="field">
            <span>Nombre de usuario</span>
            <input
              autoComplete="username"
              maxLength={120}
              name="username"
              onChange={(event) => setUsername(event.target.value)}
              required
              value={username}
            />
          </label>

          <label className="field">
            <span>Contraseña</span>
            <input
              autoComplete="current-password"
              maxLength={72}
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button
            className="button button-primary login-submit"
            disabled={pending}
            type="submit"
          >
            {pending ? 'Verificando…' : 'Entrar'}
          </button>
          <p className="login-security-note">
            Sesión protegida. No compartas tus credenciales.
          </p>
        </form>
      </section>
      <footer className="login-footer">Coordinación de monaguillos</footer>
    </main>
  )
}

function UserAdministrationPanel({
  actor,
  csrfToken,
  onSessionExpired,
}: {
  actor: SessionUser
  csrfToken: string
  onSessionExpired: () => void
}) {
  const canManageUsers = actor.permissions.includes('users.manage')
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [roles, setRoles] = useState<UserRole[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyUserId, setBusyUserId] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [roleId, setRoleId] = useState('')
  const [formError, setFormError] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    listUsers(controller.signal)
      .then((response) => {
        setUsers(response.users)
        setRoles(response.roles)
        setLoadError('')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
          return
        }
        setLoadError(errorMessage(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [onSessionExpired])

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCreating(true)
    setFormError('')
    setNotice('')

    try {
      const newUser = await createUser(username, password, roleId, csrfToken)
      setUsers((currentUsers) =>
        [...currentUsers, newUser].sort((a, b) =>
          a.username.localeCompare(b.username),
        ),
      )
      setUsername('')
      setPassword('')
      setRoleId('')
      setNotice('La cuenta se creó correctamente.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
        return
      }
      setFormError(errorMessage(error))
    } finally {
      setCreating(false)
    }
  }

  async function handleUpdateUser(
    targetUser: ManagedUser,
    changes: { roleId?: string; isActive?: boolean },
  ) {
    setBusyUserId(targetUser.id)
    setNotice('')
    setFormError('')

    try {
      const updatedUser = await updateUser(
        targetUser.id,
        changes,
        csrfToken,
      )
      setUsers((currentUsers) =>
        currentUsers.map((current) =>
          current.id === updatedUser.id ? updatedUser : current,
        ),
      )
      setNotice('Los cambios de la cuenta se guardaron.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
        return
      }
      setFormError(errorMessage(error))
    } finally {
      setBusyUserId('')
    }
  }

  async function handleResetPassword(
    targetUser: ManagedUser,
    nextPassword: string,
  ): Promise<boolean> {
    setBusyUserId(targetUser.id)
    setNotice('')
    setFormError('')

    try {
      await resetUserPassword(targetUser.id, nextPassword, csrfToken)

      if (targetUser.id === actor.id) {
        onSessionExpired()
        return false
      }

      setNotice(`Se restableció la contraseña de ${targetUser.username}.`)
      return true
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
        return false
      }
      setFormError(errorMessage(error))
      return false
    } finally {
      setBusyUserId('')
    }
  }

  const activeUsers = users.filter((managedUser) => managedUser.isActive).length

  return (
    <>
      <div className="breadcrumb">
        <span>Administración</span>
        <span aria-hidden="true">/</span>
        <strong>Usuarios</strong>
      </div>
      <section className="page-heading">
        <p className="eyebrow">
          <span className="eyebrow-line" aria-hidden="true" />
          ACCESO Y PERMISOS
        </p>
        <h1>Usuarios</h1>
        <p>Administra las cuentas de los operadores del sistema.</p>
      </section>

      {notice && (
        <p className="form-success" role="status">
          {notice}
        </p>
      )}
      {formError && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}

      {canManageUsers && (
        <section className="admin-panel" aria-labelledby="create-user-title">
          <div className="panel-heading">
            <div>
              <p className="card-label">NUEVA CUENTA</p>
              <h2 id="create-user-title">Crear usuario</h2>
            </div>
            <span className="user-count">{activeUsers} de 5 cuentas activas</span>
          </div>
          <form className="create-user-form" onSubmit={handleCreateUser}>
            <label className="field">
              <span>Nombre de usuario</span>
              <input
                autoComplete="off"
                maxLength={120}
                onChange={(event) => setUsername(event.target.value)}
                pattern="[A-Za-z0-9._-]{3,120}"
                required
                value={username}
              />
            </label>
            <label className="field">
              <span>Contraseña inicial</span>
              <input
                autoComplete="new-password"
                maxLength={72}
                minLength={12}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
              <small>Usa entre 12 y 72 bytes; el servidor valida el límite.</small>
            </label>
            <label className="field">
              <span>Rol</span>
              <select
                onChange={(event) => setRoleId(event.target.value)}
                required
                value={roleId}
              >
                <option value="">Selecciona un rol</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button button-primary create-user-submit"
              disabled={creating || activeUsers >= 5}
              type="submit"
            >
              {creating ? 'Creando…' : 'Crear cuenta'}
            </button>
          </form>
        </section>
      )}

      <section className="admin-panel users-panel" aria-labelledby="users-list-title">
        <div className="panel-heading">
          <div>
            <p className="card-label">CUENTAS REGISTRADAS</p>
            <h2 id="users-list-title">Operadores</h2>
          </div>
          {!canManageUsers && <span className="user-count">Solo lectura</span>}
        </div>

        {loading ? (
          <p className="panel-message" role="status">
            Cargando cuentas…
          </p>
        ) : loadError ? (
          <div className="empty-state">
            <p role="alert">{loadError}</p>
            <button
              className="button button-secondary"
              onClick={() => window.location.reload()}
              type="button"
            >
              Recargar
            </button>
          </div>
        ) : users.length === 0 ? (
          <p className="panel-message">No hay cuentas registradas.</p>
        ) : (
          <div className="user-list">
            {users.map((managedUser) => (
              <ManagedUserRow
                actor={actor}
                busy={busyUserId === managedUser.id}
                canManage={canManageUsers}
                key={managedUser.id}
                onResetPassword={(nextPassword) =>
                  handleResetPassword(managedUser, nextPassword)
                }
                onUpdate={(changes) => handleUpdateUser(managedUser, changes)}
                roles={roles}
                user={managedUser}
              />
            ))}
          </div>
        )}
      </section>
    </>
  )
}

function ManagedUserRow({
  actor,
  busy,
  canManage,
  onResetPassword,
  onUpdate,
  roles,
  user,
}: {
  actor: SessionUser
  busy: boolean
  canManage: boolean
  onResetPassword: (password: string) => Promise<boolean>
  onUpdate: (changes: { roleId?: string; isActive?: boolean }) => Promise<void>
  roles: UserRole[]
  user: ManagedUser
}) {
  const [resetOpen, setResetOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [resetError, setResetError] = useState('')
  const isCurrentUser = actor.id === user.id

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResetError('')

    if (password !== confirmation) {
      setResetError('Las contraseñas no coinciden.')
      return
    }

    const reset = await onResetPassword(password)

    if (!reset) {
      return
    }

    setPassword('')
    setConfirmation('')
    setResetOpen(false)
  }

  return (
    <article className="user-row">
      <div className="user-row-main">
        <div className="user-avatar" aria-hidden="true">
          {user.username.slice(0, 1).toUpperCase()}
        </div>
        <div className="user-identity">
          <strong>{user.username}</strong>
          <span>
            {user.isActive ? 'Cuenta activa' : 'Cuenta desactivada'}
            {isCurrentUser ? ' · Tú' : ''}
          </span>
          <small>
            Último acceso:{' '}
            {user.lastLoginAt
              ? new Date(`${user.lastLoginAt.replace(' ', 'T')}Z`).toLocaleString()
              : 'Sin registro'}
          </small>
        </div>
      </div>

      <div className="user-row-controls">
        <label className="field compact-field">
          <span>Rol</span>
          <select
            aria-label={`Rol de ${user.username}`}
            disabled={!canManage || busy || (isCurrentUser && user.role.code === 'administrator')}
            onChange={(event) => void onUpdate({ roleId: event.target.value })}
            value={user.role.id}
          >
            {roles.map((role) => (
              <option
                disabled={isCurrentUser && role.code !== 'administrator'}
                key={role.id}
                value={role.id}
              >
                {role.name}
              </option>
            ))}
          </select>
        </label>
        {canManage && (
          <div className="user-actions">
            <button
              className="button button-secondary"
              disabled={busy || isCurrentUser}
              onClick={() => void onUpdate({ isActive: !user.isActive })}
              type="button"
            >
              {user.isActive ? 'Desactivar' : 'Activar'}
            </button>
            <button
              className="button button-quiet"
              disabled={busy}
              onClick={() => setResetOpen((open) => !open)}
              type="button"
            >
              Restablecer contraseña
            </button>
          </div>
        )}
      </div>

      {resetOpen && canManage && (
        <form className="reset-password-form" onSubmit={handleReset}>
          <label className="field">
            <span>Nueva contraseña</span>
            <input
              autoComplete="new-password"
              maxLength={72}
              minLength={12}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          <label className="field">
            <span>Confirmar contraseña</span>
            <input
              autoComplete="new-password"
              maxLength={72}
              minLength={12}
              onChange={(event) => setConfirmation(event.target.value)}
              required
              type="password"
              value={confirmation}
            />
          </label>
          <div className="reset-actions">
            <button className="button button-primary" disabled={busy} type="submit">
              Guardar contraseña
            </button>
            <button
              className="button button-quiet"
              onClick={() => setResetOpen(false)}
              type="button"
            >
              Cancelar
            </button>
          </div>
          {resetError && (
            <p className="form-error" role="alert">
              {resetError}
            </p>
          )}
        </form>
      )}
    </article>
  )
}

export default App
