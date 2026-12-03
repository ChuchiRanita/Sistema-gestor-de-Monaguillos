import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ApiError,
  createCelebration,
  createCelebrationAssignment,
  getCelebration,
  listCelebrationRoles,
  listCelebrationTypes,
  listCelebrations,
  listEligibleCelebrationMonaguillos,
  removeCelebrationAssignment,
  saveCelebrationRole,
  saveCelebrationType,
  setCelebrationStatus,
  updateCelebration,
  updateCelebrationRequirements,
} from '../../services/api'
import type {
  CelebrationCatalogItem,
  CelebrationDetail,
  CelebrationStatus,
  CelebrationSummary,
  SessionUser,
} from '../../services/api'
import './CelebrationsPage.css'

type CelebrationTab = 'schedule' | 'types' | 'roles'
type CelebrationScreen = { kind: 'list' } | { kind: 'create' } | { kind: 'detail'; id: string }

const PAGE_SIZE = 20
const statuses: Array<{ value: CelebrationStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'scheduled', label: 'Programada' },
  { value: 'completed', label: 'Completada' },
  { value: 'cancelled', label: 'Cancelada' },
]

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function dateValue(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(date)
}

function statusLabel(status: CelebrationStatus): string {
  return statuses.find((item) => item.value === status)?.label ?? status
}

