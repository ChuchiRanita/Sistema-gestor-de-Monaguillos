import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ApiError,
  createMonaguillo,
  getAttendanceHistory,
  getMassScheduleHistory,
  getMonaguillo,
  listMonaguillos,
  removeMonaguilloPhoto,
  setMonaguilloActive,
  updateMonaguillo,
  uploadMonaguilloPhoto,
} from '../../services/api'
import type {
  MonaguilloDraft,
  MonaguilloProfile,
  MonaguilloRecord,
  AttendanceHistoryItem,
  MassScheduleHistoryPeriod,
  SessionUser,
} from '../../services/api'
import EvaluationHistory from '../evaluations/EvaluationHistory'
import CelebrationHistory from '../celebrations/CelebrationHistory'
import './MonaguillosPage.css'

const PAGE_SIZE = 25

type Screen =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'detail'; id: string }
  | { kind: 'edit'; id: string }

type StatusFilter = 'active' | 'inactive' | 'all'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function formatDate(value: string | null, withTime = false): string {
  if (!value) {
    return 'No especificada'
  }

  const date = new Date(withTime ? `${value.replace(' ', 'T')}Z` : `${value}T00:00:00`)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' as const } : {}),
  }).format(date)
}

export default function MonaguillosPage({
  user,
  csrfToken,
  onSessionExpired,
}: {
  user: SessionUser
  csrfToken: string
  onSessionExpired: () => void
}) {
  const [screen, setScreen] = useState<Screen>({ kind: 'list' })
  const [records, setRecords] = useState<MonaguilloRecord[]>([])
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [total, setTotal] = useState(0)
  const [listRevision, setListRevision] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [profile, setProfile] = useState<MonaguilloProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileRevision, setProfileRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [mutationError, setMutationError] = useState('')
  const [notice, setNotice] = useState('')

  const canCreate = user.permissions.includes('monaguillos.create')
  const canUpdate = user.permissions.includes('monaguillos.update')
  const canManageStatus = user.permissions.includes('monaguillos.manage_status')
  const canReadContact = user.permissions.includes('monaguillos.read_contact')
  const canReadPhoto = user.permissions.includes('monaguillos.read_photo')

  useEffect(() => {
    const controller = new AbortController()

    listMonaguillos(
      {
        search: searchInput.trim(),
        status: statusFilter,
        page,
        perPage: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((response) => {
        setRecords(response.items)
        setTotal(response.pagination.total)
        setPageCount(response.pagination.pageCount)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
          return
        }
        setListError(errorMessage(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [searchInput, statusFilter, page, listRevision, onSessionExpired])

  const selectedId =
    screen.kind === 'detail' || screen.kind === 'edit' ? screen.id : null

  useEffect(() => {
    if (!selectedId) {
      return
    }

    const controller = new AbortController()

    getMonaguillo(selectedId, controller.signal)
      .then(setProfile)
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired()
          return
        }
        setProfileError(errorMessage(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setProfileLoading(false)
        }
      })

    return () => controller.abort()
  }, [selectedId, profileRevision, onSessionExpired])

  function showList() {
    setScreen({ kind: 'list' })
    setProfile(null)
    setProfileLoading(false)
    setProfileError('')
    setMutationError('')
    setNotice('')
  }

  async function handleSave(
    draft: MonaguilloDraft,
    photo: File | null,
    removePhoto: boolean,
  ) {
    setBusy(true)
    setMutationError('')
    setNotice('')

    try {
      let saved: MonaguilloProfile

      if (screen.kind === 'create') {
        saved = await createMonaguillo(draft, csrfToken)
      } else if (screen.kind === 'edit') {
        saved = await updateMonaguillo(screen.id, draft, csrfToken)
      } else {
        return
      }

      let photoWarning = ''

      if (photo) {
        try {
          const result = await uploadMonaguilloPhoto(saved.id, photo, csrfToken)
          if (result.cleanupWarning) {
            photoWarning = 'No se pudo retirar una copia anterior de la fotografía.'
          }
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            onSessionExpired()
            return
          }
          photoWarning = `El expediente se guardó, pero la fotografía no: ${errorMessage(error)}`
        }
      } else if (removePhoto && saved.photoUrl) {
        try {
          const result = await removeMonaguilloPhoto(saved.id, csrfToken)
          if (result.cleanupWarning) {
            photoWarning = 'No se pudo retirar el archivo anterior de forma segura.'
          }
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            onSessionExpired()
            return
          }
          photoWarning = `El expediente se guardó, pero no se pudo quitar la fotografía: ${errorMessage(error)}`
        }
      }

      setNotice(
        photoWarning
          ? photoWarning
          : screen.kind === 'create'
            ? 'El expediente se registró correctamente.'
            : 'Los cambios del expediente se guardaron.',
      )
      setProfile(null)
      setProfileLoading(true)
      setProfileError('')
      setScreen({ kind: 'detail', id: saved.id })
      setListRevision((current) => current + 1)
      setProfileRevision((current) => current + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
        return
      }
      setMutationError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleStatusChange(monaguillo: MonaguilloProfile) {
    const nextStatus = !monaguillo.isActive
    const action = nextStatus ? 'activar' : 'desactivar'
    const now = new Date()
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-')

    const effectiveDate = window.prompt(
      `Fecha efectiva para ${action} el expediente (AAAA-MM-DD):`,
      today,
    )
    if (effectiveDate === null) {
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      setMutationError('La fecha efectiva debe tener el formato AAAA-MM-DD.')
      return
    }
    if (
      !window.confirm(
        `¿Confirmas que deseas ${action} este expediente con fecha ${effectiveDate}?`,
      )
    ) {
      return
    }

    setBusy(true)
    setMutationError('')
    setNotice('')

    try {
      const updated = await setMonaguilloActive(
        monaguillo.id,
        nextStatus,
        effectiveDate,
        csrfToken,
      )
      setProfile(updated)
      setListRevision((current) => current + 1)
      setNotice(nextStatus ? 'El expediente fue activado.' : 'El expediente fue desactivado.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired()
        return
      }
      setMutationError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const profileScreen = screen.kind === 'detail' || screen.kind === 'edit'

  return (
    <section className="monaguillos-module" aria-labelledby="monaguillos-page-title">
      {notice && (
        <p className="form-success" role="status">
          {notice}
        </p>
      )}
      {mutationError && screen.kind !== 'create' && screen.kind !== 'edit' && (
        <p className="form-error" role="alert">
          {mutationError}
        </p>
      )}

      {screen.kind === 'list' && (
        <MonaguillosList
          records={records}
          searchInput={searchInput}
          statusFilter={statusFilter}
          loading={loading}
          error={listError}
          page={page}
          pageCount={pageCount}
          total={total}
          canCreate={canCreate}
          onSearch={(value) => {
            setSearchInput(value)
            setPage(1)
            setLoading(true)
            setListError('')
          }}
          onStatusFilter={(value) => {
            setStatusFilter(value)
            setPage(1)
            setLoading(true)
            setListError('')
          }}
          onPage={(nextPage) => {
            setPage(nextPage)
            setLoading(true)
            setListError('')
          }}
          onCreate={() => {
            setMutationError('')
            setScreen({ kind: 'create' })
          }}
          onOpen={(id) => {
            setNotice('')
            setProfile(null)
            setProfileLoading(true)
            setProfileError('')
            setScreen({ kind: 'detail', id })
          }}
          onRetry={() => {
            setLoading(true)
            setListError('')
            setListRevision((current) => current + 1)
          }}
        />
      )}

      {screen.kind === 'create' && (
        <MonaguilloForm
          mode="create"
          canReadContact={canReadContact}
          canUpdate={canUpdate}
          canReadPhoto={canReadPhoto}
          busy={busy}
          error={mutationError}
          onCancel={showList}
          onSave={handleSave}
        />
      )}

      {profileScreen && profileLoading && (
        <div className="monaguillo-loading" role="status">
          Cargando expediente…
        </div>
      )}

      {profileScreen && !profileLoading && profileError && (
        <section className="monaguillo-error-state">
          <h1 id="monaguillos-page-title">No se pudo abrir el expediente</h1>
          <p role="alert">{profileError}</p>
          <button className="button button-secondary" onClick={showList} type="button">
            Volver al listado
          </button>
        </section>
      )}

      {screen.kind === 'detail' && !profileLoading && profile && (
        <MonaguilloDetails
          monaguillo={profile}
          canUpdate={canUpdate}
          canManageStatus={canManageStatus}
          canReadContact={canReadContact}
          canReadPhoto={canReadPhoto}
          canReadAttendance={user.permissions.includes('attendance.read')}
          canReadAttendanceObservations={user.permissions.includes(
            'attendance.read_observations',
          )}
          canReadEvaluations={user.permissions.includes('evaluations.read')}
          canReadEvaluationObservations={user.permissions.includes(
            'evaluations.read_observations',
          )}
          canReadCelebrationHistory={user.permissions.includes('celebrations.read_history')}
          canReadMassSchedules={user.permissions.includes('mass_schedules.read')}
          onSessionExpired={onSessionExpired}
          busy={busy}
          onBack={showList}
          onEdit={() => {
            setMutationError('')
            setScreen({ kind: 'edit', id: profile.id })
          }}
          onStatusChange={() => handleStatusChange(profile)}
        />
      )}

      {screen.kind === 'edit' && !profileLoading && profile && (
        <MonaguilloForm
          key={profile.id}
          mode="edit"
          initial={profile}
          canReadContact={canReadContact}
          canUpdate={canUpdate}
          canReadPhoto={canReadPhoto}
          busy={busy}
          error={mutationError}
          onCancel={() => setScreen({ kind: 'detail', id: profile.id })}
          onSave={handleSave}
        />
      )}
    </section>
  )
}

function MonaguillosList({
  records,
  searchInput,
  statusFilter,
  loading,
  error,
  page,
  pageCount,
  total,
  canCreate,
  onSearch,
  onStatusFilter,
  onPage,
  onCreate,
  onOpen,
  onRetry,
}: {
  records: MonaguilloRecord[]
  searchInput: string
  statusFilter: StatusFilter
  loading: boolean
  error: string
  page: number
  pageCount: number
  total: number
  canCreate: boolean
  onSearch: (value: string) => void
  onStatusFilter: (value: StatusFilter) => void
  onPage: (value: number) => void
  onCreate: () => void
  onOpen: (id: string) => void
  onRetry: () => void
}) {
  return (
    <>
      <div className="breadcrumb">
        <span>Coordinación</span>
        <span aria-hidden="true">/</span>
        <strong>Monaguillos</strong>
      </div>
      <header className="monaguillos-heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            EXPEDIENTES
          </p>
          <h1 id="monaguillos-page-title">Monaguillos</h1>
          <p>Consulta y administra los expedientes de la coordinación.</p>
        </div>
        {canCreate && (
          <button className="button button-primary" onClick={onCreate} type="button">
            Registrar monaguillo
          </button>
        )}
      </header>

      <div className="monaguillos-filters">
        <label className="field monaguillo-search">
          <span>Buscar por nombre o apellidos</span>
          <input
            autoComplete="off"
            maxLength={100}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Escribe un nombre"
            type="search"
            value={searchInput}
          />
        </label>
        <label className="field monaguillo-status-filter">
          <span>Estado</span>
          <select
            onChange={(event) => {
              const value = event.currentTarget.value
              onStatusFilter(
                value === 'inactive' || value === 'all' ? value : 'active',
              )
            }}
            value={statusFilter}
          >
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
            <option value="all">Todos</option>
          </select>
        </label>
        <p className="monaguillo-result-count" aria-live="polite">
          {loading ? 'Buscando…' : `${total} ${total === 1 ? 'expediente' : 'expedientes'}`}
        </p>
      </div>

      {error && (
        <div className="monaguillo-inline-error" role="alert">
          <p>{error}</p>
          <button className="button button-secondary" onClick={onRetry} type="button">
            Reintentar
          </button>
        </div>
      )}

      <div className="monaguillos-table-wrap">
        {loading && records.length === 0 ? (
          <p className="monaguillo-list-state" role="status">
            Cargando expedientes…
          </p>
        ) : !loading && records.length === 0 ? (
          <div className="monaguillo-list-state">
            <span className="empty-mark" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <p>{searchInput ? 'No se encontraron coincidencias.' : 'No hay expedientes para mostrar.'}</p>
            {canCreate && (
              <button className="button button-secondary" onClick={onCreate} type="button">
                Registrar monaguillo
              </button>
            )}
          </div>
        ) : (
          <table className="monaguillos-table">
            <thead>
              <tr>
                <th scope="col">Nombre completo</th>
                <th scope="col">Estado</th>
                <th scope="col">Fecha de ingreso</th>
                <th scope="col">Última actualización</th>
                <th scope="col">
                  <span className="visually-hidden">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td data-label="Nombre completo">
                    <strong>{record.fullName}</strong>
                  </td>
                  <td data-label="Estado">
                    <span
                      className={`monaguillo-status ${record.isActive ? 'is-active' : 'is-inactive'}`}
                    >
                      {record.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td data-label="Fecha de ingreso">{formatDate(record.entryDate)}</td>
                  <td data-label="Última actualización">
                    {formatDate(record.updatedAt, true)}
                  </td>
                  <td data-label="Acciones">
                    <button
                      className="text-link"
                      onClick={() => onOpen(record.id)}
                      type="button"
                    >
                      Abrir expediente
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <nav className="monaguillo-pagination" aria-label="Paginación de expedientes">
        <button
          className="button button-secondary"
          disabled={loading || page <= 1}
          onClick={() => onPage(page - 1)}
          type="button"
        >
          Anterior
        </button>
        <span>
          Página {page} de {pageCount}
        </span>
        <button
          className="button button-secondary"
          disabled={loading || page >= pageCount}
          onClick={() => onPage(page + 1)}
          type="button"
        >
          Siguiente
        </button>
      </nav>
    </>
  )
}

function MonaguilloForm({
  mode,
  initial,
  canReadContact,
  canUpdate,
  canReadPhoto,
  busy,
  error,
  onCancel,
  onSave,
}: {
  mode: 'create' | 'edit'
  initial?: MonaguilloProfile
  canReadContact: boolean
  canUpdate: boolean
  canReadPhoto: boolean
  busy: boolean
  error: string
  onCancel: () => void
  onSave: (draft: MonaguilloDraft, photo: File | null, removePhoto: boolean) => void
}) {
  const [firstName, setFirstName] = useState(initial?.firstName ?? '')
  const [lastName, setLastName] = useState(initial?.lastName ?? '')
  const [birthDate, setBirthDate] = useState(initial?.birthDate ?? '')
  const [entryDate, setEntryDate] = useState(initial?.entryDate ?? '')
  const [guardianName, setGuardianName] = useState(initial?.guardianName ?? '')
  const [guardianPhone, setGuardianPhone] = useState(initial?.guardianPhone ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [photo, setPhoto] = useState<File | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [formError, setFormError] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    if (photo && photo.size > 2 * 1024 * 1024) {
      setFormError('La fotografía debe pesar como máximo 2 MB.')
      return
    }

    const draft: MonaguilloDraft = {
      firstName,
      lastName,
      birthDate: birthDate || null,
      entryDate,
      notes: notes || null,
      ...(canReadContact
        ? {
            guardianName: guardianName || null,
            guardianPhone: guardianPhone || null,
          }
        : {}),
    }

    onSave(draft, photo, removePhoto)
  }

  return (
    <>
      <div className="breadcrumb">
        <button className="breadcrumb-button" onClick={onCancel} type="button">
          Monaguillos
        </button>
        <span aria-hidden="true">/</span>
        <strong>{mode === 'create' ? 'Nuevo expediente' : 'Editar expediente'}</strong>
      </div>
      <header className="monaguillos-heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            EXPEDIENTES
          </p>
          <h1 id="monaguillos-page-title">
            {mode === 'create' ? 'Registrar monaguillo' : 'Editar expediente'}
          </h1>
          <p>Los campos marcados son obligatorios.</p>
        </div>
      </header>

      <form className="monaguillo-form" onSubmit={handleSubmit}>
        <section className="monaguillo-form-section" aria-labelledby="personal-data-title">
          <div className="form-section-heading">
            <p className="card-label">EXPEDIENTE</p>
            <h2 id="personal-data-title">Datos principales</h2>
          </div>
          <div className="monaguillo-form-grid">
            <label className="field">
              <span>Nombre(s) *</span>
              <input
                autoComplete="given-name"
                maxLength={100}
                onChange={(event) => setFirstName(event.target.value)}
                required
                value={firstName}
              />
            </label>
            <label className="field">
              <span>Apellidos *</span>
              <input
                autoComplete="family-name"
                maxLength={100}
                onChange={(event) => setLastName(event.target.value)}
                required
                value={lastName}
              />
            </label>
            <label className="field">
              <span>Fecha de nacimiento</span>
              <input
                autoComplete="bday"
                onChange={(event) => setBirthDate(event.target.value)}
                type="date"
                value={birthDate}
              />
            </label>
            <label className="field">
              <span>Fecha de ingreso *</span>
              <input
                onChange={(event) => setEntryDate(event.target.value)}
                required
                type="date"
                value={entryDate}
              />
            </label>
          </div>
        </section>

        <section className="monaguillo-form-section" aria-labelledby="coordination-data-title">
          <div className="form-section-heading">
            <p className="card-label">COORDINACIÓN</p>
            <h2 id="coordination-data-title">Información interna</h2>
          </div>
          <label className="field">
            <span>Observaciones internas</span>
            <textarea
              maxLength={2000}
              onChange={(event) => setNotes(event.target.value)}
              rows={4}
              value={notes}
            />
          </label>
          {canUpdate && (
            <div className="field photo-field">
              <span>Fotografía (JPG, PNG o WebP; máximo 2 MB)</span>
              {canReadPhoto && initial?.photoUrl && !removePhoto && (
                <img
                  className="monaguillo-photo-preview"
                  src={initial.photoUrl}
                  alt={`Fotografía de ${initial.fullName}`}
                />
              )}
              <input
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  setPhoto(event.target.files?.[0] ?? null)
                  setRemovePhoto(false)
                  setFormError('')
                }}
                type="file"
              />
              {initial?.photoUrl && (
                <button
                  className="text-link photo-remove-button"
                  disabled={busy}
                  onClick={() => {
                    setPhoto(null)
                    setRemovePhoto(true)
                  }}
                  type="button"
                >
                  Quitar fotografía
                </button>
              )}
              {removePhoto && <small>La fotografía se quitará al guardar.</small>}
            </div>
          )}
        </section>

        {canReadContact && (
          <section className="monaguillo-form-section" aria-labelledby="guardian-data-title">
            <div className="form-section-heading">
              <p className="card-label">CONTACTO PRIVADO</p>
              <h2 id="guardian-data-title">Padre, madre o tutor (opcional)</h2>
            </div>
            <div className="monaguillo-form-grid">
              <label className="field">
                <span>Nombre del padre, madre o tutor</span>
                <input
                  autoComplete="off"
                  maxLength={160}
                  onChange={(event) => setGuardianName(event.target.value)}
                  value={guardianName}
                />
              </label>
              <label className="field">
                <span>Teléfono de contacto</span>
                <input
                  autoComplete="off"
                  maxLength={40}
                  onChange={(event) => setGuardianPhone(event.target.value)}
                  type="tel"
                  value={guardianPhone}
                />
              </label>
            </div>
          </section>
        )}

        {(formError || error) && (
          <p className="form-error" role="alert">
            {formError || error}
          </p>
        )}
        <div className="monaguillo-form-actions">
          <button className="button button-secondary" disabled={busy} onClick={onCancel} type="button">
            Cancelar
          </button>
          <button className="button button-primary" disabled={busy} type="submit">
            {busy ? 'Guardando…' : 'Guardar expediente'}
          </button>
        </div>
      </form>
    </>
  )
}

function MonaguilloDetails({
  monaguillo,
  canUpdate,
  canManageStatus,
  canReadContact,
  canReadPhoto,
  canReadAttendance,
  canReadAttendanceObservations,
  canReadEvaluations,
  canReadEvaluationObservations,
  canReadCelebrationHistory,
  canReadMassSchedules,
  onSessionExpired,
  busy,
  onBack,
  onEdit,
  onStatusChange,
}: {
  monaguillo: MonaguilloProfile
  canUpdate: boolean
  canManageStatus: boolean
  canReadContact: boolean
  canReadPhoto: boolean
  canReadAttendance: boolean
  canReadAttendanceObservations: boolean
  canReadEvaluations: boolean
  canReadEvaluationObservations: boolean
  canReadCelebrationHistory: boolean
  canReadMassSchedules: boolean
  onSessionExpired: () => void
  busy: boolean
  onBack: () => void
  onEdit: () => void
  onStatusChange: () => void
}) {
  return (
    <>
      <div className="breadcrumb">
        <button className="breadcrumb-button" onClick={onBack} type="button">
          Monaguillos
        </button>
        <span aria-hidden="true">/</span>
        <strong>Expediente</strong>
      </div>
      <header className="monaguillo-profile-heading">
        <div className="profile-title-group">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-line" aria-hidden="true" />
              EXPEDIENTE INDIVIDUAL
            </p>
            <h1 id="monaguillos-page-title">{monaguillo.fullName}</h1>
            <span
              className={`monaguillo-status ${monaguillo.isActive ? 'is-active' : 'is-inactive'}`}
            >
              {monaguillo.isActive ? 'Activo' : 'Inactivo'}
            </span>
          </div>
          {canReadPhoto && monaguillo.photoUrl && (
            <img
              className="monaguillo-profile-photo"
              src={monaguillo.photoUrl}
              alt={`Fotografía de ${monaguillo.fullName}`}
            />
          )}
        </div>
        <div className="profile-actions">
          <button className="button button-secondary" onClick={onBack} type="button">
            Volver al listado
          </button>
          {canUpdate && (
            <button className="button button-primary" onClick={onEdit} type="button">
              Editar expediente
            </button>
          )}
          {canManageStatus && (
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={onStatusChange}
              type="button"
            >
              {monaguillo.isActive ? 'Desactivar' : 'Activar'}
            </button>
          )}
        </div>
      </header>

      <div className="monaguillo-profile-grid">
        <section className="monaguillo-profile-card" aria-labelledby="profile-main-title">
          <div className="form-section-heading">
            <p className="card-label">DATOS PRINCIPALES</p>
            <h2 id="profile-main-title">Información personal</h2>
          </div>
          <dl className="monaguillo-data-list">
            <div>
              <dt>Nombre(s)</dt>
              <dd>{monaguillo.firstName}</dd>
            </div>
            <div>
              <dt>Apellidos</dt>
              <dd>{monaguillo.lastName || 'Sin apellidos registrados'}</dd>
            </div>
            <div>
              <dt>Fecha de nacimiento</dt>
              <dd>{formatDate(monaguillo.birthDate)}</dd>
            </div>
            <div>
              <dt>Fecha de ingreso</dt>
              <dd>{formatDate(monaguillo.entryDate)}</dd>
            </div>
          </dl>
        </section>

        <section className="monaguillo-profile-card" aria-labelledby="coordination-profile-title">
          <div className="form-section-heading">
            <p className="card-label">COORDINACIÓN</p>
            <h2 id="coordination-profile-title">Información interna</h2>
          </div>
          <p className="profile-notes">
            {monaguillo.notes || 'No hay observaciones internas.'}
          </p>
          <dl className="monaguillo-data-list profile-timestamps">
            <div>
              <dt>Fecha de registro</dt>
              <dd>{formatDate(monaguillo.createdAt, true)}</dd>
            </div>
            <div>
              <dt>Última actualización</dt>
              <dd>{formatDate(monaguillo.updatedAt, true)}</dd>
            </div>
          </dl>
        </section>

        {canReadContact && (
          <section className="monaguillo-profile-card guardian-profile-card" aria-labelledby="guardian-profile-title">
            <div className="form-section-heading">
              <p className="card-label">ACCESO RESTRINGIDO</p>
              <h2 id="guardian-profile-title">Contacto del tutor</h2>
            </div>
            <dl className="monaguillo-data-list">
              <div>
                <dt>Nombre</dt>
                <dd>{monaguillo.guardianName || 'No especificado'}</dd>
              </div>
              <div>
                <dt>Teléfono</dt>
                <dd>{monaguillo.guardianPhone || 'No especificado'}</dd>
              </div>
            </dl>
          </section>
        )}
      </div>
      <section
        className="monaguillo-profile-card participation-history"
        aria-labelledby="participation-history-title"
      >
        <div className="form-section-heading">
          <p className="card-label">TRAYECTORIA</p>
          <h2 id="participation-history-title">Periodos de participación</h2>
        </div>
        {monaguillo.participationPeriods.length === 0 ? (
          <p className="profile-notes">No hay periodos de participación registrados.</p>
        ) : (
          <ol className="participation-period-list">
            {monaguillo.participationPeriods.map((period) => (
              <li key={period.id}>
                <strong>
                  {period.state === 'current'
                    ? 'Periodo vigente'
                    : period.state === 'upcoming'
                      ? 'Periodo programado'
                      : 'Periodo anterior'}
                </strong>
                <span>Ingreso: {formatDate(period.startDate)}</span>
                <span>
                  Baja:{' '}
                  {period.endDate
                    ? formatDate(period.endDate)
                    : period.state === 'end_unknown'
                      ? 'No registrada'
                      : 'Sin fecha de término'}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {canReadMassSchedules && (
        <MassScheduleHistory
          monaguilloId={monaguillo.id}
          onSessionExpired={onSessionExpired}
        />
      )}
      {canReadAttendance && (
        <AttendanceHistory
          monaguilloId={monaguillo.id}
          canReadObservations={canReadAttendanceObservations}
          onSessionExpired={onSessionExpired}
        />
      )}
      {canReadEvaluations && (
        <EvaluationHistory
          monaguilloId={monaguillo.id}
          canReadObservations={canReadEvaluationObservations}
          onSessionExpired={onSessionExpired}
        />
      )}
      {canReadCelebrationHistory && (
        <CelebrationHistory
          monaguilloId={monaguillo.id}
          onSessionExpired={onSessionExpired}
        />
      )}
    </>
  )
}

function MassScheduleHistory({
  monaguilloId,
  onSessionExpired,
}: {
  monaguilloId: string
  onSessionExpired: () => void
}) {
  const [periods, setPeriods] = useState<MassScheduleHistoryPeriod[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    getMassScheduleHistory(monaguilloId, controller.signal)
      .then(setPeriods)
      .catch((historyError: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (historyError instanceof ApiError && historyError.status === 401) {
          onSessionExpired()
        } else {
          setError(errorMessage(historyError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [monaguilloId, onSessionExpired])

  return (
    <section className="monaguillo-profile-card mass-schedule-history" aria-labelledby="mass-schedule-history-title">
      <div className="form-section-heading">
        <p className="card-label">HORARIOS HABITUALES</p>
        <h2 id="mass-schedule-history-title">Horarios de misa</h2>
      </div>
      {loading ? (
        <p role="status">Cargando horarios…</p>
      ) : error ? (
        <p className="form-error" role="alert">{error}</p>
      ) : periods.length === 0 ? (
        <p className="profile-notes">Sin horario registrado.</p>
      ) : (
        <ol className="mass-schedule-period-list">
          {periods.map((period) => (
            <li key={period.id}>
              <div className="mass-schedule-period-heading">
                <strong>
                  {period.state === 'current'
                    ? 'Horario vigente'
                    : period.state === 'upcoming'
                      ? 'Horario programado'
                      : 'Horario anterior'}
                </strong>
                <span>
                  {formatDate(period.validFrom)} – {period.validTo ? formatDate(period.validTo) : 'Sin fecha de término'}
                </span>
              </div>
              <ul>
                {period.schedules.map((schedule) => (
                  <li key={schedule.id}>
                    {schedule.serviceName} · {weekdayName(schedule.weekday)} · {schedule.serviceTime}
                    {schedule.status !== 'active' ? ' · Inactivo' : ''}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function weekdayName(weekday: number): string {
  return (
    ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][weekday] ??
    'Día no válido'
  )
}

function AttendanceHistory({
  monaguilloId,
  canReadObservations,
  onSessionExpired,
}: {
  monaguilloId: string
  canReadObservations: boolean
  onSessionExpired: () => void
}) {
  const [items, setItems] = useState<AttendanceHistoryItem[]>([])
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getAttendanceHistory(
      monaguilloId,
      { dateFrom, dateTo, page, perPage: 10 },
      controller.signal,
    )
      .then((result) => {
        setItems(result.items)
        setPageCount(result.pagination.pageCount)
        setTotal(result.pagination.total)
      })
      .catch((historyError: unknown) => {
        if (!controller.signal.aborted) {
          if (historyError instanceof ApiError && historyError.status === 401) {
            onSessionExpired()
          } else {
            setError(errorMessage(historyError))
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [monaguilloId, dateFrom, dateTo, page, revision, onSessionExpired])

  return (
    <section className="monaguillo-history" aria-labelledby="attendance-history-title">
      <header className="monaguillo-history-heading">
        <div>
          <p className="card-label">HISTORIAL</p>
          <h2 id="attendance-history-title">Asistencia</h2>
          <p>Sesiones en las que este monaguillo fue incluido.</p>
        </div>
        <div className="monaguillo-history-filters">
          <label className="field">
            <span>Desde</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(event) => {
                setLoading(true)
                setError('')
                setDateFrom(event.target.value)
                setPage(1)
              }}
            />
          </label>
          <label className="field">
            <span>Hasta</span>
            <input
              type="date"
              value={dateTo}
              onChange={(event) => {
                setLoading(true)
                setError('')
                setDateTo(event.target.value)
                setPage(1)
              }}
            />
          </label>
        </div>
      </header>

      {error && (
        <div className="monaguillo-history-message" role="alert">
          <span>{error}</span>
          <button
            className="button button-secondary"
            onClick={() => {
              setLoading(true)
              setError('')
              setRevision((value) => value + 1)
            }}
            type="button"
          >
            Reintentar
          </button>
        </div>
      )}
      {loading ? (
        <p className="monaguillo-history-empty" role="status">Cargando historial…</p>
      ) : !error && items.length === 0 ? (
        <p className="monaguillo-history-empty">
          No hay registros de asistencia para el periodo seleccionado.
        </p>
      ) : (
        <>
          <div className="monaguillo-history-list">
            {items.map((item) => (
              <article className="monaguillo-history-item" key={item.sessionId}>
                <div>
                  <strong>{item.activity}</strong>
                  <span>{formatDate(item.sessionDate)}</span>
                </div>
                <span className={`attendance-history-status is-${item.status}`}>
                  {attendanceStatusLabel(item.status)}
                </span>
                {canReadObservations && item.observation && (
                  <p>{item.observation}</p>
                )}
              </article>
            ))}
          </div>
          <div className="monaguillo-history-pagination">
            <span>{total} registros</span>
            <button
              className="button button-secondary"
              disabled={page <= 1}
              onClick={() => {
                setLoading(true)
                setPage((value) => value - 1)
              }}
              type="button"
            >
              Anterior
            </button>
            <span>{page} / {pageCount}</span>
            <button
              className="button button-secondary"
              disabled={page >= pageCount}
              onClick={() => {
                setLoading(true)
                setPage((value) => value + 1)
              }}
              type="button"
            >
              Siguiente
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function attendanceStatusLabel(status: AttendanceHistoryItem['status']): string {
  switch (status) {
    case 'present':
      return 'Presente'
    case 'absent':
      return 'Ausente'
    case 'justified':
      return 'Justificado'
    case 'pending':
      return 'Pendiente'
    case 'unclassified':
      return 'Sin clasificar'
  }
}
