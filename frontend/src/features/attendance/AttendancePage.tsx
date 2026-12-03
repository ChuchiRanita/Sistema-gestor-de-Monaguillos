import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  addAttendanceParticipant,
  ApiError,
  createAttendanceSession,
  createAttendanceType,
  getAttendanceSession,
  getAttendanceStatistics,
  listAttendanceSessions,
  listAttendanceTypes,
  listEligibleAttendanceParticipants,
  saveAttendanceRecords,
  setAttendanceSessionStatus,
  updateAttendanceSession,
} from '../../services/api'
import type {
  AttendanceMarkStatus,
  AttendanceParticipant,
  AttendanceRecordStatus,
  AttendanceSession,
  AttendanceSessionStatus,
  AttendanceSessionDetail as SessionDetail,
  AttendanceSessionType,
  AttendanceStatistics,
  SessionUser,
} from '../../services/api'
import './AttendancePage.css'

const PAGE_SIZE = 25
const statuses: Array<{ value: AttendanceMarkStatus; label: string }> = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'present', label: 'Presente' },
  { value: 'absent', label: 'Ausente' },
  { value: 'justified', label: 'Justificado' },
]

type Screen =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'detail'; id: string }
  | { kind: 'edit'; id: string }

interface SessionDraft {
  sessionTypeId: string
  sessionDate: string
  startTime: string | null
  title: string
  notes: string | null
}