export default function CelebrationsPage({
  user,
  csrfToken,
  onSessionExpired,
}: {
  user: SessionUser
  csrfToken: string
  onSessionExpired: () => void
}) {
  const [tab, setTab] = useState<CelebrationTab>('schedule')
  const [screen, setScreen] = useState<CelebrationScreen>({ kind: 'list' })
  const [types, setTypes] = useState<CelebrationCatalogItem[]>([])
  const [roles, setRoles] = useState<CelebrationCatalogItem[]>([])
  const [catalogRevision, setCatalogRevision] = useState(0)
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [celebrations, setCelebrations] = useState<CelebrationSummary[]>([])
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<CelebrationStatus | 'all'>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [total, setTotal] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [listRevision, setListRevision] = useState(0)
  const [detail, setDetail] = useState<CelebrationDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mutationError, setMutationError] = useState('')
  const [notice, setNotice] = useState('')
  const [createRequirements, setCreateRequirements] = useState<Record<string, string>>({})
  const [requirementDrafts, setRequirementDrafts] = useState<Record<string, string>>({})
  const [eligible, setEligible] = useState<Array<{ id: string; fullName: string }>>([])
  const [memberSearch, setMemberSearch] = useState('')
  const [selectedMember, setSelectedMember] = useState('')
  const [selectedSlot, setSelectedSlot] = useState('')

  const canCreate = user.permissions.includes('celebrations.create')
  const canUpdate = user.permissions.includes('celebrations.update')
  const canCancel = user.permissions.includes('celebrations.cancel')
  const canManageTypes = user.permissions.includes('celebrations.manage_types')
  const canManageRoles = user.permissions.includes('celebrations.manage_roles')
  const canManageAssignments = user.permissions.includes('celebrations.manage_assignments')
  const celebrationId = screen.kind === 'detail' ? screen.id : null

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      listCelebrationTypes(controller.signal),
      listCelebrationRoles(controller.signal),
    ])
      .then(([typeItems, roleItems]) => {
        setTypes(typeItems)
        setRoles(roleItems)
        setCatalogError('')
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && error.status === 401) onSessionExpired()
          else setCatalogError(messageOf(error))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCatalogLoading(false)
      })
    return () => controller.abort()
  }, [catalogRevision, onSessionExpired])

  useEffect(() => {
    if (screen.kind !== 'list' || tab !== 'schedule') return
    const controller = new AbortController()
    listCelebrations(
      { search, status: statusFilter, typeId: typeFilter, dateFrom, dateTo, page, perPage: PAGE_SIZE },
      controller.signal,
    )
      .then((response) => {
        setCelebrations(response.items)
        setTotal(response.pagination.total)
        setPageCount(response.pagination.pageCount)
        setListError('')
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && error.status === 401) onSessionExpired()
          else setListError(messageOf(error))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setListLoading(false)
      })
    return () => controller.abort()
  }, [
    screen.kind,
    tab,
    search,
    statusFilter,
    typeFilter,
    dateFrom,
    dateTo,
    page,
    listRevision,
    onSessionExpired,
  ])

  useEffect(() => {
    if (!celebrationId) return
    const controller = new AbortController()
    getCelebration(celebrationId, controller.signal)
      .then((value) => {
        setDetail(value)
        setRequirementDrafts(
          Object.fromEntries(
            value.requirements.map((requirement) => [requirement.roleId, String(requirement.requiredCount)]),
          ),
        )
        setDetailError('')
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && error.status === 401) onSessionExpired()
          else setDetailError(messageOf(error))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false)
      })
    return () => controller.abort()
  }, [celebrationId, listRevision, onSessionExpired])

  useEffect(() => {
    if (!celebrationId || !canManageAssignments || detail?.status !== 'scheduled') return
    const controller = new AbortController()
    listEligibleCelebrationMonaguillos(memberSearch, controller.signal)
      .then(setEligible)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && error.status === 401) onSessionExpired()
          else setMutationError(messageOf(error))
        }
      })
    return () => controller.abort()
  }, [celebrationId, canManageAssignments, detail?.status, memberSearch, onSessionExpired])

  const activeTypes = useMemo(() => types.filter((item) => item.isActive), [types])
  const activeRoles = useMemo(() => roles.filter((item) => item.isActive), [roles])
  const availableSlots = useMemo(() => {
    if (!detail) return []
    return detail.requirements.flatMap((requirement) =>
      requirement.positions.flatMap((position) => [
        ...(position.titular === null
          ? [{ value: `${requirement.roleId}|${position.positionNumber}|titular`, label: `${requirement.roleName} · Puesto ${position.positionNumber} · Titular` }]
          : []),
        ...(position.substitute === null
          ? [{ value: `${requirement.roleId}|${position.positionNumber}|suplente`, label: `${requirement.roleName} · Puesto ${position.positionNumber} · Suplente` }]
          : []),
      ]),
    )
  }, [detail])

  function refreshAll() {
    setCatalogLoading(true)
    setListLoading(true)
    setCatalogRevision((value) => value + 1)
    setListRevision((value) => value + 1)
  }

  function openList() {
    setScreen({ kind: 'list' })
    setDetail(null)
    setListLoading(true)
    setNotice('')
    setMutationError('')
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const requirements = Object.entries(createRequirements)
      .filter(([, count]) => count !== '')
      .map(([roleId, count]) => ({ roleId, requiredCount: Number(count) }))
    setBusy(true)
    setMutationError('')
    try {
      const id = await createCelebration(
        {
          celebrationTypeId: String(data.get('celebrationTypeId') ?? ''),
          title: String(data.get('title') ?? ''),
          eventDate: String(data.get('eventDate') ?? ''),
          startTime: String(data.get('startTime') ?? ''),
          endTime: String(data.get('endTime') ?? '') || null,
          notes: String(data.get('notes') ?? '') || null,
          requirements,
        },
        csrfToken,
      )
      setCreateRequirements({})
      setDetailLoading(true)
      setScreen({ kind: 'detail', id })
      setNotice('La celebración se programó correctamente.')
      setListRevision((value) => value + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired()
      else setMutationError(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setMutationError('')
    try {
      await updateCelebration(
        detail.id,
        {
          celebrationTypeId: String(data.get('celebrationTypeId') ?? ''),
          title: String(data.get('title') ?? ''),
          eventDate: String(data.get('eventDate') ?? ''),
          startTime: String(data.get('startTime') ?? ''),
          endTime: String(data.get('endTime') ?? '') || null,
          notes: String(data.get('notes') ?? '') || null,
        },
        csrfToken,
      )
      setNotice('Los datos de la celebración se actualizaron.')
      setDetailLoading(true)
      setListRevision((value) => value + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired()
      else setMutationError(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  async function submitRequirements(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail) return
    const requirements = Object.entries(requirementDrafts)
      .filter(([, count]) => count !== '')
      .map(([roleId, count]) => ({ roleId, requiredCount: Number(count) }))
    setBusy(true)
    setMutationError('')
    try {
      await updateCelebrationRequirements(detail.id, requirements, csrfToken)
      setNotice('Los puestos requeridos se actualizaron.')
      setDetailLoading(true)
      setListRevision((value) => value + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired()
      else setMutationError(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  async function changeStatus(status: CelebrationStatus) {
    if (!detail) return
    const confirmation =
      status === 'cancelled'
        ? '¿Cancelar esta celebración? Las asignaciones actuales se conservarán en el historial.'
        : status === 'completed'
          ? '¿Marcar esta celebración como completada? Ya no se podrán modificar sus asignaciones.'
          : '¿Volver a programar esta celebración?'
    if (!window.confirm(confirmation)) return
    setBusy(true)
    setMutationError('')
    try {
      await setCelebrationStatus(detail.id, status, csrfToken)
      setNotice(`Estado actualizado: ${statusLabel(status).toLowerCase()}.`)
      setDetailLoading(true)
      setListRevision((value) => value + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired()
      else setMutationError(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  async function submitAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail || !selectedSlot) return
    const [roleId, position, assignmentType] = selectedSlot.split('|')
    if (!roleId || !position || !assignmentType) return
    const data = new FormData(event.currentTarget)
    const assignment = {
      roleId,
      positionNumber: Number(position),
      assignmentType: assignmentType as 'titular' | 'suplente',
      monaguilloId: selectedMember,
      notes: String(data.get('assignmentNotes') ?? '') || null,
    }
    setBusy(true)
    setMutationError('')
    try {
      try {
        await createCelebrationAssignment(
          detail.id,
          { ...assignment, confirmConflict: false },
          csrfToken,
        )
      } catch (error) {
        if (
          !(error instanceof ApiError) ||
          error.status !== 409 ||
          !error.message.includes('Confirma la asignación adicional.')
        ) {
          throw error
        }
        const memberName = eligible.find((item) => item.id === selectedMember)?.fullName ?? 'Este monaguillo'
        if (!window.confirm(`${memberName} ya tiene otra función en esta celebración. ¿Confirmas asignarlo también a este puesto?`)) {
          return
        }
        await createCelebrationAssignment(
          detail.id,
          { ...assignment, confirmConflict: true },
          csrfToken,
        )
      }
      setSelectedMember('')
      setSelectedSlot('')
      setNotice('La asignación se guardó correctamente.')
      setDetailLoading(true)
      setListRevision((value) => value + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired()
      else setMutationError(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  async function removeAssignment(assignmentId: string) {
    if (!detail || !window.confirm('¿Retirar esta asignación? El registro se conservará para auditoría.')) {
      return
    }
    setBusy(true)
    setMutationError('')
    try {
      await removeCelebrationAssignment(detail.id, assignmentId, csrfToken)
      setNotice('La asignación se retiró; el puesto quedó disponible.')
      setDetailLoading(true)
      setListRevision((value) => value + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired()
      else setMutationError(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="celebrations-module" aria-labelledby="celebrations-page-title">
      <header className="celebrations-heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            COORDINACIÓN LITÚRGICA
          </p>
          <h1 id="celebrations-page-title">Celebraciones</h1>
          <p>Programa celebraciones y organiza puestos de servicio.</p>
        </div>
        {screen.kind === 'list' && tab === 'schedule' && canCreate && (
          <button className="button button-primary" onClick={() => setScreen({ kind: 'create' })} type="button">
            Nueva celebración
          </button>
        )}
      </header>

      <nav className="celebrations-tabs" aria-label="Secciones de celebraciones">
        {([
          ['schedule', 'Programación'],
          ['types', 'Tipos'],
          ['roles', 'Roles'],
        ] as const).map(([id, label]) => (
          <button
            aria-current={tab === id ? 'page' : undefined}
            className={tab === id ? 'is-selected' : ''}
            key={id}
            onClick={() => {
              openList()
              setTab(id)
            }}
            type="button"
          >
            {label}
          </button>
        ))}
      </nav>

      {catalogError && <p className="celebrations-error" role="alert">{catalogError}</p>}
      {notice && <p className="celebrations-notice" role="status">{notice}</p>}
      {mutationError && <p className="celebrations-error" role="alert">{mutationError}</p>}

      {tab === 'types' && (
        <CatalogPanel
          title="Tipos de celebración"
          description="Configura categorías sin limitar las celebraciones disponibles."
          items={types}
          canManage={canManageTypes}
          loading={catalogLoading}
          onSave={(id, data) => saveCelebrationType(id, data, csrfToken)}
          onSaved={() => {
            setNotice('El tipo de celebración se guardó.')
            refreshAll()
          }}
          onSessionExpired={onSessionExpired}
        />
      )}
      {tab === 'roles' && (
        <CatalogPanel
          title="Roles litúrgicos"
          description="Cada celebración define cuántas personas necesita por rol."
          items={roles}
          canManage={canManageRoles}
          loading={catalogLoading}
          onSave={(id, data) => saveCelebrationRole(id, data, csrfToken)}
          onSaved={() => {
            setNotice('El rol litúrgico se guardó.')
            refreshAll()
          }}
          onSessionExpired={onSessionExpired}
        />
      )}
      {tab === 'schedule' && screen.kind === 'list' && (
        <section className="celebrations-panel" aria-labelledby="celebrations-list-title">
          <div className="celebrations-panel-heading">
            <div>
              <p className="card-label">AGENDA E HISTORIAL</p>
              <h2 id="celebrations-list-title">Celebraciones programadas y anteriores</h2>
            </div>
          </div>
          <div className="celebrations-filters">
            <label className="field">
              <span>Buscar</span>
              <input onChange={(event) => { setListLoading(true); setSearch(event.target.value); setPage(1) }} value={search} />
            </label>
            <label className="field">
              <span>Tipo</span>
              <select onChange={(event) => { setListLoading(true); setTypeFilter(event.target.value); setPage(1) }} value={typeFilter}>
                <option value="">Todos los tipos</option>
                {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Estado</span>
              <select onChange={(event) => { setListLoading(true); setStatusFilter(event.target.value as CelebrationStatus | 'all'); setPage(1) }} value={statusFilter}>
                {statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Desde</span>
              <input onChange={(event) => { setListLoading(true); setDateFrom(event.target.value); setPage(1) }} type="date" value={dateFrom} />
            </label>
            <label className="field">
              <span>Hasta</span>
              <input onChange={(event) => { setListLoading(true); setDateTo(event.target.value); setPage(1) }} type="date" value={dateTo} />
            </label>
          </div>
          {listError && <p className="celebrations-error" role="alert">{listError}</p>}
          {listLoading ? (
            <p className="celebrations-empty" role="status">Cargando celebraciones…</p>
          ) : celebrations.length === 0 ? (
            <p className="celebrations-empty">No hay celebraciones para los filtros seleccionados.</p>
          ) : (
            <div className="celebration-list">
              {celebrations.map((item) => (
                <CelebrationCard
                  item={item}
                  key={item.id}
                  onOpen={() => {
                    setNotice('')
                    setMutationError('')
                    setDetailLoading(true)
                    setScreen({ kind: 'detail', id: item.id })
                  }}
                />
              ))}
            </div>
          )}
          <div className="celebrations-pagination">
            <span>{total} celebraciones · Página {page} de {pageCount}</span>
            <button className="button button-secondary" disabled={page <= 1} onClick={() => { setListLoading(true); setPage((value) => value - 1) }} type="button">Anterior</button>
            <button className="button button-secondary" disabled={page >= pageCount} onClick={() => { setListLoading(true); setPage((value) => value + 1) }} type="button">Siguiente</button>
          </div>
        </section>
      )}
      {tab === 'schedule' && screen.kind === 'create' && (
        <section className="celebrations-panel" aria-labelledby="celebration-create-title">
          <div className="celebrations-panel-heading">
            <div>
              <p className="card-label">NUEVO REGISTRO</p>
              <h2 id="celebration-create-title">Programar celebración</h2>
              <p>Se pueden programar varias celebraciones en una misma fecha.</p>
            </div>
            <button className="button button-secondary" onClick={openList} type="button">Volver a la agenda</button>
          </div>
          <form className="celebration-form" onSubmit={submitCreate}>
            <CelebrationFields types={activeTypes} defaultDate={dateValue()} />
            <section className="celebration-form-section">
              <h3>Puestos necesarios</h3>
              <p>Selecciona los roles que requiere esta celebración y la cantidad de personas por rol.</p>
              {activeRoles.length === 0 ? (
                <p className="celebrations-empty">Crea primero uno o más roles litúrgicos.</p>
              ) : (
                <div className="celebration-requirement-editor">
                  {activeRoles.map((role) => (
                    <label className="celebration-requirement-row" key={role.id}>
                      <span>
                        <strong>{role.name}</strong>
                        <small>{role.description || 'Sin descripción'}</small>
                      </span>
                      <span className="celebration-requirement-count">
                        <span>Personas</span>
                        <input
                          aria-label={`Cantidad requerida: ${role.name}`}
                          max={50}
                          min={1}
                          onChange={(event) =>
                            setCreateRequirements((previous) => ({
                              ...previous,
                              [role.id]: event.target.value,
                            }))
                          }
                          type="number"
                          value={createRequirements[role.id] ?? ''}
                        />
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </section>
            <div className="celebration-form-actions">
              <button className="button button-secondary" onClick={openList} type="button">Cancelar</button>
              <button className="button button-primary" disabled={busy || activeTypes.length === 0} type="submit">
                {busy ? 'Guardando…' : 'Programar celebración'}
              </button>
            </div>
          </form>
        </section>
      )}
      {tab === 'schedule' && screen.kind === 'detail' && (
        <section className="celebrations-panel" aria-labelledby="celebration-detail-title">
          <div className="celebrations-panel-heading">
            <div>
              <p className="card-label">DETALLE Y ASIGNACIONES</p>
              <h2 id="celebration-detail-title">{detail?.title ?? 'Celebración'}</h2>
            </div>
            <button className="button button-secondary" onClick={openList} type="button">Volver a la agenda</button>
          </div>
          {detailError && <p className="celebrations-error" role="alert">{detailError}</p>}
          {detailLoading || !detail ? (
            <p className="celebrations-empty" role="status">Cargando detalle…</p>
          ) : (
            <>
              <div className="celebration-detail-summary">
                <span>{detail.typeName}</span>
                <span>{formatDate(detail.eventDate)} · {detail.startTime}{detail.endTime ? `–${detail.endTime}` : ''}</span>
                <span className={`celebration-status is-${detail.status}`}>{statusLabel(detail.status)}</span>
                <span>{detail.assignedPositions}/{detail.requiredPositions} titulares · {detail.vacantPositions} vacantes</span>
              </div>
              {detail.notes && <p className="celebration-notes">{detail.notes}</p>}
              <div className="celebration-detail-actions">
                {detail.status === 'scheduled' && canUpdate && (
                  <button className="button button-secondary" disabled={busy} onClick={() => void changeStatus('completed')} type="button">Marcar completada</button>
                )}
                {detail.status === 'scheduled' && canCancel && (
                  <button className="button button-danger" disabled={busy} onClick={() => void changeStatus('cancelled')} type="button">Cancelar celebración</button>
                )}
                {detail.status !== 'scheduled' && canUpdate && (
                  <button className="button button-secondary" disabled={busy} onClick={() => void changeStatus('scheduled')} type="button">Reprogramar</button>
                )}
              </div>
              {detail.status === 'scheduled' && canUpdate && (
                <form className="celebration-edit-form" key={`${detail.id}-${detail.version}`} onSubmit={submitEdit}>
                  <h3>Datos de la celebración</h3>
                  <CelebrationFields types={types} detail={detail} />
                  <button className="button button-secondary" disabled={busy} type="submit">Guardar datos</button>
                </form>
              )}
              {detail.status === 'scheduled' && canUpdate && (
                <form className="celebration-edit-form" onSubmit={submitRequirements}>
                  <h3>Puestos requeridos</h3>
                  <p>Elimina la cantidad para retirar un rol; primero deben retirarse sus asignaciones.</p>
                  <div className="celebration-requirement-editor">
                    {detail.requirements.map((requirement) => (
                      <label className="celebration-requirement-row" key={requirement.roleId}>
                        <span>
                          <strong>{requirement.roleName}</strong>
                          <small>{requirement.assignedCount} titular(es) · {requirement.vacantCount} vacante(s)</small>
                        </span>
                        <span className="celebration-requirement-count">
                          <span>Personas</span>
                          <input
                            aria-label={`Cantidad requerida: ${requirement.roleName}`}
                            max={50}
                            min={1}
                            onChange={(event) => setRequirementDrafts((previous) => ({ ...previous, [requirement.roleId]: event.target.value }))}
                            type="number"
                            value={requirementDrafts[requirement.roleId] ?? ''}
                          />
                        </span>
                      </label>
                    ))}
                    {activeRoles.filter((role) => !detail.requirements.some((item) => item.roleId === role.id)).map((role) => (
                      <label className="celebration-requirement-row" key={role.id}>
                        <span><strong>{role.name}</strong><small>{role.description || 'Sin descripción'}</small></span>
                        <span className="celebration-requirement-count">
                          <span>Personas</span>
                          <input
                            aria-label={`Cantidad requerida: ${role.name}`}
                            max={50}
                            min={1}
                            onChange={(event) => setRequirementDrafts((previous) => ({ ...previous, [role.id]: event.target.value }))}
                            type="number"
                            value={requirementDrafts[role.id] ?? ''}
                          />
                        </span>
                      </label>
                    ))}
                  </div>
                  <button className="button button-secondary" disabled={busy} type="submit">Guardar puestos</button>
                </form>
              )}
              <section className="celebration-assignments" aria-labelledby="celebration-assignments-title">
                <div className="celebrations-panel-heading">
                  <div>
                    <p className="card-label">DISTRIBUCIÓN</p>
                    <h3 id="celebration-assignments-title">Puestos y participantes</h3>
                  </div>
                </div>
                {detail.requirements.length === 0 ? (
                  <p className="celebrations-empty">Aún no hay puestos definidos para esta celebración.</p>
                ) : (
                  <div className="celebration-role-list">
                    {detail.requirements.map((requirement) => (
                      <section className="celebration-role-card" key={requirement.id}>
                        <div className="celebration-role-heading">
                          <h4>{requirement.roleName}</h4>
                          <span>{requirement.assignedCount}/{requirement.requiredCount} titulares · {requirement.vacantCount} vacantes</span>
                        </div>
                        <div className="celebration-position-list">
                          {requirement.positions.map((position) => (
                            <article className="celebration-position-card" key={position.positionNumber}>
                              <h5>Puesto {position.positionNumber}</h5>
                              <AssignmentLine
                                label="Titular"
                                assignment={position.titular}
                                canManage={canManageAssignments && detail.status === 'scheduled'}
                                busy={busy}
                                onRemove={removeAssignment}
                              />
                              <AssignmentLine
                                label="Suplente"
                                assignment={position.substitute}
                                canManage={canManageAssignments && detail.status === 'scheduled'}
                                busy={busy}
                                onRemove={removeAssignment}
                              />
                            </article>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </section>
              {canManageAssignments && detail.status === 'scheduled' && availableSlots.length > 0 && (
                <form className="celebration-assignment-form" onSubmit={(event) => void submitAssignment(event)}>
                  <h3>Asignar monaguillo</h3>
                  <p>El mismo monaguillo puede desempeñar varios roles solo tras confirmar el aviso de conflicto.</p>
                  <div className="celebration-assignment-fields">
                    <label className="field">
                      <span>Puesto</span>
                      <select onChange={(event) => setSelectedSlot(event.target.value)} required value={selectedSlot}>
                        <option value="">Selecciona un puesto disponible</option>
                        {availableSlots.map((slot) => <option key={slot.value} value={slot.value}>{slot.label}</option>)}
                      </select>
                    </label>
                    <label className="field">
                      <span>Buscar monaguillo activo</span>
                      <input onChange={(event) => setMemberSearch(event.target.value)} value={memberSearch} />
                    </label>
                    <label className="field">
                      <span>Monaguillo</span>
                      <select onChange={(event) => setSelectedMember(event.target.value)} required value={selectedMember}>
                        <option value="">Selecciona una persona</option>
                        {eligible.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
                      </select>
                    </label>
                    <label className="field">
                      <span>Nota (opcional)</span>
                      <input maxLength={2000} name="assignmentNotes" />
                    </label>
                  </div>
                  <button className="button button-primary" disabled={busy || !selectedMember || !selectedSlot} type="submit">
                    {busy ? 'Guardando…' : 'Guardar asignación'}
                  </button>
                </form>
              )}
              <p className="celebration-audit-note">
                Creó {detail.createdByName ?? 'usuario no registrado'} · Actualizó {detail.updatedByName ?? 'sin cambios registrados'}
              </p>
            </>
          )}
        </section>
      )}
    </section>
  )
}

function CelebrationFields({
  types,
  detail,
  defaultDate,
}: {
  types: CelebrationCatalogItem[]
  detail?: CelebrationDetail
  defaultDate?: string
}) {
  return (
    <div className="celebration-form-grid">
      <label className="field">
        <span>Tipo de celebración *</span>
        <select defaultValue={detail?.celebrationTypeId ?? ''} name="celebrationTypeId" required>
          <option value="">Selecciona un tipo</option>
          {types.filter((type) => type.isActive || type.id === detail?.celebrationTypeId).map((type) => (
            <option key={type.id} value={type.id}>{type.name}{type.isActive ? '' : ' (inactivo)'}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Nombre o descripción *</span>
        <input defaultValue={detail?.title ?? ''} maxLength={200} name="title" required />
      </label>
      <label className="field">
        <span>Fecha *</span>
        <input defaultValue={detail?.eventDate ?? defaultDate} name="eventDate" required type="date" />
      </label>
      <label className="field">
        <span>Hora de inicio *</span>
        <input defaultValue={detail?.startTime ?? ''} name="startTime" required type="time" />
      </label>
      <label className="field">
        <span>Hora de finalización</span>
        <input defaultValue={detail?.endTime ?? ''} name="endTime" type="time" />
      </label>
      <label className="field celebration-notes-field">
        <span>Observaciones</span>
        <textarea defaultValue={detail?.notes ?? ''} maxLength={4000} name="notes" rows={3} />
      </label>
    </div>
  )
}

function CelebrationCard({
  item,
  onOpen,
}: {
  item: CelebrationSummary
  onOpen: () => void
}) {
  return (
    <article className="celebration-card">
      <div className="celebration-card-main">
        <div className="celebration-card-date">
          <strong>{formatDate(item.eventDate)}</strong>
          <span>{item.startTime}{item.endTime ? `–${item.endTime}` : ''}</span>
        </div>
        <div className="celebration-card-title">
          <span>{item.typeName}</span>
          <h3>{item.title}</h3>
        </div>
        <div className="celebration-card-summary">
          <span>{item.assignedPositions}/{item.requiredPositions} titulares</span>
          <span>{item.vacantPositions} vacantes</span>
        </div>
        <span className={`celebration-status is-${item.status}`}>{statusLabel(item.status)}</span>
        <button className="button button-secondary" onClick={onOpen} type="button">Abrir detalle</button>
      </div>
    </article>
  )
}

function AssignmentLine({
  label,
  assignment,
  canManage,
  busy,
  onRemove,
}: {
  label: string
  assignment: CelebrationDetail['requirements'][number]['positions'][number]['titular']
  canManage: boolean
  busy: boolean
  onRemove: (id: string) => Promise<void>
}) {
  return (
    <div className={`celebration-assignment-line ${assignment ? '' : 'is-empty'}`}>
      <span>{label}</span>
      {assignment ? (
        <>
          <strong>{assignment.monaguilloName}</strong>
          {canManage && (
            <button
              aria-label={`Retirar ${label.toLowerCase()}: ${assignment.monaguilloName}`}
              className="celebration-remove-assignment"
              disabled={busy}
              onClick={() => void onRemove(assignment.id)}
              type="button"
            >
              Retirar
            </button>
          )}
        </>
      ) : (
        <strong>{label === 'Titular' ? 'Vacante' : 'Sin suplente'}</strong>
      )}
    </div>
  )
}

function CatalogPanel({
  title,
  description,
  items,
  canManage,
  loading,
  onSave,
  onSaved,
  onSessionExpired,
}: {
  title: string
  description: string
  items: CelebrationCatalogItem[]
  canManage: boolean
  loading: boolean
  onSave: (
    id: string | null,
    data: { name: string; description: string | null; isActive?: boolean },
  ) => Promise<CelebrationCatalogItem>
  onSaved: () => void
  onSessionExpired: () => void
}) {
  const [selected, setSelected] = useState<CelebrationCatalogItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await onSave(selected?.id ?? null, {
        name: String(data.get('name') ?? ''),
        description: String(data.get('description') ?? '') || null,
        ...(selected ? { isActive: data.get('isActive') === 'on' } : {}),
      })
      setSelected(null)
      onSaved()
    } catch (saveError) {
      if (saveError instanceof ApiError && saveError.status === 401) onSessionExpired()
      else setError(messageOf(saveError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="celebrations-panel" aria-label={title}>
      <div className="celebrations-panel-heading">
        <div>
          <p className="card-label">CATÁLOGO CONFIGURABLE</p>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      {error && <p className="celebrations-error" role="alert">{error}</p>}
      <div className="celebration-catalog-layout">
        {canManage && (
          <form className="celebration-catalog-form" key={selected?.id ?? 'new'} onSubmit={submit}>
            <h3>{selected ? 'Editar elemento' : 'Nuevo elemento'}</h3>
            <label className="field">
              <span>Nombre *</span>
              <input defaultValue={selected?.name ?? ''} maxLength={160} name="name" required />
            </label>
            <label className="field">
              <span>Descripción</span>
              <textarea defaultValue={selected?.description ?? ''} maxLength={2000} name="description" rows={3} />
            </label>
            {selected && (
              <label className="celebration-catalog-active">
                <input defaultChecked={selected.isActive} name="isActive" type="checkbox" />
                <span>Activo</span>
              </label>
            )}
            <div className="celebration-form-actions">
              {selected && <button className="button button-secondary" onClick={() => setSelected(null)} type="button">Cancelar</button>}
              <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Guardando…' : selected ? 'Guardar cambios' : 'Crear'}</button>
            </div>
          </form>
        )}
        <div className="celebration-catalog-list">
          {loading ? (
            <p role="status">Cargando catálogo…</p>
          ) : items.length === 0 ? (
            <p className="celebrations-empty">Aún no hay elementos en este catálogo.</p>
          ) : (
            <ul>
              {items.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <span>{item.description || 'Sin descripción'}</span>
                  </div>
                  <span className={`celebration-status is-${item.isActive ? 'active' : 'inactive'}`}>
                    {item.isActive ? 'Activo' : 'Inactivo'}
                  </span>
                  {canManage && <button className="button button-secondary" onClick={() => setSelected(item)} type="button">Editar</button>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
