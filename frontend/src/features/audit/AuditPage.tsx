import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ApiError,
  listAuditEvents,
} from '../../services/api'
import type { AuditEvent, AuditResponse } from '../../services/api'
import './AuditPage.css'

const PAGE_SIZE = 25

const emptyFilters = {
  module: '',
  action: '',
  userId: '',
  dateFrom: '',
  dateTo: '',
}

const moduleLabels: Record<string, string> = {
  monaguillos: 'Monaguillos',
  attendance: 'Asistencias',
  backups: 'Respaldos',
  evaluations: 'Evaluaciones',
  celebrations: 'Celebraciones',
  mass_schedules: 'Horarios de misa',
  users: 'Usuarios',
  settings: 'Configuración',
  system: 'Sistema',
}

const actionLabels: Record<string, string> = {
  activated: 'Monaguillo reactivado',
  attendance_participant_added: 'Participante agregado a una sesión',
  attendance_record_updated: 'Marca de asistencia modificada',
  attendance_session_closed: 'Sesión de asistencia cerrada',
  attendance_session_created: 'Sesión de asistencia creada',
  attendance_session_reopened: 'Sesión de asistencia reabierta',
  attendance_session_updated: 'Sesión de asistencia modificada',
  attendance_type_created: 'Tipo de actividad creado',
  'backup.created': 'Respaldo creado',
  'backup.deleted': 'Respaldo eliminado',
  'backup.downloaded': 'Descarga de respaldo solicitada',
  'backup.restore_recorded': 'Restauración manual registrada',
  celebration_assignment_created: 'Asignación de celebración creada',
  celebration_assignment_removed: 'Asignación de celebración retirada',
  celebration_cancelled: 'Celebración cancelada',
  celebration_created: 'Celebración creada',
  celebration_requirements_updated: 'Puestos requeridos modificados',
  celebration_status_changed: 'Estado de celebración modificado',
  celebration_type_created: 'Tipo de celebración creado',
  celebration_type_updated: 'Tipo de celebración modificado',
  celebration_updated: 'Celebración modificada',
  closed: 'Registro cerrado',
  coordination_name_updated: 'Nombre de la coordinación modificado',
  created: 'Registro creado',
  deactivated: 'Monaguillo desactivado',
  deleted: 'Registro eliminado',
  evaluation_application_closed: 'Aplicación de evaluación cerrada',
  evaluation_application_created: 'Aplicación de evaluación creada',
  evaluation_application_reopened: 'Aplicación de evaluación reabierta',
  evaluation_application_updated: 'Aplicación de evaluación modificada',
  evaluation_participant_added: 'Participante agregado a una evaluación',
  evaluation_result_saved: 'Resultado individual guardado',
  evaluation_template_created: 'Plantilla de evaluación creada',
  evaluation_template_version_created: 'Nueva versión de plantilla creada',
  evaluation_type_created: 'Tipo de evaluación creado',
  evaluation_type_updated: 'Tipo de evaluación modificado',
  liturgical_role_created: 'Rol litúrgico creado',
  liturgical_role_updated: 'Rol litúrgico modificado',
  photo_removed: 'Fotografía retirada',
  photo_updated: 'Fotografía actualizada',
  updated: 'Registro modificado',
  'user.created': 'Usuario creado',
  'user.initial_administrator_created': 'Administrador inicial creado',
  'user.password_reset': 'Contraseña restablecida',
  'user.updated': 'Cuenta de usuario modificada',
}

const entityLabels: Record<string, string> = {
  attendance: 'Registro de asistencia',
  backup: 'Respaldo',
  celebration: 'Celebración o asignación',
  coordination_settings: 'Configuración de la coordinación',
  evaluation: 'Evaluación o resultado',
  mass_schedule_period: 'Periodo de horarios',
  monaguillo: 'Expediente de monaguillo',
  service: 'Tipo de servicio litúrgico',
  user: 'Cuenta de usuario',
}

type Filters = typeof emptyFilters

