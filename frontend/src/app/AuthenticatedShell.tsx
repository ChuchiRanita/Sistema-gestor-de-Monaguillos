import { useState } from 'react'
import type { ReactNode } from 'react'
import type { SessionUser } from '../services/api'
import {
  getVisibleNavigation,
  type SectionId,
} from './navigation'

const iconPaths: Record<SectionId, string> = {
  home: 'm3.75 10.5 8.25-6.75 8.25 6.75v9a.75.75 0 0 1-.75.75h-5.25v-6h-4.5v6H4.5a.75.75 0 0 1-.75-.75v-9Z',
  monaguillos:
    'M16.5 20v-1.6a3.4 3.4 0 0 0-3.4-3.4H7.4A3.4 3.4 0 0 0 4 18.4V20m8.5-11a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm4 1.5a2.5 2.5 0 1 0 0-5m1.5 9.5h.6a3.4 3.4 0 0 1 3.4 3.4V20',
  attendance:
    'M9 6.75h10.5M9 12h10.5M9 17.25h10.5M4.5 6.75h.01M4.5 12h.01M4.5 17.25h.01',
  evaluations:
    'M4.5 19.5h15m-12-3v-4.5m4.5 4.5v-9m4.5 9V7.5',
  celebrations:
    'M7.5 3.75v3m9-3v3m-12 2.25h15m-15-4.5h15a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V6a1.5 1.5 0 0 1 1.5-1.5Z',
  services:
    'M12 3.75v2.1m0 12.3v2.1m8.25-8.25h-2.1m-12.3 0h-2.1m14.1-5.85-1.5 1.5m-8.7 8.7-1.5 1.5m11.7 0-1.5-1.5m-8.7-8.7-1.5-1.5M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z',
  users:
    'M16 20v-1.6a3.4 3.4 0 0 0-3.4-3.4H7.4A3.4 3.4 0 0 0 4 18.4V20m12-11a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm1 3.2a3.2 3.2 0 0 1 3 3.2V20',
  audit:
    'M12 8v4l2.5 1.5M20.25 12a8.25 8.25 0 1 1-2.42-5.83M20.25 4.5v4.75H15.5',
  settings:
    'M12 8.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Zm0-4.5v2m0 12.5v2m8.25-8.25h-2m-12.5 0h-2m14.08-5.83-1.42 1.42m-8.82 8.82-1.42 1.42m11.66 0-1.42-1.42m-8.82-8.82-1.42-1.42',
}

function NavigationIcon({ section }: { section: SectionId }) {
  return (
    <span className="nav-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path
          d={iconPaths[section]}
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

export default function AuthenticatedShell({
  children,
  page,
  user,
  organizationName,
  organizationNameError,
  onNavigate,
  onLogout,
}: {
  children: ReactNode
  page: SectionId
  user: SessionUser
  organizationName: string | null
  organizationNameError: string
  onNavigate: (page: SectionId) => void
  onLogout: () => Promise<void>
}) {
  const [logoutError, setLogoutError] = useState('')
  const [pending, setPending] = useState(false)
  const visibleNavigation = getVisibleNavigation(user.permissions)

  function navigateFromSelect(sectionId: string) {
    const section = visibleNavigation.find((item) => item.id === sectionId)

    if (section) {
      onNavigate(section.id)
    }
  }

  async function handleLogout() {
    setPending(true)
    setLogoutError('')

    try {
      await onLogout()
    } catch (error) {
      setLogoutError(
        error instanceof Error ? error.message : 'No fue posible cerrar sesión.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          aria-label="Ir al inicio"
          className="brand"
          onClick={() => onNavigate('home')}
          type="button"
        >
          <span className="brand-mark" aria-hidden="true">
            C
          </span>
          <span className="brand-copy">
            <strong>{organizationName?.trim() || 'Coordinación'}</strong>
            <span>Monaguillos</span>
          </span>
        </button>
        <div className="topbar-account">
          <div className="account-summary" aria-label="Usuario autenticado">
            <strong>{user.username}</strong>
            <span>{user.role.name}</span>
          </div>
          <button
            className="button button-quiet logout-button"
            disabled={pending}
            onClick={handleLogout}
            type="button"
          >
            <span className="logout-label-full">
              {pending ? 'Saliendo…' : 'Cerrar sesión'}
            </span>
            <span className="logout-label-short">
              {pending ? 'Saliendo…' : 'Salir'}
            </span>
          </button>
        </div>
      </header>
      {organizationNameError && (
        <p className="form-error settings-brand-error" role="status">
          {organizationNameError}
        </p>
      )}

      <div className="workspace">
        <aside className="sidebar" aria-label="Navegación principal">
          <p className="sidebar-label">ESPACIO DE TRABAJO</p>
          <nav className="sidebar-navigation">
            {visibleNavigation.map((item) => (
              <button
                aria-current={page === item.id ? 'page' : undefined}
                className={`nav-link ${page === item.id ? 'nav-link-active' : ''}`}
                key={item.id}
                onClick={() => onNavigate(item.id)}
                type="button"
              >
                <NavigationIcon section={item.id} />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
          <div className="sidebar-footer">
            <span className="sidebar-indicator" aria-hidden="true" />
            <span>Sesión activa</span>
          </div>
        </aside>

        <main className="main-content">
          <label className="mobile-navigation">
            <span>Sección</span>
            <select
              aria-label="Sección actual"
              onChange={(event) => navigateFromSelect(event.currentTarget.value)}
              value={page}
            >
              {visibleNavigation.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {logoutError && (
            <p className="form-error logout-error" role="alert">
              {logoutError}
            </p>
          )}
          {children}
          <footer className="page-footer">
            <span>Coordinación de monaguillos</span>
            <span>{user.role.name}</span>
          </footer>
        </main>
      </div>
    </div>
  )
}
