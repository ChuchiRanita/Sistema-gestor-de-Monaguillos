import { useEffect, useId, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ApiError,
  createMassSchedulePeriod,
  deleteMassSchedulePeriod,
  getCurrentMassSchedule,
  getMassSchedulePeriod,
  listActiveMassScheduleMembers,
  listMassSchedulePeriods,
  listMassScheduleServices,
  saveMassScheduleService,
  updateMassSchedulePeriod,
} from '../../services/api'
import type {
  CurrentMassSchedule,
  MassScheduleAssignment,
  MassScheduleDraftEntry,
  MassScheduleFilters,
  MassScheduleMember,
  MassSchedulePeriod,
  MassScheduleService,
} from '../../services/api'
import type { SessionUser } from '../../services/api'
import './MassSchedulesPage.css'

const WEEKDAYS = [
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
  { value: 7, label: 'Domingo' },
]

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function formatDate(value: string | null): string {
  if (!value) {
    return 'Sin fecha de término'
  }
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(date)
}

function periodStateLabel(state: MassSchedulePeriod['state']): string {
  if (state === 'current') {
    return 'Vigente'
  }
  if (state === 'upcoming') {
    return 'Programado'
  }
  return 'Anterior'
}

function scheduleRows(assignments: MassScheduleAssignment[]): Array<{
  key: string
  weekday: number | null
  time: string | null
  serviceName: string
  members: MassScheduleAssignment[]
}> {
  const groups = new Map<string, {
    key: string
    weekday: number | null
    time: string | null
    serviceName: string
    members: MassScheduleAssignment[]
  }>()
  for (const assignment of assignments) {
    const key = `${assignment.weekday ?? ''}|${assignment.serviceTime ?? ''}|${assignment.serviceId}`
    const group = groups.get(key) ?? {
      key,
      weekday: assignment.weekday,
      time: assignment.serviceTime,
      serviceName: assignment.serviceName,
      members: [],
    }
    group.members.push(assignment)
    groups.set(key, group)
  }
  return [...groups.values()].sort((left, right) =>
    (left.weekday ?? 0) - (right.weekday ?? 0)
    || (left.time ?? '').localeCompare(right.time ?? '')
    || left.serviceName.localeCompare(right.serviceName, 'es'),
  )
}

function hasCompleteSchedule(
  assignment: MassScheduleAssignment,
): assignment is MassScheduleAssignment & { weekday: number; serviceTime: string } {
  return assignment.weekday !== null && assignment.serviceTime !== null
}