function messageOf(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'No se pudo cargar el historial. Verifica tu conexión e inténtalo de nuevo.'
}

function actionLabel(action: string): string {
  return actionLabels[action] ??
    action.replace(/[._]/g, ' ').replace(/^./, (letter) => letter.toLocaleUpperCase('es-MX'))
}

function eventActionLabel(event: AuditEvent): string {
  if (event.module === 'monaguillos' && event.action === 'created') {
    return 'Expediente de monaguillo creado'
  }
  if (event.module === 'monaguillos' && event.action === 'updated') {
    return 'Expediente de monaguillo modificado'
  }
  if (event.module === 'mass_schedules' && event.entityType === 'service') {
    if (event.action === 'created') return 'Tipo de servicio litúrgico creado'
    if (event.action === 'updated') return 'Tipo de servicio litúrgico modificado'
  }
  if (event.module === 'mass_schedules' && event.entityType === 'mass_schedule_period') {
    if (event.action === 'created') return 'Periodo de horarios creado'
    if (event.action === 'updated') return 'Periodo de horarios modificado'
    if (event.action === 'closed') return 'Periodo de horarios cerrado'
    if (event.action === 'deleted') return 'Periodo de horarios eliminado'
  }

  return actionLabel(event.action)
}

function formatTimestamp(value: string): string {
  const [datePart, timePart] = value.split(' ')
  const date = new Date(`${datePart}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || !timePart) return value

  const formattedDate = new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date)

  return `${formattedDate}, ${timePart.slice(0, 5)}`
}

function moduleLabel(module: string): string {
  return moduleLabels[module] ?? module
}

function entityLabel(entityType: string): string {
  return entityLabels[entityType] ?? 'Registro'
}

function resultLabel(result: string): string {
  if (result === 'success') return 'Exitosa'
  if (result === 'failure') return 'Fallida'
  return 'Registrada'
}

function AuditEventCard({ event }: { event: AuditEvent }) {
  return (
    <article className="audit-event-card">
      <header className="audit-event-heading">
        <div>
          <span className="audit-module-tag">{moduleLabel(event.module)}</span>
          <h2>{eventActionLabel(event)}</h2>
        </div>
        <span
          className={`audit-result ${event.result === 'success' ? 'is-success' : ''}`}
        >
          {resultLabel(event.result)}
        </span>
      </header>
      <dl className="audit-event-details">
        <div>
          <dt>Fecha y hora</dt>
          <dd>
            <time dateTime={event.occurredAt.replace(' ', 'T')}>
              {formatTimestamp(event.occurredAt)}
            </time>
          </dd>
        </div>
        <div>
          <dt>Usuario responsable</dt>
          <dd>{event.actorUsername}</dd>
        </div>
        <div className="audit-event-record">
          <dt>Registro afectado</dt>
          <dd>
            <span>{entityLabel(event.entityType)}</span>
            <code title={event.entityId}>{event.entityId}</code>
          </dd>
        </div>
      </dl>
      <p className="audit-event-context">{event.contextSummary}</p>
    </article>
  )
}

export default function AuditPage({
  onSessionExpired,
}: {
  onSessionExpired: () => void
}) {
  const [draftFilters, setDraftFilters] = useState<Filters>(emptyFilters)
  const [activeFilters, setActiveFilters] = useState<Filters>(emptyFilters)
  const [page, setPage] = useState(1)
  const [response, setResponse] = useState<AuditResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    listAuditEvents(
      { ...activeFilters, page, perPage: PAGE_SIZE },
      controller.signal,
    )
      .then(setResponse)
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return
        if (requestError instanceof ApiError && requestError.status === 401) {
          onSessionExpired()
          return
        }
        setError(messageOf(requestError))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [activeFilters, onSessionExpired, page])

  function updateDraft(key: keyof Filters, value: string) {
    setDraftFilters((current) => ({ ...current, [key]: value }))
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const changed = Object.keys(emptyFilters).some(
      (key) => draftFilters[key as keyof Filters] !== activeFilters[key as keyof Filters],
    )
    if (changed || page !== 1) setLoading(true)
    setError('')
    setPage(1)
    setActiveFilters({ ...draftFilters })
  }

  function clearFilters() {
    const changed =
      Object.keys(emptyFilters).some((key) => draftFilters[key as keyof Filters] !== '')
      || Object.keys(emptyFilters).some((key) => activeFilters[key as keyof Filters] !== '')
      || page !== 1
    if (changed) setLoading(true)
    setError('')
    setDraftFilters({ ...emptyFilters })
    setActiveFilters({ ...emptyFilters })
    setPage(1)
  }

  const events = response?.items ?? []
  const pageCount = response?.pagination.pageCount ?? 1
  const total = response?.pagination.total ?? 0

  return (
    <section className="audit-module">
      <header className="audit-heading">
        <div>
          <p className="eyebrow">Control de acciones</p>
          <h1>Auditoría</h1>
          <p>Consulta quién realizó cambios y cuándo. Las horas corresponden al servidor.</p>
        </div>
      </header>

      <form className="audit-filters" onSubmit={applyFilters}>
        <label className="field">
          <span>Módulo</span>
          <select
            onChange={(event) => updateDraft('module', event.currentTarget.value)}
            value={draftFilters.module}
          >
            <option value="">Todos</option>
            {Object.entries(moduleLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Acción</span>
          <select
            onChange={(event) => updateDraft('action', event.currentTarget.value)}
            value={draftFilters.action}
          >
            <option value="">Todas</option>
            {(response?.filters.actions ?? []).map((action) => (
              <option key={action} value={action}>{actionLabel(action)}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Usuario</span>
          <select
            onChange={(event) => updateDraft('userId', event.currentTarget.value)}
            value={draftFilters.userId}
          >
            <option value="">Todos</option>
            {(response?.filters.users ?? []).map((user) => (
              <option key={user.id} value={user.id}>{user.username}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Desde</span>
          <input
            max={draftFilters.dateTo || undefined}
            onChange={(event) => updateDraft('dateFrom', event.currentTarget.value)}
            type="date"
            value={draftFilters.dateFrom}
          />
        </label>
        <label className="field">
          <span>Hasta</span>
          <input
            min={draftFilters.dateFrom || undefined}
            onChange={(event) => updateDraft('dateTo', event.currentTarget.value)}
            type="date"
            value={draftFilters.dateTo}
          />
        </label>
        <div className="audit-filter-actions">
          <button className="button button-primary" type="submit">Aplicar filtros</button>
          <button className="button button-secondary" onClick={clearFilters} type="button">
            Limpiar
          </button>
        </div>
      </form>

      {error && <p className="audit-error" role="alert">{error}</p>}
      {loading && <p className="audit-loading" role="status">Cargando historial…</p>}
      {!loading && !error && events.length === 0 && (
        <div className="audit-empty">
          <h2>No hay acciones para mostrar</h2>
          <p>Prueba con otros filtros o consulta el historial completo.</p>
        </div>
      )}
      {!loading && !error && events.length > 0 && (
        <>
          <p className="audit-count" aria-live="polite">
            {total === 1 ? '1 acción registrada' : `${total} acciones registradas`}
          </p>
          <div className="audit-event-list">
            {events.map((event) => <AuditEventCard event={event} key={event.id} />)}
          </div>
          <nav className="audit-pagination" aria-label="Paginación del historial">
            <button
              className="button button-secondary"
              disabled={page <= 1}
              onClick={() => {
                setLoading(true)
                setError('')
                setPage((current) => Math.max(1, current - 1))
              }}
              type="button"
            >
              Anterior
            </button>
            <span>Página {page} de {pageCount}</span>
            <button
              className="button button-secondary"
              disabled={page >= pageCount}
              onClick={() => {
                setLoading(true)
                setError('')
                setPage((current) => Math.min(pageCount, current + 1))
              }}
              type="button"
            >
              Siguiente
            </button>
          </nav>
        </>
      )}
    </section>
  )
}
