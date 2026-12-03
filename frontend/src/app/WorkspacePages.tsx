import { useEffect, useState } from 'react'
import type { SessionUser } from '../services/api'
import { getApiHealth } from '../services/api'
import {
  getSection,
  getVisibleNavigation,
  type SectionId,
} from './navigation'

const summarySections: Array<{
  id: SectionId
  label: string
  detail: string
}> = [
  {
    id: 'monaguillos',
    label: 'Monaguillos',
    detail: 'Los datos aparecerán aquí cuando estén disponibles.',
  },
  {
    id: 'attendance',
    label: 'Asistencias',
    detail: 'Los datos aparecerán aquí cuando estén disponibles.',
  },
  {
    id: 'evaluations',
    label: 'Evaluaciones',
    detail: 'Los datos aparecerán aquí cuando estén disponibles.',
  },
  {
    id: 'celebrations',
    label: 'Próximas celebraciones',
    detail: 'Los datos aparecerán aquí cuando estén disponibles.',
  },
]

function getGreeting(date: Date): string {
  const hour = date.getHours()

  if (hour < 12) {
    return 'Buenos días'
  }

  if (hour < 19) {
    return 'Buenas tardes'
  }

  return 'Buenas noches'
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

export function DashboardPage({
  user,
  onNavigate,
}: {
  user: SessionUser
  onNavigate: (page: SectionId) => void
}) {
  const [apiState, setApiState] = useState<
    | { status: 'checking' }
    | { status: 'connected'; service: string }
    | { status: 'error'; message: string }
  >({ status: 'checking' })
  const [today] = useState(() => new Date())
  const visibleNavigation = getVisibleNavigation(user.permissions)
  const availableSectionIds = new Set(visibleNavigation.map((item) => item.id))

  useEffect(() => {
    const controller = new AbortController()

    getApiHealth(controller.signal)
      .then((health) => {
        setApiState({ status: 'connected', service: health.service })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setApiState({ status: 'error', message: getErrorMessage(error) })
        }
      })

    return () => controller.abort()
  }, [])

  const dateLabel = new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(today)
  const apiStatusText =
    apiState.status === 'checking'
      ? 'Comprobando API…'
      : apiState.status === 'connected'
        ? 'API disponible'
        : 'No se pudo conectar'

  return (
    <>
      <section className="welcome-panel dashboard-hero" aria-labelledby="welcome-title">
        <div className="welcome-copy">
          <p className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            {dateLabel}
          </p>
          <h1 id="welcome-title">{getGreeting(today)}, {user.username}</h1>
          <p className="welcome-description">
            Este es el espacio de trabajo de la coordinación de monaguillos.
          </p>
        </div>
      </section>

      <section className="dashboard-section" aria-labelledby="summary-title">
        <div className="section-title-row">
          <div>
            <p className="card-label">RESUMEN</p>
            <h2 id="summary-title">La coordinación en un vistazo</h2>
          </div>
        </div>
        <div className="summary-grid">
          {summarySections.map((section) => {
            const canOpenSection = availableSectionIds.has(section.id)

            return (
              <article className="summary-card" key={section.id}>
                <p className="summary-label">{section.label}</p>
                <p className="summary-value">—</p>
                <p className="summary-detail">{section.detail}</p>
                {canOpenSection && (
                  <button
                    className="text-link"
                    onClick={() => onNavigate(section.id)}
                    type="button"
                  >
                    Abrir sección <span aria-hidden="true">→</span>
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <div className="dashboard-lower-grid">
        <section className="activity-panel" aria-labelledby="activity-title">
          <div className="section-title-row">
            <div>
              <p className="card-label">SEGUIMIENTO</p>
              <h2 id="activity-title">Actividad reciente</h2>
            </div>
          </div>
          <div className="activity-empty">
            <span className="empty-mark" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <p>Aún no hay actividad para mostrar.</p>
          </div>
        </section>

        <section className="quick-links-panel" aria-labelledby="quick-links-title">
          <div className="section-title-row">
            <div>
              <p className="card-label">NAVEGACIÓN</p>
              <h2 id="quick-links-title">Accesos rápidos</h2>
            </div>
          </div>
          <div className="quick-links">
            {visibleNavigation
              .filter((item) => item.id !== 'home')
              .slice(0, 4)
              .map((item) => (
                <button
                  className="quick-link"
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  type="button"
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true">→</span>
                </button>
              ))}
          </div>
        </section>
      </div>

      <section className="api-status-panel" aria-label="Estado de conexión">
        <span
          className={`connection-dot connection-dot-${apiState.status}`}
          aria-hidden="true"
        />
        <div>
          <strong>{apiStatusText}</strong>
          {apiState.status === 'connected' && (
            <span> Servicio: {apiState.service}</span>
          )}
          {apiState.status === 'error' && <span> {apiState.message}</span>}
        </div>
      </section>
    </>
  )
}

export function SectionPlaceholder({ page }: { page: SectionId }) {
  const section = getSection(page)

  return (
    <>
      <div className="breadcrumb">
        <span>Coordinación</span>
        <span aria-hidden="true">/</span>
        <strong>{section.label}</strong>
      </div>
      <section className="page-heading" aria-labelledby="section-title">
        <p className="eyebrow">
          <span className="eyebrow-line" aria-hidden="true" />
          ESPACIO DE TRABAJO
        </p>
        <h1 id="section-title">{section.label}</h1>
        <p>{section.description}</p>
      </section>
      <section className="section-placeholder" aria-label={`Estado de ${section.label}`}>
        <span className="empty-mark" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <h2>Aún no hay datos para mostrar</h2>
        <p>Los registros de esta sección aparecerán aquí cuando estén disponibles.</p>
      </section>
    </>
  )
}