export default function MassSchedulesPage({
  user,
  csrfToken,
  onSessionExpired,
}: {
  user: SessionUser
  csrfToken: string
  onSessionExpired: () => void
}) {
  const canManage = user.permissions.includes('mass_schedules.manage')
  const [services, setServices] = useState<MassScheduleService[]>([])
  const [periods, setPeriods] = useState<MassSchedulePeriod[]>([])
  const [members, setMembers] = useState<MassScheduleMember[]>([])
  const [current, setCurrent] = useState<CurrentMassSchedule | null>(null)
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [filters, setFilters] = useState<MassScheduleFilters>({
    weekday: null,
    serviceId: '',
    time: '',
    memberStatus: 'active',
    search: '',
  })

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      listMassScheduleServices(controller.signal),
      listMassSchedulePeriods(controller.signal),
      listActiveMassScheduleMembers(controller.signal),
    ])
      .then(([nextServices, nextPeriods, nextMembers]) => {
        setServices(nextServices)
        setPeriods(nextPeriods)
        setMembers(nextMembers)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && error.status === 401) {
            onSessionExpired()
          } else {
            setPageError(messageOf(error))
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [revision, onSessionExpired])

  useEffect(() => {
    const controller = new AbortController()
    getCurrentMassSchedule(filters, controller.signal)
      .then(setCurrent)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && error.status === 401) {
            onSessionExpired()
          } else {
            setPageError(messageOf(error))
          }
        }
      })
    return () => controller.abort()
  }, [filters, revision, onSessionExpired])

  const activeServices = useMemo(
    () => services.filter((service) => service.isActive),
    [services],
  )

  if (loading) {
    return <section className="mass-schedules-page" role="status">Cargando horarios de misa…</section>
  }

  return (
    <section className="mass-schedules-page" aria-labelledby="mass-schedules-title">
      <header className="mass-schedules-heading">
        <div>
          <p className="eyebrow">ORGANIZACIÓN HABITUAL</p>
          <h1 id="mass-schedules-title">Horarios de misa</h1>
          <p>Administra los periodos y la participación habitual de cada monaguillo.</p>
        </div>
      </header>
      {pageError && <p className="form-error" role="alert">{pageError}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}

      <section className="mass-schedule-card" aria-labelledby="current-schedule-title">
        <div className="mass-schedule-section-heading">
          <div>
            <p className="card-label">CONSULTA</p>
            <h2 id="current-schedule-title">Horario vigente</h2>
            {current?.period && (
              <p>
                Vigencia: {formatDate(current.period.validFrom)} – {formatDate(current.period.validTo)}
              </p>
            )}
          </div>
        </div>
        <div className="mass-schedule-filters">
          <label>
            Día
            <select
              value={filters.weekday ?? ''}
              onChange={(event) => setFilters({ ...filters, weekday: event.target.value ? Number(event.target.value) : null })}
            >
              <option value="">Todos</option>
              {WEEKDAYS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
            </select>
          </label>
          <label>
            Tipo de servicio
            <select
              value={filters.serviceId}
              onChange={(event) => setFilters({ ...filters, serviceId: event.target.value })}
            >
              <option value="">Todos</option>
              {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
            </select>
          </label>
          <label>
            Hora
            <input
              type="time"
              value={filters.time}
              onChange={(event) => setFilters({ ...filters, time: event.target.value })}
            />
          </label>
          <label>
            Estado del monaguillo
            <select
              value={filters.memberStatus}
              onChange={(event) => {
                const memberStatus = event.target.value
                if (memberStatus === 'all' || memberStatus === 'active' || memberStatus === 'inactive') {
                  setFilters({ ...filters, memberStatus })
                }
              }}
            >
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
              <option value="all">Todos</option>
            </select>
          </label>
          <label className="mass-schedule-search">
            Buscar monaguillo
            <input
              type="search"
              value={filters.search}
              onChange={(event) => setFilters({ ...filters, search: event.target.value })}
              placeholder="Nombre"
            />
          </label>
        </div>

        {!current?.period ? (
          <p className="mass-schedule-empty">
            No hay horarios vigentes para hoy. Si ya programaste uno futuro, puedes consultarlo en “Consultar otros periodos”.
          </p>
        ) : current.assignments.length === 0 ? (
          <p className="mass-schedule-empty">No hay horarios que coincidan con los filtros.</p>
        ) : (
          <div className="mass-schedule-table-wrap">
            <table className="mass-schedule-table">
              <thead>
                <tr><th>Día</th><th>Hora</th><th>Tipo de servicio</th><th>Monaguillos</th></tr>
              </thead>
              <tbody>
                {scheduleRows(current.assignments).map((row) => (
                  <tr key={row.key}>
                    <td data-label="Día">{row.weekday ? WEEKDAYS[row.weekday - 1]?.label : 'Sin día'}</td>
                    <td data-label="Hora">{row.time ?? 'Sin hora'}</td>
                    <td data-label="Tipo de servicio">{row.serviceName}</td>
                    <td data-label="Monaguillos">
                      {row.members.map((member) => (
                        <span className="mass-schedule-member-chip" key={member.id}>
                          {member.fullName}{!member.monaguilloIsActive ? ' (inactivo)' : ''}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {current && current.unassigned.length > 0 && (
          <details className="mass-schedule-unassigned">
            <summary>Sin horario registrado ({current.unassigned.length})</summary>
            <ul>{current.unassigned.map((member) => <li key={member.id}>{member.fullName}</li>)}</ul>
          </details>
        )}
      </section>

      <PeriodArchive
        periods={periods}
        services={services}
        members={members}
        canManage={canManage}
        csrfToken={csrfToken}
        onSessionExpired={onSessionExpired}
        onChanged={(message) => {
          setNotice(message)
          setPageError('')
          setRevision((value) => value + 1)
        }}
      />

      {canManage && (
        <>
          <PeriodEditor
            periods={periods}
            services={activeServices}
            members={members}
            csrfToken={csrfToken}
            onSessionExpired={onSessionExpired}
            onSaved={(saved) => {
              setNotice(`Se creó el periodo. Se conservaron ${saved.copiedCount} horarios y se registraron ${saved.changedMonaguillos} cambios de monaguillos.`)
              setPageError('')
              setRevision((value) => value + 1)
            }}
            onError={(error) => {
              if (error instanceof ApiError && error.status === 401) {
                onSessionExpired()
              } else {
                setPageError(messageOf(error))
              }
            }}
          />
          <ServiceCatalog
            services={services}
            csrfToken={csrfToken}
            onSaved={() => {
              setNotice('El tipo de servicio se guardó correctamente.')
              setPageError('')
              setRevision((value) => value + 1)
            }}
            onError={(error) => {
              if (error instanceof ApiError && error.status === 401) {
                onSessionExpired()
              } else {
                setPageError(messageOf(error))
              }
            }}
          />
        </>
      )}
      {!canManage && (
        <p className="mass-schedule-permission-note" role="note">
          Puedes consultar los horarios, pero no tienes autorización para administrar periodos ni tipos de servicio.
          Solicita al administrador que revise tus permisos.
        </p>
      )}
    </section>
  )
}

function PeriodArchive({
  periods,
  services,
  members,
  canManage,
  csrfToken,
  onSessionExpired,
  onChanged,
}: {
  periods: MassSchedulePeriod[]
  services: MassScheduleService[]
  members: MassScheduleMember[]
  canManage: boolean
  csrfToken: string
  onSessionExpired: () => void
  onChanged: (message: string) => void
}) {
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState<{ period: MassSchedulePeriod; assignments: MassScheduleAssignment[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!selectedId) {
      return
    }
    const controller = new AbortController()
    getMassSchedulePeriod(selectedId, controller.signal)
      .then(setDetail)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) {
            onSessionExpired()
          } else {
            setError(messageOf(loadError))
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [selectedId, onSessionExpired])

  const selectedPeriod = detail?.period.id === selectedId ? detail.period : null
  const selectedAssignments = detail?.period.id === selectedId ? detail.assignments : []
  const dependentPeriods = selectedPeriod
    ? periods.filter((period) => period.copyFromPeriodId === selectedPeriod.id)
    : []
  const deleteReason = selectedPeriod && selectedAssignments.length > 0
    ? `No se puede eliminar: conserva ${selectedAssignments.length} registros de horario en el historial. Para que deje de aplicar, usa “Editar periodo” y cambia la última fecha; el historial se conservará.`
    : dependentPeriods.length > 0
      ? 'No se puede eliminar: otro periodo usa este como referencia. Conserva ambos para mantener esa relación; puedes cambiar la última fecha desde “Editar periodo”.'
      : ''

  async function handleDelete() {
    if (!selectedPeriod) {
      return
    }
    setDeleting(true)
    setError('')
    try {
      await deleteMassSchedulePeriod(selectedPeriod.id, csrfToken)
      setSelectedId('')
      setDetail(null)
      setConfirmDelete(false)
      onChanged('El periodo se eliminó correctamente.')
    } catch (deleteError) {
      if (deleteError instanceof ApiError && deleteError.status === 401) {
        onSessionExpired()
      } else {
        setError(messageOf(deleteError))
      }
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="mass-schedule-card" aria-labelledby="mass-schedule-archive-title">
      <div className="mass-schedule-section-heading">
        <div>
          <p className="card-label">CONSULTA</p>
          <h2 id="mass-schedule-archive-title">Consultar otros periodos</h2>
          <p>Selecciona un periodo anterior, vigente o programado para ver sus horarios.</p>
        </div>
        <label>
          Periodo de horarios
          <select value={selectedId} onChange={(event) => {
            const nextId = event.target.value
            setSelectedId(nextId)
            setLoading(nextId !== '')
            setError('')
            setEditing(false)
            setConfirmDelete(false)
          }}>
            <option value="">Selecciona un periodo</option>
            {periods.map((period) => (
              <option key={period.id} value={period.id}>
                {formatDate(period.validFrom)} – {formatDate(period.validTo)}
                {' · '}{periodStateLabel(period.state)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {periods.length === 0 && (
        <p className="mass-schedule-empty">Todavía no hay periodos. Crea uno para empezar a registrar horarios.</p>
      )}
      {loading && <p role="status">Cargando periodo…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {selectedPeriod && !editing && (
        <>
          <div className="mass-schedule-period-summary">
            <strong>{periodStateLabel(selectedPeriod.state)}</strong>
            <span>
              Vigente desde {formatDate(selectedPeriod.validFrom)} hasta {formatDate(selectedPeriod.validTo)}.
            </span>
          </div>
          {selectedAssignments.length === 0 ? (
            <p className="mass-schedule-empty">Este periodo todavía no tiene horarios registrados.</p>
          ) : (
            <div className="mass-schedule-table-wrap">
              <table className="mass-schedule-table">
                <thead><tr><th>Monaguillo</th><th>Día</th><th>Hora</th><th>Tipo de servicio</th><th>Estado</th></tr></thead>
                <tbody>
                  {selectedAssignments.map((entry) => (
                    <tr key={entry.id}>
                      <td data-label="Monaguillo">{entry.fullName}</td>
                      <td data-label="Día">{entry.weekday ? WEEKDAYS[entry.weekday - 1]?.label : 'Sin día'}</td>
                      <td data-label="Hora">{entry.serviceTime ?? 'Sin hora'}</td>
                      <td data-label="Tipo de servicio">{entry.serviceName}</td>
                      <td data-label="Estado">{entry.status === 'active' ? 'Incluido en este periodo' : 'Retirado; se conserva en el historial'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {selectedAssignments.some((entry) => !entry.monaguilloIsActive) && (
            <p className="mass-schedule-help">
              Los horarios de monaguillos que ahora están inactivos se muestran solo como historial y no se pueden volver a programar aquí.
            </p>
          )}
          {canManage && (
            <div className="mass-schedule-period-actions">
              <button className="button button-secondary" onClick={() => setEditing(true)} type="button">
                Editar periodo
              </button>
              <button
                className="button button-danger"
                disabled={Boolean(deleteReason) || deleting}
                aria-describedby={deleteReason ? 'mass-schedule-delete-reason' : undefined}
                onClick={() => setConfirmDelete(true)}
                type="button"
              >
                Eliminar periodo
              </button>
              {deleteReason && <p id="mass-schedule-delete-reason" className="mass-schedule-help">{deleteReason}</p>}
            </div>
          )}
          {confirmDelete && (
            <div className="mass-schedule-delete-confirm" role="group" aria-labelledby="mass-schedule-delete-title">
              <strong id="mass-schedule-delete-title">¿Eliminar este periodo?</strong>
              <p>
                No tiene horarios asociados ni otros periodos dependen de él. Esta acción no se puede deshacer;
                el registro de auditoría se conservará.
              </p>
              {deleting && <p role="status">Eliminando el periodo…</p>}
              <div className="mass-schedule-actions">
                <button className="button button-secondary" disabled={deleting} onClick={() => setConfirmDelete(false)} type="button">No eliminar</button>
                <button className="button button-danger" disabled={deleting} onClick={() => void handleDelete()} type="button">
                  {deleting ? 'Eliminando…' : 'Sí, eliminar periodo'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {selectedPeriod && editing && (
        <PeriodEditForm
          period={selectedPeriod}
          assignments={selectedAssignments}
          services={services}
          members={members}
          csrfToken={csrfToken}
          onCancel={() => setEditing(false)}
          onSessionExpired={onSessionExpired}
          onSaved={(result) => {
            setDetail({ period: result.period, assignments: result.assignments })
            setEditing(false)
            setConfirmDelete(false)
            setError('')
            onChanged('Los cambios del periodo se guardaron correctamente.')
          }}
        />
      )}
    </section>
  )
}

function PeriodEditForm({
  period,
  assignments,
  services,
  members,
  csrfToken,
  onCancel,
  onSessionExpired,
  onSaved,
}: {
  period: MassSchedulePeriod
  assignments: MassScheduleAssignment[]
  services: MassScheduleService[]
  members: MassScheduleMember[]
  csrfToken: string
  onCancel: () => void
  onSessionExpired: () => void
  onSaved: (result: {
    period: MassSchedulePeriod
    assignments: MassScheduleAssignment[]
    changedMonaguillos: number
  }) => void
}) {
  const [validFrom, setValidFrom] = useState(period.validFrom)
  const [validTo, setValidTo] = useState(period.validTo ?? '')
  const [selectedMemberId, setSelectedMemberId] = useState('')
  const [changes, setChanges] = useState<Record<string, MassScheduleDraftEntry[]>>({})
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  function baselineSchedules(memberId: string): MassScheduleDraftEntry[] {
    return assignments
      .filter((entry) =>
        entry.monaguilloId === memberId
        && entry.status === 'active'
      )
      .filter(hasCompleteSchedule)
      .map((entry) => ({
        serviceId: entry.serviceId,
        weekday: entry.weekday,
        serviceTime: entry.serviceTime,
      }))
  }

  const selectedMember = members.find((member) => member.id === selectedMemberId)
  const selectedSchedules = selectedMemberId
    ? changes[selectedMemberId] ?? baselineSchedules(selectedMemberId)
    : []

  function updateSchedules(next: MassScheduleDraftEntry[]) {
    if (selectedMemberId) {
      setChanges({ ...changes, [selectedMemberId]: next })
    }
  }

  function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!validFrom) {
      setFormError('Indica desde qué día aplica este periodo.')
      return
    }
    if (validTo && validTo < validFrom) {
      setFormError('El último día no puede ser anterior al primer día.')
      return
    }
    if (validFrom === period.validFrom && (validTo || null) === period.validTo && Object.keys(changes).length === 0) {
      setFormError('No hay cambios que guardar.')
      return
    }
    for (const [memberId, schedules] of Object.entries(changes)) {
      if (!members.some((member) => member.id === memberId)) {
        setFormError('Ese monaguillo ya no está activo y no se puede modificar su horario.')
        return
      }
      if (schedules.some((schedule) =>
        !schedule.serviceId || !schedule.serviceTime || !/^\d{2}:\d{2}$/.test(schedule.serviceTime),
      )) {
        setFormError('Completa el tipo de servicio y la hora en cada horario.')
        return
      }
    }
    setReview(true)
  }

  async function handleSave() {
    setBusy(true)
    setFormError('')
    try {
      const result = await updateMassSchedulePeriod(period.id, {
        validFrom,
        validTo: validTo || null,
        changes: Object.entries(changes).map(([monaguilloId, schedules]) => ({
          monaguilloId,
          schedules,
        })),
      }, csrfToken)
      onSaved(result)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
      } else {
        setFormError(messageOf(error))
        setReview(false)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mass-schedule-period-edit">
      {review ? (
        <div className="mass-schedule-review">
          <h3>Revisa antes de guardar</h3>
          <p>
            El periodo aplicará desde {formatDate(validFrom)} hasta {formatDate(validTo || null)}.
            No se cambiarán las fechas ni horarios de otros periodos.
          </p>
          {Object.keys(changes).length === 0 ? (
            <p>Solo cambiarán las fechas de este periodo; sus horarios se conservarán.</p>
          ) : (
            <ul>
              {Object.entries(changes).map(([memberId, schedules]) => (
                <li key={memberId}>
                  <strong>{members.find((member) => member.id === memberId)?.fullName ?? 'Monaguillo'}</strong>
                  {schedules.length === 0 ? (
                    <span> Se quitarán sus horarios vigentes de este periodo, conservando el historial.</span>
                  ) : (
                    <ul>
                      {schedules.map((schedule, index) => (
                        <li key={`${memberId}-${index}`}>
                          {services.find((service) => service.id === schedule.serviceId)?.name ?? 'Tipo seleccionado'}
                          {' · '}{WEEKDAYS[schedule.weekday - 1]?.label ?? 'Día no válido'}
                          {' · '}{schedule.serviceTime}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {busy && <p role="status">Guardando los cambios del periodo…</p>}
          <div className="mass-schedule-actions">
            <button className="button button-secondary" disabled={busy} onClick={() => setReview(false)} type="button">Volver a editar</button>
            <button className="button button-primary" disabled={busy} onClick={() => void handleSave()} type="button">
              {busy ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      ) : (
        <form className="mass-schedule-period-form" onSubmit={handleReview}>
          <h3>Editar periodo de horarios</h3>
          <p className="mass-schedule-help">
            Puedes cambiar las fechas y actualizar los horarios de monaguillos activos. Los horarios que retires se conservarán en el historial.
          </p>
          <div className="mass-schedule-form-grid">
            <label>
              Primer día de vigencia
              <input type="date" required value={validFrom} onChange={(event) => setValidFrom(event.target.value)} />
              <span className="mass-schedule-field-help">Día en que comienza a aplicarse este horario.</span>
            </label>
            <label>
              Último día de vigencia (opcional)
              <input type="date" min={validFrom || undefined} value={validTo} onChange={(event) => setValidTo(event.target.value)} />
              <span className="mass-schedule-field-help">Déjalo vacío si no tiene fecha de término.</span>
            </label>
          </div>
          <div className="mass-schedule-member-editor">
            <label>
              Monaguillo a modificar
              <select value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)}>
                <option value="">Selecciona un monaguillo</option>
                {members.map((member) => <option key={member.id} value={member.id}>{member.fullName}</option>)}
              </select>
            </label>
            {selectedMember && (
              <>
                <p className="mass-schedule-help">
                  Si no modificas a un monaguillo, sus horarios se mantienen como están.
                </p>
                <ScheduleDraftEditor
                  schedules={selectedSchedules}
                  services={services}
                  onChange={updateSchedules}
                />
              </>
            )}
          </div>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {busy && <p role="status">Guardando los cambios del periodo…</p>}
          <div className="mass-schedule-actions">
            <button className="button button-secondary" disabled={busy} onClick={onCancel} type="button">Cancelar</button>
            <button className="button button-primary" disabled={busy} type="submit">Revisar cambios</button>
          </div>
        </form>
      )}
    </div>
  )
}

function ScheduleDraftEditor({
  schedules,
  services,
  onChange,
}: {
  schedules: MassScheduleDraftEntry[]
  services: MassScheduleService[]
  onChange: (schedules: MassScheduleDraftEntry[]) => void
}) {
  const noActiveServicesId = useId()
  const addableServices = services.filter((service) => service.isActive)
  const visibleServices = services.filter((service) =>
    service.isActive || schedules.some((schedule) => schedule.serviceId === service.id),
  )

  return (
    <>
      <div className="mass-schedule-draft-list">
        {schedules.map((schedule, index) => (
          <div className="mass-schedule-draft-row" key={`schedule-${index}`}>
            <label>
              Tipo de servicio
              <select
                value={schedule.serviceId}
                onChange={(event) => onChange(schedules.map((item, row) =>
                  row === index ? { ...item, serviceId: event.target.value } : item,
                ))}
                required
              >
                <option value="">Selecciona</option>
                {visibleServices.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}{service.isActive ? '' : ' (inactivo; ya estaba asignado)'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Día
              <select
                value={schedule.weekday}
                onChange={(event) => onChange(schedules.map((item, row) =>
                  row === index ? { ...item, weekday: Number(event.target.value) } : item,
                ))}
              >
                {WEEKDAYS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
              </select>
            </label>
            <label>
              Hora
              <input
                type="time"
                value={schedule.serviceTime}
                onChange={(event) => onChange(schedules.map((item, row) =>
                  row === index ? { ...item, serviceTime: event.target.value } : item,
                ))}
                required
              />
            </label>
            <button
              className="button button-secondary mass-schedule-remove"
              onClick={() => onChange(schedules.filter((_, row) => row !== index))}
              type="button"
            >
              Quitar
            </button>
          </div>
        ))}
      </div>
      <div className="mass-schedule-actions">
        <button
          className="button button-secondary"
          disabled={addableServices.length === 0}
          aria-describedby={addableServices.length === 0 ? noActiveServicesId : undefined}
          onClick={() => onChange([
            ...schedules,
            { serviceId: addableServices[0]?.id ?? '', weekday: 7, serviceTime: '' },
          ])}
          type="button"
        >
          Agregar horario
        </button>
        <button className="button button-secondary" onClick={() => onChange([])} type="button">
          Dejar sin horario
        </button>
      </div>
      {addableServices.length === 0 && (
        <p id={noActiveServicesId} className="mass-schedule-help" role="note">
          No puedes agregar horarios porque no hay tipos de servicio activos. Activa o crea uno en “Tipos de servicio litúrgico”.
        </p>
      )}
    </>
  )
}

function PeriodEditor({
  periods,
  services,
  members,
  csrfToken,
  onSessionExpired,
  onSaved,
  onError,
}: {
  periods: MassSchedulePeriod[]
  services: MassScheduleService[]
  members: MassScheduleMember[]
  csrfToken: string
  onSessionExpired: () => void
  onSaved: (result: { copiedCount: number; changedMonaguillos: number }) => void
  onError: (error: unknown) => void
}) {
  const [validFrom, setValidFrom] = useState('')
  const [validTo, setValidTo] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [selectedMemberId, setSelectedMemberId] = useState('')
  const [sourceData, setSourceData] = useState<{
    periodId: string
    assignments: MassScheduleAssignment[]
  } | null>(null)
  const [changes, setChanges] = useState<Record<string, MassScheduleDraftEntry[]>>({})
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!sourceId) {
      return
    }
    const controller = new AbortController()
    getMassSchedulePeriod(sourceId, controller.signal)
      .then((result) => setSourceData({ periodId: sourceId, assignments: result.assignments }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && error.status === 401) {
            onSessionExpired()
          } else {
            setFormError(messageOf(error))
          }
        }
      })
    return () => controller.abort()
  }, [sourceId, onSessionExpired])

  const sourceAssignments = sourceData?.periodId === sourceId
    ? sourceData.assignments
    : []
  const eligibleSources = periods.filter((period) => !validFrom || period.validFrom < validFrom)
  const baselineSchedules = (memberId: string): MassScheduleDraftEntry[] =>
    sourceAssignments
      .filter(hasCompleteSchedule)
      .filter((entry) => entry.monaguilloId === memberId)
      .map((entry) => ({
        serviceId: entry.serviceId,
        weekday: entry.weekday,
        serviceTime: entry.serviceTime,
      }))
  const selectedMember = members.find((member) => member.id === selectedMemberId)
  const selectedSchedules = selectedMemberId
    ? changes[selectedMemberId] ?? baselineSchedules(selectedMemberId)
    : []

  function updateSchedules(next: MassScheduleDraftEntry[]) {
    if (!selectedMemberId) {
      return
    }
    setChanges({ ...changes, [selectedMemberId]: next })
  }

  function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!validFrom) {
      setFormError('Indica la fecha de inicio del nuevo periodo.')
      return
    }
    if (validTo && validTo < validFrom) {
      setFormError('La fecha de término no puede ser anterior al inicio.')
      return
    }
    if (!sourceId && Object.keys(changes).length === 0) {
      setFormError('Selecciona un periodo para conservar horarios o agrega cambios para un monaguillo.')
      return
    }
    for (const [memberId, schedules] of Object.entries(changes)) {
      if (!members.some((member) => member.id === memberId)) {
        setFormError('Uno de los monaguillos seleccionados ya no está activo.')
        return
      }
      if (schedules.some((schedule) =>
        !schedule.serviceId || !schedule.serviceTime || !/^\d{2}:\d{2}$/.test(schedule.serviceTime),
      )) {
        setFormError('Completa el tipo de servicio y la hora en cada horario.')
        return
      }
    }
    setReview(true)
  }

  async function handleSave() {
    setBusy(true)
    setFormError('')
    try {
      const result = await createMassSchedulePeriod({
        validFrom,
        validTo: validTo || null,
        copyFromPeriodId: sourceId || null,
        changes: Object.entries(changes).map(([monaguilloId, schedules]) => ({
          monaguilloId,
          schedules,
        })),
      }, csrfToken)
      setReview(false)
      setValidFrom('')
      setValidTo('')
      setSourceId('')
      setSelectedMemberId('')
      setSourceData(null)
      setChanges({})
      onSaved(result)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
      } else {
        setFormError(messageOf(error))
        onError(error)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mass-schedule-card" aria-labelledby="mass-schedule-create-title">
      <div className="mass-schedule-section-heading">
        <div>
          <p className="card-label">ACTUALIZACIÓN</p>
          <h2 id="mass-schedule-create-title">Crear periodo de horarios</h2>
          <p>Define cuándo empieza a aplicar y qué horarios tendrá cada monaguillo.</p>
        </div>
      </div>
      {review ? (
        <div className="mass-schedule-review">
          <h3>Revisa los cambios antes de guardarlos</h3>
          <p>
            Nuevo periodo: del {formatDate(validFrom)} al {formatDate(validTo || null)}.
            {sourceId ? ' Los horarios que no modifiques se copiarán del periodo seleccionado.' : ' No se copiarán horarios anteriores.'}
          </p>
          {Object.keys(changes).length === 0 ? (
            <p>No hay cambios individuales; el nuevo periodo conservará los horarios del periodo seleccionado.</p>
          ) : (
            <ul>
              {Object.entries(changes).map(([memberId, schedules]) => {
                const member = members.find((item) => item.id === memberId)
                return (
                  <li key={memberId}>
                    <strong>{member?.fullName ?? 'Monaguillo'}</strong>
                    {schedules.length === 0 ? (
                      <span>Quedará sin horario en el nuevo periodo.</span>
                    ) : (
                      <ul>
                        {schedules.map((schedule, index) => (
                          <li key={`${memberId}-${index}`}>
                            {services.find((service) => service.id === schedule.serviceId)?.name ?? 'Tipo seleccionado'}
                            {' · '}{WEEKDAYS[schedule.weekday - 1]?.label ?? 'Día no válido'}
                            {' · '}{schedule.serviceTime}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {busy && <p role="status">Guardando los cambios del periodo…</p>}
          <div className="mass-schedule-actions">
            <button className="button button-secondary" disabled={busy} onClick={() => setReview(false)} type="button">Volver a editar</button>
            <button className="button button-primary" disabled={busy} onClick={handleSave} type="button">
              {busy ? 'Guardando…' : 'Confirmar periodo'}
            </button>
          </div>
        </div>
      ) : (
        <form className="mass-schedule-period-form" onSubmit={handleReview}>
          <div className="mass-schedule-form-grid">
            <label>
              Primer día de vigencia
              <input type="date" required value={validFrom} onChange={(event) => setValidFrom(event.target.value)} />
              <span className="mass-schedule-field-help">Día en que comienza a aplicarse este horario.</span>
            </label>
            <label>
              Último día de vigencia (opcional)
              <input type="date" min={validFrom || undefined} value={validTo} onChange={(event) => setValidTo(event.target.value)} />
              <span className="mass-schedule-field-help">Déjalo vacío si no tiene fecha de término.</span>
            </label>
            <label className="mass-schedule-source">
              Tomar como punto de partida
              <select value={sourceId} onChange={(event) => { setSourceId(event.target.value); setChanges({}); setFormError('') }}>
                <option value="">Empezar sin copiar</option>
                {eligibleSources.map((period) => (
                  <option key={period.id} value={period.id}>
                    {formatDate(period.validFrom)} – {formatDate(period.validTo)} · {periodStateLabel(period.state)}
                  </option>
                ))}
              </select>
              <span className="mass-schedule-field-help">Si copias un periodo, solo tendrás que volver a capturar los cambios.</span>
            </label>
          </div>
          <div className="mass-schedule-member-editor">
            <label>
              Monaguillo a modificar
              <select value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)}>
                <option value="">Selecciona un monaguillo</option>
                {members.map((member) => <option key={member.id} value={member.id}>{member.fullName}</option>)}
              </select>
            </label>
            {selectedMember && (
              <>
                <p className="mass-schedule-help">
                  {sourceId
                    ? 'Al cambiar a este monaguillo, reemplazarás sus horarios copiados; si no cambió, no lo incluyas.'
                    : 'Agrega los horarios habituales de este monaguillo.'}
                </p>
                <ScheduleDraftEditor
                  schedules={selectedSchedules}
                  services={services}
                  onChange={updateSchedules}
                />
              </>
            )}
          </div>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {busy && <p role="status">Guardando el periodo…</p>}
          <div className="mass-schedule-actions">
            <button className="button button-primary" type="submit">Revisar cambios</button>
          </div>
        </form>
      )}
    </section>
  )
}

function ServiceCatalog({
  services,
  csrfToken,
  onSaved,
  onError,
}: {
  services: MassScheduleService[]
  csrfToken: string
  onSaved: () => void
  onError: (error: unknown) => void
}) {
  const [editing, setEditing] = useState<MassScheduleService | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function startEdit(service?: MassScheduleService) {
    setEditing(service ?? null)
    setFormOpen(true)
    setName(service?.name ?? '')
    setDescription(service?.description ?? '')
    setIsActive(service?.isActive ?? true)
    setError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await saveMassScheduleService({
        ...(editing ? { id: editing.id, isActive } : {}),
        name,
        description: description.trim() || null,
      }, csrfToken)
      setFormOpen(false)
      setEditing(null)
      setName('')
      setDescription('')
      onSaved()
    } catch (saveError) {
      setError(messageOf(saveError))
      onError(saveError)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mass-schedule-card" aria-labelledby="mass-service-catalog-title">
      <div className="mass-schedule-section-heading">
        <div><p className="card-label">CATÁLOGO CONFIGURABLE</p><h2 id="mass-service-catalog-title">Tipos de servicio litúrgico</h2></div>
        {!formOpen && <button className="button button-secondary" onClick={() => startEdit()} type="button">Agregar tipo</button>}
      </div>
      {formOpen ? (
        <form className="mass-service-form" onSubmit={save}>
          <p>Este tipo se puede usar en los horarios habituales de misa. Cambiarlo no modifica celebraciones.</p>
          <label>Nombre<input required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Descripción (opcional)<textarea maxLength={2000} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          {editing && (
            <label className="mass-service-active">
              <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
              Activo
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          {busy && <p role="status">Guardando el tipo de servicio…</p>}
          <div className="mass-schedule-actions">
            <button className="button button-secondary" disabled={busy} onClick={() => setFormOpen(false)} type="button">Cancelar</button>
            <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Guardando…' : 'Guardar tipo'}</button>
          </div>
        </form>
      ) : null}
      {services.length === 0 ? (
        <p className="mass-schedule-empty">No hay tipos de servicio registrados.</p>
      ) : (
        <ul className="mass-service-list">
          {services.map((service) => (
            <li key={service.id}>
              <div>
                <strong>{service.name}</strong>
                <span>{service.description || 'Sin descripción'} · {service.isActive ? 'Activo' : 'Inactivo'}</span>
              </div>
              <button className="text-link" onClick={() => startEdit(service)} type="button">Editar</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
