import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ApiError,
  getApiHealth,
  getCoordinationSettings,
  saveCoordinationSettings,
} from '../../services/api'
import type {
  CoordinationSettings,
  SessionUser,
} from '../../services/api'
import { getVisibleNavigation, type SectionId } from '../../app/navigation'
import BackupManagement from './BackupManagement'
import './BackupManagement.css'
import './SettingsPage.css'

const catalogAccess: Array<{
  id: SectionId
  title: string
  description: string
}> = [
  {
    id: 'attendance',
    title: 'Tipos de actividad',
    description: 'Se agregan al crear una sesión de asistencia.',
  },
  {
    id: 'services',
    title: 'Tipos de servicio litúrgico',
    description: 'Se administran junto con los horarios habituales de misa.',
  },
  {
    id: 'evaluations',
    title: 'Tipos y plantillas de evaluación',
    description: 'Se administran dentro del módulo de Evaluaciones.',
  },
  {
    id: 'celebrations',
    title: 'Tipos de celebración y roles',
    description: 'Se administran dentro del módulo de Celebraciones.',
  },
  {
    id: 'users',
    title: 'Usuarios y permisos',
    description: 'Las cuentas y sus accesos se administran en Usuarios.',
  },
]

function messageOf(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'No se pudo completar la operación. Verifica tu conexión e inténtalo de nuevo.'
}

export default function SettingsPage({
  user,
  csrfToken,
  onNavigate,
  onSessionExpired,
  onSettingsSaved,
}: {
  user: SessionUser
  csrfToken: string
  onNavigate: (page: SectionId) => void
  onSessionExpired: () => void
  onSettingsSaved: (settings: CoordinationSettings) => void
}) {
  const [settings, setSettings] = useState<CoordinationSettings | null>(null)
  const [organizationName, setOrganizationName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')
  const [apiRevision, setApiRevision] = useState(0)
  const [apiState, setApiState] = useState<{
    revision: number
    status: 'checking' | 'connected' | 'unavailable'
  }>({ revision: 0, status: 'checking' })
  const currentApiStatus =
    apiState.revision === apiRevision ? apiState.status : 'checking'
  const availableSections = useMemo(
    () => new Set(getVisibleNavigation(user.permissions).map((item) => item.id)),
    [user.permissions],
  )

  useEffect(() => {
    const controller = new AbortController()

    getCoordinationSettings(controller.signal)
      .then((value) => {
        setSettings(value)
        setOrganizationName(value.organizationName ?? '')
        setLoadError('')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
          return
        }
        setLoadError(messageOf(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [onSessionExpired])

  useEffect(() => {
    const controller = new AbortController()
    getApiHealth(controller.signal)
      .then(() => setApiState({ revision: apiRevision, status: 'connected' }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setApiState({ revision: apiRevision, status: 'unavailable' })
        }
      })

    return () => controller.abort()
  }, [apiRevision])

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    setNotice('')

    try {
      const saved = await saveCoordinationSettings(organizationName, csrfToken)
      setSettings(saved)
      setOrganizationName(saved.organizationName ?? '')
      onSettingsSaved(saved)
      setNotice('El nombre de la coordinación se guardó correctamente.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
        return
      }
      setSaveError(messageOf(error))
    } finally {
      setSaving(false)
    }
  }

  const apiStatus =
    currentApiStatus === 'checking'
      ? 'Comprobando la conexión…'
      : currentApiStatus === 'connected'
        ? 'API disponible'
        : 'No se pudo conectar con la API.'

  return (
    <>
      <header className="page-heading settings-heading">
        <p className="eyebrow">
          <span className="eyebrow-line" aria-hidden="true" />
          COORDINACIÓN
        </p>
        <h1>Configuración</h1>
        <p>Administra el nombre de la coordinación y encuentra dónde ajustar cada catálogo.</p>
      </header>

      <section className="settings-section" aria-labelledby="settings-general-title">
        <div className="settings-section-heading">
          <div>
            <p className="card-label">DATOS GENERALES</p>
            <h2 id="settings-general-title">Nombre de la coordinación</h2>
            <p>Este nombre aparece en el encabezado cuando se ha configurado.</p>
          </div>
        </div>

        {loadError && (
          <>
            <p className="form-error" role="alert">{loadError}</p>
            <p className="settings-help">
              Vuelve a abrir Configuración antes de guardar para evitar reemplazar un dato que no se pudo cargar.
            </p>
          </>
        )}
        {saveError && <p className="form-error" role="alert">{saveError}</p>}
        {notice && <p className="settings-notice" role="status">{notice}</p>}

        <form className="settings-general-form" onSubmit={handleSave}>
          <label className="field">
            <span>Nombre de la coordinación o iglesia</span>
            <input
              autoComplete="organization"
              maxLength={120}
              onChange={(event) => setOrganizationName(event.currentTarget.value)}
              placeholder="Escribe el nombre que deseas mostrar"
              value={organizationName}
              disabled={loading || saving || settings === null}
            />
            <small>
              Es opcional. Si lo dejas vacío, se mostrará el nombre general de la aplicación.
            </small>
          </label>
          {loading && <p className="settings-help" role="status">Cargando el dato guardado…</p>}
          {settings && (
            <p className="settings-help">
              {settings.organizationName
                ? `Nombre guardado: ${settings.organizationName}`
                : 'Todavía no se ha guardado un nombre institucional.'}
            </p>
          )}
          <button
            className="button button-primary"
            disabled={loading || saving || settings === null}
            type="submit"
          >
            {saving ? 'Guardando…' : 'Guardar nombre'}
          </button>
        </form>
      </section>

      <section className="settings-section" aria-labelledby="settings-catalogs-title">
        <div className="settings-section-heading">
          <div>
            <p className="card-label">CATÁLOGOS Y ACCESOS</p>
            <h2 id="settings-catalogs-title">Dónde administrar cada opción</h2>
            <p>Los catálogos existentes se mantienen en el módulo que los utiliza.</p>
          </div>
        </div>
        <div className="settings-links-grid">
          {catalogAccess
            .filter((item) => availableSections.has(item.id))
            .map((item) => (
              <article className="settings-link-card" key={item.id}>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
                <button
                  className="text-link"
                  onClick={() => onNavigate(item.id)}
                  type="button"
                >
                  Abrir módulo <span aria-hidden="true">→</span>
                </button>
              </article>
            ))}
        </div>
      </section>

      <section className="settings-section settings-system" aria-labelledby="settings-system-title">
        <div className="settings-section-heading">
          <div>
            <p className="card-label">INFORMACIÓN DEL SISTEMA</p>
            <h2 id="settings-system-title">Conexión con la aplicación</h2>
          </div>
        </div>
        <div className="settings-api-status" aria-live="polite">
          <span className={`settings-status-dot settings-status-${currentApiStatus}`} aria-hidden="true" />
          <span>{apiStatus}</span>
          {currentApiStatus === 'unavailable' && (
            <button
              className="text-link"
              onClick={() => setApiRevision((value) => value + 1)}
              type="button"
            >
              Volver a comprobar
            </button>
          )}
        </div>
      </section>

      {user.permissions.includes('backups.manage') && (
        <BackupManagement
          csrfToken={csrfToken}
          onSessionExpired={onSessionExpired}
        />
      )}
    </>
  )
}