interface ParticipantDraft {
  status: AttendanceRecordStatus
  observation: string | null
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function localDateValue(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDate(value: string | null): string {
  if (!value) {
    return 'Sin fecha'
  }
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)

  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(date)
}

function formatTimestamp(value: string | null): string {
  if (!value) {
    return 'Sin registro'
  }
  const date = new Date(`${value.replace(' ', 'T')}Z`)

  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
}

function statusLabel(status: AttendanceRecordStatus): string {
  if (status === 'unclassified') {
    return 'Sin clasificar'
  }

  return statuses.find((item) => item.value === status)?.label ?? 'Pendiente'
}

function sessionActivity(session: AttendanceSession): string {
  return session.title || session.typeName
}

export default function AttendancePage({
  user,
  csrfToken,
  onSessionExpired,
}: {
  user: SessionUser
  csrfToken: string
  onSessionExpired: () => void
}) {
  const [screen, setScreen] = useState<Screen>({ kind: 'list' })
  const [types, setTypes] = useState<AttendanceSessionType[]>([])
  const [typesLoading, setTypesLoading] = useState(true)
  const [typesError, setTypesError] = useState('')
  const [typesRevision, setTypesRevision] = useState(0)
  const [sessions, setSessions] = useState<AttendanceSession[]>([])
  const [statistics, setStatistics] = useState<AttendanceStatistics | null>(null)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'closed'>('all')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [total, setTotal] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [revision, setRevision] = useState(0)
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [eligible, setEligible] = useState<Array<{ id: string; fullName: string }>>([])
  const [participantDrafts, setParticipantDrafts] = useState<
    Record<string, ParticipantDraft>
  >({})
  const [selectedParticipant, setSelectedParticipant] = useState('')
  const [busy, setBusy] = useState(false)
  const [mutationError, setMutationError] = useState('')
  const [notice, setNotice] = useState('')

  const canCreate = user.permissions.includes('attendance.create')
  const canUpdate = user.permissions.includes('attendance.update')
  const canManageStatus = user.permissions.includes('attendance.manage_status')
  const canClose = user.permissions.includes('attendance.close')
  const canReadObservations = user.permissions.includes(
    'attendance.read_observations',
  )
  const canReadPhotos = user.permissions.includes('monaguillos.read_photo')

  useEffect(() => {
    const controller = new AbortController()
    listAttendanceTypes(controller.signal)
      .then(setTypes)
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
          return
        }
        setTypesError(messageOf(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setTypesLoading(false)
        }
      })

    return () => controller.abort()
  }, [onSessionExpired, typesRevision])

  useEffect(() => {
    if (screen.kind !== 'list') {
      return
    }

    const controller = new AbortController()
    Promise.all([
      listAttendanceSessions(
        {
          search,
          status: statusFilter,
          dateFrom,
          dateTo,
          typeId: typeFilter,
          page,
          perPage: PAGE_SIZE,
        },
        controller.signal,
      ),
      getAttendanceStatistics(dateFrom, dateTo, controller.signal),
    ])
      .then(([result, summary]) => {
        setSessions(result.items)
        setPageCount(result.pagination.pageCount)
        setTotal(result.pagination.total)
        setStatistics(summary)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
          return
        }
        setListError(messageOf(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setListLoading(false)
        }
      })

    return () => controller.abort()
  }, [
    screen.kind,
    search,
    statusFilter,
    dateFrom,
    dateTo,
    typeFilter,
    page,
    revision,
    onSessionExpired,
  ])

  const selectedSessionId =
    screen.kind === 'detail' || screen.kind === 'edit' ? screen.id : null

  useEffect(() => {
    if (!selectedSessionId) {
      return
    }

    const controller = new AbortController()
    Promise.all([
      getAttendanceSession(selectedSessionId, controller.signal),
      listEligibleAttendanceParticipants(selectedSessionId, controller.signal),
    ])
      .then(([result, available]) => {
        setDetail(result)
        setParticipantDrafts(
          Object.fromEntries(
            result.participants.map((participant) => [
              participant.id,
              {
                status: participant.status,
                observation: participant.observation ?? null,
              },
            ]),
          ),
        )
        setEligible(available)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
          return
        }
        setDetailError(messageOf(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailLoading(false)
        }
      })

    return () => controller.abort()
  }, [selectedSessionId, revision, onSessionExpired])

  const dirtyRecords = useMemo(() => {
    if (!detail) {
      return []
    }

    return detail.participants.flatMap((participant) => {
      const draft = participantDrafts[participant.id]
      if (!draft) {
        return []
      }
      const observation = participant.observation ?? null
      if (
        draft.status === participant.status &&
        (!canReadObservations || draft.observation === observation)
      ) {
        return []
      }
      if (draft.status === 'unclassified') {
        return []
      }

      return [
        {
          monaguilloId: participant.monaguilloId,
          status: draft.status,
          ...(canReadObservations ? { observation: draft.observation } : {}),
        },
      ]
    })
  }, [detail, participantDrafts, canReadObservations])

  async function handleCreateType(name: string): Promise<AttendanceSessionType> {
    const created = await createAttendanceType(name, csrfToken)
    setTypes((current) =>
      [...current, created].sort((first, second) =>
        first.name.localeCompare(second.name, 'es'),
      ),
    )
    setTypesError('')
    return created
  }

  async function handleSaveSession(draft: SessionDraft) {
    setBusy(true)
    setMutationError('')
    setNotice('')

    try {
      if (screen.kind === 'create') {
        const id = await createAttendanceSession(draft, csrfToken)
        setDetail(null)
        setDetailLoading(true)
        setScreen({ kind: 'detail', id })
        setRevision((value) => value + 1)
      } else if (screen.kind === 'edit') {
        await updateAttendanceSession(screen.id, draft, csrfToken)
        setScreen({ kind: 'detail', id: screen.id })
        setRevision((value) => value + 1)
        setNotice('La información de la sesión se guardó.')
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
      } else {
        setMutationError(messageOf(error))
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveRecords() {
    if (!detail || dirtyRecords.length === 0) {
      return
    }

    setBusy(true)
    setMutationError('')
    setNotice('')

    try {
      await saveAttendanceRecords(detail.session.id, dirtyRecords, csrfToken)
      setNotice('Los registros de asistencia se guardaron.')
      setRevision((value) => value + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
      } else {
        setMutationError(messageOf(error))
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleSessionStatus() {
    if (!detail) {
      return
    }
    const nextStatus = detail.session.status === 'open' ? 'closed' : 'open'
    const action = nextStatus === 'closed' ? 'cerrar' : 'reabrir'
    if (!window.confirm(`¿Confirmas que deseas ${action} esta sesión?`)) {
      return
    }

    setBusy(true)
    setMutationError('')
    setNotice('')
    try {
      await setAttendanceSessionStatus(detail.session.id, nextStatus, csrfToken)
      setRevision((value) => value + 1)
      setNotice(nextStatus === 'closed' ? 'La sesión quedó cerrada.' : 'La sesión fue reabierta.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
      } else {
        setMutationError(messageOf(error))
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleAddParticipant() {
    if (!detail || selectedParticipant === '') {
      return
    }
    setBusy(true)
    setMutationError('')
    setNotice('')
    try {
      await addAttendanceParticipant(
        detail.session.id,
        selectedParticipant,
        csrfToken,
      )
      setSelectedParticipant('')
      setRevision((value) => value + 1)
      setNotice('El monaguillo se agregó a la sesión como pendiente.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
      } else {
        setMutationError(messageOf(error))
      }
    } finally {
      setBusy(false)
    }
  }

  function showList() {
    setScreen({ kind: 'list' })
    setListLoading(true)
    setListError('')
    setDetail(null)
    setDetailError('')
    setMutationError('')
    setNotice('')
    setRevision((value) => value + 1)
  }

  return (
    <section className="attendance-module">
      {notice && <p className="attendance-notice" role="status">{notice}</p>}
      {mutationError && <p className="attendance-error" role="alert">{mutationError}</p>}

      {screen.kind === 'list' && (
        <>
          <AttendanceStatistics
            dateFrom={dateFrom}
            dateTo={dateTo}
            loading={listLoading}
            statistics={statistics}
            onDateFrom={(value) => {
              setListLoading(true)
              setListError('')
              setDateFrom(value)
              setPage(1)
            }}
            onDateTo={(value) => {
              setListLoading(true)
              setListError('')
              setDateTo(value)
              setPage(1)
            }}
          />
          <AttendanceList
            sessions={sessions}
            types={types}
            typesLoading={typesLoading}
            search={search}
            typeFilter={typeFilter}
            statusFilter={statusFilter}
            dateFrom={dateFrom}
            dateTo={dateTo}
            loading={listLoading}
            error={listError || typesError}
            page={page}
            pageCount={pageCount}
            total={total}
            canCreate={canCreate}
            onSearch={(value) => {
              setListLoading(true)
              setListError('')
              setSearch(value)
              setPage(1)
            }}
            onTypeFilter={(value) => {
              setListLoading(true)
              setListError('')
              setTypeFilter(value)
              setPage(1)
            }}
            onStatusFilter={(value) => {
              setListLoading(true)
              setListError('')
              setStatusFilter(value)
              setPage(1)
            }}
            onDateFrom={(value) => {
              setListLoading(true)
              setListError('')
              setDateFrom(value)
              setPage(1)
            }}
            onDateTo={(value) => {
              setListLoading(true)
              setListError('')
              setDateTo(value)
              setPage(1)
            }}
            onPage={setPage}
            onCreate={() => {
              setMutationError('')
              setScreen({ kind: 'create' })
            }}
            onOpen={(id) => {
              setDetail(null)
              setDetailLoading(true)
              setDetailError('')
              setMutationError('')
              setNotice('')
              setScreen({ kind: 'detail', id })
            }}
            onRetry={() => {
              setListLoading(true)
              setListError('')
              setRevision((value) => value + 1)
              if (typesError) {
                setTypesLoading(true)
                setTypesError('')
                setTypesRevision((value) => value + 1)
              }
            }}
          />
        </>
      )}

      {(screen.kind === 'create' || screen.kind === 'edit') && (
        <AttendanceSessionForm
          mode={screen.kind}
          initial={screen.kind === 'edit' ? detail?.session : undefined}
          types={types}
          canCreateType={canCreate}
          busy={busy || (screen.kind === 'edit' && detailLoading)}
          error={mutationError}
          onCreateType={handleCreateType}
          onSave={handleSaveSession}
          onCancel={screen.kind === 'edit' && detail
            ? () => setScreen({ kind: 'detail', id: detail.session.id })
            : showList}
          onSessionExpired={onSessionExpired}
        />
      )}

      {(screen.kind === 'detail' || (screen.kind === 'edit' && !detail)) &&
        detailLoading && <p className="attendance-loading" role="status">Cargando sesión…</p>}
      {screen.kind === 'detail' && !detailLoading && detailError && (
        <section className="attendance-empty">
          <h1>No se pudo abrir la sesión</h1>
          <p role="alert">{detailError}</p>
          <button className="button button-secondary" onClick={showList} type="button">
            Volver a sesiones
          </button>
        </section>
      )}
      {screen.kind === 'detail' && !detailLoading && detail && (
        <AttendanceSessionDetail
          detail={detail}
          drafts={participantDrafts}
          eligible={eligible}
          selectedParticipant={selectedParticipant}
          canUpdate={canUpdate}
          canManageStatus={canManageStatus}
          canClose={canClose}
          canReadObservations={canReadObservations}
          canReadPhotos={canReadPhotos}
          busy={busy}
          dirtyCount={dirtyRecords.length}
          onBack={showList}
          onEdit={() => {
            setMutationError('')
            setScreen({ kind: 'edit', id: detail.session.id })
          }}
          onStatusChange={handleSessionStatus}
          onParticipantChange={setSelectedParticipant}
          onAddParticipant={handleAddParticipant}
          onDraftChange={(recordId, changes) => {
            setParticipantDrafts((current) => ({
              ...current,
              [recordId]: { ...current[recordId], ...changes },
            }))
          }}
          onSaveRecords={handleSaveRecords}
        />
      )}
    </section>
  )
}

function AttendanceStatistics({
  dateFrom,
  dateTo,
  loading,
  statistics,
  onDateFrom,
  onDateTo,
}: {
  dateFrom: string
  dateTo: string
  loading: boolean
  statistics: AttendanceStatistics | null
  onDateFrom: (value: string) => void
  onDateTo: (value: string) => void
}) {
  return (
    <section className="attendance-statistics" aria-labelledby="attendance-stats-title">
      <div className="attendance-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />CONTROL DE ASISTENCIAS</p>
          <h1 id="attendance-stats-title">Asistencias</h1>
          <p>Sesiones, registros e historial de asistencia.</p>
        </div>
        <div className="attendance-period">
          <label className="field">
            <span>Desde</span>
            <input type="date" value={dateFrom} onChange={(event) => onDateFrom(event.target.value)} />
          </label>
          <label className="field">
            <span>Hasta</span>
            <input type="date" value={dateTo} onChange={(event) => onDateTo(event.target.value)} />
          </label>
        </div>
      </div>
      <div className="attendance-stat-grid" aria-live="polite">
        <StatCard label="Sesiones" value={loading ? '…' : String(statistics?.totalSessions ?? 0)} />
        <StatCard label="Presentes" value={loading ? '…' : String(statistics?.present ?? 0)} />
        <StatCard label="Ausentes" value={loading ? '…' : String(statistics?.absent ?? 0)} />
        <StatCard label="Justificados" value={loading ? '…' : String(statistics?.justified ?? 0)} />
        <StatCard label="Pendientes" value={loading ? '…' : String(statistics?.pending ?? 0)} />
        <StatCard
          label="Asistencia"
          value={loading
            ? '…'
            : statistics?.percentage === null || statistics?.percentage === undefined
              ? '—'
              : `${statistics.percentage}%`}
          detail={statistics?.hasAttendanceData
            ? 'Pendientes excluidos del cálculo'
            : 'Aún no hay marcas finales para calcular el porcentaje.'}
        />
      </div>
      {statistics && statistics.unclassified > 0 && (
        <p className="attendance-unclassified">
          {statistics.unclassified} registro(s) sin clasificar se excluyen de los conteos.
        </p>
      )}
    </section>
  )
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail?: string
}) {
  return (
    <article className="attendance-stat-card">
      <p>{label}</p>
      <strong>{value}</strong>
      {detail && <span>{detail}</span>}
    </article>
  )
}

function AttendanceList({
  sessions,
  types,
  typesLoading,
  search,
  typeFilter,
  statusFilter,
  dateFrom,
  dateTo,
  loading,
  error,
  page,
  pageCount,
  total,
  canCreate,
  onSearch,
  onTypeFilter,
  onStatusFilter,
  onDateFrom,
  onDateTo,
  onPage,
  onCreate,
  onOpen,
  onRetry,
}: {
  sessions: AttendanceSession[]
  types: AttendanceSessionType[]
  typesLoading: boolean
  search: string
  typeFilter: string
  statusFilter: 'all' | AttendanceSessionStatus
  dateFrom: string
  dateTo: string
  loading: boolean
  error: string
  page: number
  pageCount: number
  total: number
  canCreate: boolean
  onSearch: (value: string) => void
  onTypeFilter: (value: string) => void
  onStatusFilter: (value: 'all' | AttendanceSessionStatus) => void
  onDateFrom: (value: string) => void
  onDateTo: (value: string) => void
  onPage: (value: number) => void
  onCreate: () => void
  onOpen: (id: string) => void
  onRetry: () => void
}) {
  return (
    <>
      <header className="attendance-list-heading">
        <div>
          <h2>Sesiones</h2>
          <p>Las sesiones del mismo día se conservan como actividades independientes.</p>
        </div>
        {canCreate && (
          <button className="button button-primary" onClick={onCreate} type="button">
            Crear sesión
          </button>
        )}
      </header>
      <div className="attendance-filters">
        <label className="field attendance-search">
          <span>Buscar actividad</span>
          <input
            type="search"
            maxLength={100}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Nombre o descripción"
          />
        </label>
        <label className="field">
          <span>Tipo</span>
          <select
            value={typeFilter}
            onChange={(event) => onTypeFilter(event.target.value)}
            disabled={typesLoading}
          >
            <option value="">Todos los tipos</option>
            {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Estado</span>
          <select
            value={statusFilter}
            onChange={(event) => {
              const next = event.target.value
              if (next === 'all' || next === 'open' || next === 'closed') {
                onStatusFilter(next)
              }
            }}
          >
            <option value="all">Abiertas y cerradas</option>
            <option value="open">Abiertas</option>
            <option value="closed">Cerradas</option>
          </select>
        </label>
        <label className="field">
          <span>Desde</span>
          <input type="date" value={dateFrom} onChange={(event) => onDateFrom(event.target.value)} />
        </label>
        <label className="field">
          <span>Hasta</span>
          <input type="date" value={dateTo} onChange={(event) => onDateTo(event.target.value)} />
        </label>
        <p className="attendance-count">{total} sesiones</p>
      </div>

      {error && (
        <div className="attendance-inline-error">
          <p role="alert">{error}</p>
          <button className="button button-secondary" onClick={onRetry} type="button">Reintentar</button>
        </div>
      )}
      {loading && <p className="attendance-loading" role="status">Cargando sesiones…</p>}
      {!loading && !error && sessions.length === 0 && (
        <div className="attendance-empty">
          <h3>No hay sesiones para mostrar</h3>
          <p>Cuando registres una actividad, aparecerá aquí. Las asistencias pendientes no se convierten en ausencias.</p>
          {canCreate && <button className="button button-primary" onClick={onCreate} type="button">Crear sesión</button>}
        </div>
      )}
      {!loading && sessions.length > 0 && (
        <div className="attendance-session-list">
          {sessions.map((session) => (
            <article className="attendance-session-card" key={session.id}>
              <div className="attendance-session-main">
                <div className="attendance-session-date">
                  <strong>{formatDate(session.sessionDate)}</strong>
                  {session.startTime && <span>{session.startTime.slice(0, 5)}</span>}
                </div>
                <div className="attendance-session-title">
                  <span className="attendance-type">{session.typeName}</span>
                  <h3>{sessionActivity(session)}</h3>
                  <span className={`attendance-session-state is-${session.status}`}>
                    {session.status === 'open' ? 'Abierta' : 'Cerrada'}
                  </span>
                </div>
                <div className="attendance-session-counts">
                  <span><strong>{session.summary?.present ?? 0}</strong> presentes</span>
                  <span><strong>{session.summary?.absent ?? 0}</strong> ausentes</span>
                  <span><strong>{session.summary?.pending ?? 0}</strong> pendientes</span>
                </div>
                <button className="button button-secondary" onClick={() => onOpen(session.id)} type="button">
                  Abrir sesión
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      <nav className="attendance-pagination" aria-label="Paginación de sesiones">
        <button className="button button-secondary" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)} type="button">Anterior</button>
        <span>Página {page} de {pageCount}</span>
        <button className="button button-secondary" disabled={page >= pageCount || loading} onClick={() => onPage(page + 1)} type="button">Siguiente</button>
      </nav>
    </>
  )
}

function AttendanceSessionForm({
  mode,
  initial,
  types,
  canCreateType,
  busy,
  error,
  onCreateType,
  onSave,
  onCancel,
  onSessionExpired,
}: {
  mode: 'create' | 'edit'
  initial?: AttendanceSession
  types: AttendanceSessionType[]
  canCreateType: boolean
  busy: boolean
  error: string
  onCreateType: (name: string) => Promise<AttendanceSessionType>
  onSave: (draft: SessionDraft) => Promise<void>
  onCancel: () => void
  onSessionExpired: () => void
}) {
  const [sessionTypeId, setSessionTypeId] = useState(initial?.sessionTypeId ?? '')
  const [sessionDate, setSessionDate] = useState(initial?.sessionDate ?? localDateValue())
  const [startTime, setStartTime] = useState(initial?.startTime?.slice(0, 5) ?? '')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [newTypeName, setNewTypeName] = useState('')
  const [addingType, setAddingType] = useState(false)
  const [typeBusy, setTypeBusy] = useState(false)
  const [typeError, setTypeError] = useState('')
  const selectedTypeId = sessionTypeId || types[0]?.id || ''

  async function handleTypeCreate() {
    setTypeBusy(true)
    setTypeError('')
    try {
      const created = await onCreateType(newTypeName)
      setSessionTypeId(created.id)
      setNewTypeName('')
      setAddingType(false)
    } catch (createError) {
      if (createError instanceof ApiError && createError.status === 401) {
        onSessionExpired()
      } else {
        setTypeError(messageOf(createError))
      }
    } finally {
      setTypeBusy(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void onSave({
      sessionTypeId: selectedTypeId,
      sessionDate,
      startTime: startTime || null,
      title: title.trim(),
      notes: notes.trim() || null,
    })
  }

  return (
    <>
      <div className="breadcrumb">
        <button className="breadcrumb-button" onClick={onCancel} type="button">Asistencias</button>
        <span aria-hidden="true">/</span>
        <strong>{mode === 'create' ? 'Nueva sesión' : 'Editar sesión'}</strong>
      </div>
      <header className="attendance-heading attendance-form-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />SESIÓN</p>
          <h1>{mode === 'create' ? 'Crear sesión' : 'Editar sesión'}</h1>
          <p>El tipo es configurable y pueden registrarse varias actividades el mismo día.</p>
        </div>
      </header>
      <form className="attendance-form" onSubmit={handleSubmit}>
        <section className="attendance-form-card" aria-labelledby="attendance-session-fields">
          <div className="form-section-heading">
            <p className="card-label">DETALLES DE LA ACTIVIDAD</p>
            <h2 id="attendance-session-fields">Información de la sesión</h2>
          </div>
          <div className="attendance-form-grid">
            <label className="field">
              <span>Tipo de actividad *</span>
              <select required value={selectedTypeId} onChange={(event) => setSessionTypeId(event.target.value)}>
                <option value="" disabled>Selecciona un tipo</option>
                {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
              </select>
            </label>
            {canCreateType && (
              <div className="attendance-type-config">
                {!addingType ? (
                  <button className="button button-secondary" onClick={() => setAddingType(true)} type="button">
                    Agregar tipo de actividad
                  </button>
                ) : (
                  <div className="attendance-type-create">
                    <label className="field">
                      <span>Nuevo tipo</span>
                      <input maxLength={160} value={newTypeName} onChange={(event) => setNewTypeName(event.target.value)} />
                    </label>
                    <button className="button button-secondary" disabled={typeBusy || !newTypeName.trim()} onClick={() => void handleTypeCreate()} type="button">
                      Guardar tipo
                    </button>
                    <button className="button button-quiet" onClick={() => { setAddingType(false); setTypeError('') }} type="button">
                      Cancelar
                    </button>
                  </div>
                )}
                {typeError && <p className="attendance-error" role="alert">{typeError}</p>}
              </div>
            )}
            <label className="field">
              <span>Fecha *</span>
              <input required type="date" value={sessionDate} onChange={(event) => setSessionDate(event.target.value)} />
            </label>
            <label className="field">
              <span>Hora (opcional)</span>
              <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
            </label>
            <label className="field attendance-field-wide">
              <span>Nombre de la actividad *</span>
              <input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ej. Sesión de formación" />
            </label>
            <label className="field attendance-field-wide">
              <span>Observaciones de la sesión</span>
              <textarea maxLength={2000} rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} />
            </label>
          </div>
          {types.length === 0 && !addingType && (
            <p className="attendance-empty-note">Agrega un tipo de actividad antes de guardar la sesión.</p>
          )}
        </section>
        {error && <p className="attendance-error" role="alert">{error}</p>}
        <div className="attendance-form-actions">
          <button className="button button-secondary" onClick={onCancel} type="button">Cancelar</button>
          <button className="button button-primary" disabled={busy || types.length === 0} type="submit">
            {busy ? 'Guardando…' : mode === 'create' ? 'Crear sesión' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </>
  )
}

function AttendanceSessionDetail({
  detail,
  drafts,
  eligible,
  selectedParticipant,
  canUpdate,
  canManageStatus,
  canClose,
  canReadObservations,
  canReadPhotos,
  busy,
  dirtyCount,
  onBack,
  onEdit,
  onStatusChange,
  onParticipantChange,
  onAddParticipant,
  onDraftChange,
  onSaveRecords,
}: {
  detail: SessionDetail
  drafts: Record<string, ParticipantDraft>
  eligible: Array<{ id: string; fullName: string }>
  selectedParticipant: string
  canUpdate: boolean
  canManageStatus: boolean
  canClose: boolean
  canReadObservations: boolean
  canReadPhotos: boolean
  busy: boolean
  dirtyCount: number
  onBack: () => void
  onEdit: () => void
  onStatusChange: () => void
  onParticipantChange: (value: string) => void
  onAddParticipant: () => void
  onDraftChange: (recordId: string, changes: Partial<ParticipantDraft>) => void
  onSaveRecords: () => void
}) {
  const { session, participants } = detail
  const summary = session.summary

  return (
    <>
      <div className="breadcrumb">
        <button className="breadcrumb-button" onClick={onBack} type="button">Asistencias</button>
        <span aria-hidden="true">/</span>
        <strong>Detalle de sesión</strong>
      </div>
      <header className="attendance-detail-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow-line" aria-hidden="true" />{session.typeName}</p>
          <h1>{sessionActivity(session)}</h1>
          <p>{formatDate(session.sessionDate)}{session.startTime ? ` · ${session.startTime.slice(0, 5)}` : ''}</p>
          <span className={`attendance-session-state is-${session.status}`}>
            {session.status === 'open' ? 'Abierta' : 'Cerrada'}
          </span>
        </div>
        <div className="attendance-detail-actions">
          <button className="button button-secondary" onClick={onBack} type="button">Volver a sesiones</button>
          {canUpdate && session.status === 'open' && (
            <button className="button button-secondary" onClick={onEdit} type="button">Editar sesión</button>
          )}
          {canClose && (
            <button className="button button-primary" disabled={busy} onClick={onStatusChange} type="button">
              {session.status === 'open' ? 'Cerrar sesión' : 'Reabrir sesión'}
            </button>
          )}
        </div>
      </header>

      <div className="attendance-detail-meta">
        <span>Creada por <strong>{session.createdBy}</strong></span>
        {session.closedBy && <span>Cerrada por <strong>{session.closedBy}</strong> · {formatTimestamp(session.closedAt)}</span>}
        {session.notes && <p>{session.notes}</p>}
      </div>

      <section className="attendance-session-summary" aria-label="Resumen de la sesión">
        <span><strong>{summary?.present ?? 0}</strong> presentes</span>
        <span><strong>{summary?.absent ?? 0}</strong> ausentes</span>
        <span><strong>{summary?.justified ?? 0}</strong> justificados</span>
        <span><strong>{summary?.pending ?? 0}</strong> pendientes</span>
        <span><strong>{summary?.unclassified ?? 0}</strong> sin clasificar</span>
        <span><strong>{summary?.percentage === null || summary?.percentage === undefined ? '—' : `${summary.percentage}%`}</strong> asistencia</span>
      </section>

      <div className="attendance-participant-heading">
        <div>
          <h2>Registro individual</h2>
          <p>Pendiente no significa ausente. Solo se cuentan los estados revisados.</p>
        </div>
        {canUpdate && session.status === 'open' && eligible.length > 0 && (
          <div className="attendance-add-participant">
            <label className="field">
              <span>Agregar participante explícitamente</span>
              <select value={selectedParticipant} onChange={(event) => onParticipantChange(event.target.value)}>
                <option value="">Selecciona un monaguillo activo</option>
                {eligible.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
              </select>
            </label>
            <button className="button button-secondary" disabled={busy || !selectedParticipant} onClick={onAddParticipant} type="button">Agregar</button>
          </div>
        )}
      </div>

      {participants.length === 0 ? (
        <div className="attendance-empty">
          <h3>La sesión no tiene participantes</h3>
          <p>Los nuevos participantes se agregan solo mediante una acción explícita.</p>
        </div>
      ) : (
        <div className="attendance-participant-list">
          {participants.map((participant) => (
            <AttendanceParticipantCard
              key={participant.id}
              participant={participant}
              draft={drafts[participant.id]}
              canManageStatus={canManageStatus && session.status === 'open'}
              canReadObservations={canReadObservations}
              canReadPhotos={canReadPhotos}
              onChange={(changes) => onDraftChange(participant.id, changes)}
            />
          ))}
        </div>
      )}

      {canManageStatus && session.status === 'open' && (
        <div className="attendance-save-bar">
          <span>{dirtyCount === 0 ? 'Sin cambios pendientes' : `${dirtyCount} registro(s) por guardar`}</span>
          <button className="button button-primary" disabled={busy || dirtyCount === 0} onClick={onSaveRecords} type="button">
            {busy ? 'Guardando…' : 'Guardar asistencias'}
          </button>
        </div>
      )}
      {!canManageStatus && session.status === 'open' && (
        <p className="attendance-readonly-note">Tu cuenta puede consultar esta sesión, pero no modificar estados.</p>
      )}
      {session.status === 'closed' && (
        <p className="attendance-readonly-note">La sesión está cerrada. Reábrela con permiso antes de editar información.</p>
      )}
    </>
  )
}

function AttendanceParticipantCard({
  participant,
  draft,
  canManageStatus,
  canReadObservations,
  canReadPhotos,
  onChange,
}: {
  participant: AttendanceParticipant
  draft?: ParticipantDraft
  canManageStatus: boolean
  canReadObservations: boolean
  canReadPhotos: boolean
  onChange: (changes: Partial<ParticipantDraft>) => void
}) {
  const status = draft?.status ?? participant.status

  return (
    <article className="attendance-participant-card">
      <div className="attendance-participant-identity">
        {canReadPhotos && participant.photoUrl
          ? <img src={participant.photoUrl} alt="" />
          : <span className="attendance-avatar" aria-hidden="true">{participant.fullName.slice(0, 1).toLocaleUpperCase()}</span>}
        <div>
          <strong>{participant.fullName}</strong>
          {!participant.isActive && <span className="attendance-inactive-label">Inactivo actualmente</span>}
          <span className={`attendance-mark-state is-${status}`}>{statusLabel(status)}</span>
          {participant.recordedAt && (
            <small>Actualizado por {participant.recordedBy ?? 'operador'} · {formatTimestamp(participant.recordedAt)}</small>
          )}
        </div>
      </div>
      <div className="attendance-participant-controls">
        <label className="field">
          <span>Estado</span>
          <select
            value={status === 'unclassified' ? '' : status}
            disabled={!canManageStatus}
            onChange={(event) => {
              const next = event.target.value
              if (next === 'pending' || next === 'present' || next === 'absent' || next === 'justified') {
                onChange({ status: next })
              }
            }}
          >
            {status === 'unclassified' && <option value="">Sin clasificar — revisar</option>}
            {statuses.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        {canReadObservations && (
          <label className="field attendance-observation">
            <span>Observación individual privada</span>
            <textarea
              maxLength={1000}
              rows={2}
              value={draft?.observation ?? ''}
              disabled={!canManageStatus}
              onChange={(event) => onChange({ observation: event.target.value || null })}
            />
          </label>
        )}
      </div>
    </article>
  )
}
