import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ApiError,
  addEvaluationParticipant,
  createEvaluationApplication,
  createEvaluationType,
  getEvaluationApplication,
  getEvaluationStatistics,
  listActiveEvaluationMonaguillos,
  listEligibleEvaluationParticipants,
  listEvaluationApplications,
  listEvaluationTemplates,
  listEvaluationTypes,
  saveEvaluationResult,
  saveEvaluationTemplate,
  setEvaluationApplicationStatus,
  updateEvaluationApplication,
  updateEvaluationType,
} from '../../services/api'
import type {
  EvaluationApplication,
  EvaluationApplicationSummary,
  EvaluationCriterion,
  EvaluationCriterionDraft,
  EvaluationParticipant,
  EvaluationScaleOption,
  EvaluationStatistics,
  EvaluationTemplate,
  EvaluationType,
  SessionUser,
} from '../../services/api'
import './EvaluationPage.css'

type EvaluationTab = 'applications' | 'templates' | 'types' | 'statistics'
type ApplicationScreen = 'list' | 'create' | { detailId: string }

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function localDate(): string {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function displayDate(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(date)
}

function newId(): string {
  return crypto.randomUUID()
}

export default function EvaluationPage({
  user,
  csrfToken,
  onSessionExpired,
}: {
  user: SessionUser
  csrfToken: string
  onSessionExpired: () => void
}) {
  const [tab, setTab] = useState<EvaluationTab>('applications')

  return (
    <section className="evaluation-module" aria-labelledby="evaluation-page-title">
      <header className="evaluation-page-heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            FORMACIÓN
          </p>
          <h1 id="evaluation-page-title">Evaluaciones</h1>
          <p>Administra tipos, plantillas, aplicaciones e historiales.</p>
        </div>
      </header>

      <nav className="evaluation-tabs" aria-label="Secciones de evaluaciones">
        {([
          ['applications', 'Aplicaciones'],
          ['templates', 'Plantillas'],
          ['types', 'Tipos'],
          ['statistics', 'Estadísticas'],
        ] as const).map(([id, label]) => (
          <button
            aria-current={tab === id ? 'page' : undefined}
            className={tab === id ? 'is-selected' : ''}
            key={id}
            onClick={() => setTab(id)}
            type="button"
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'applications' && (
        <ApplicationsPanel
          user={user}
          csrfToken={csrfToken}
          onSessionExpired={onSessionExpired}
        />
      )}
      {tab === 'templates' && (
        <TemplatesPanel
          canManage={user.permissions.includes('evaluations.manage_templates')}
          csrfToken={csrfToken}
          onSessionExpired={onSessionExpired}
        />
      )}
      {tab === 'types' && (
        <TypesPanel
          canManage={user.permissions.includes('evaluations.manage_templates')}
          csrfToken={csrfToken}
          onSessionExpired={onSessionExpired}
        />
      )}
      {tab === 'statistics' && <StatisticsPanel onSessionExpired={onSessionExpired} />}
    </section>
  )
}

function TypesPanel({
  canManage,
  csrfToken,
  onSessionExpired,
}: {
  canManage: boolean
  csrfToken: string
  onSessionExpired: () => void
}) {
  const [types, setTypes] = useState<EvaluationType[]>([])
  const [selected, setSelected] = useState<EvaluationType | null>(null)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    listEvaluationTypes(controller.signal)
      .then(setTypes)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) {
            onSessionExpired()
          } else {
            setError(errorMessage(loadError))
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [revision, onSessionExpired])

  async function submitType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const name = String(data.get('name') ?? '')
      const description = String(data.get('description') ?? '') || null
      if (selected) {
        await updateEvaluationType(
          selected.id,
          {
            name,
            description,
            isActive: data.get('isActive') === 'on',
          },
          csrfToken,
        )
        setNotice('El tipo de evaluación se actualizó.')
      } else {
        await createEvaluationType({ name, description }, csrfToken)
        setNotice('El tipo de evaluación se creó.')
      }
      setSelected(null)
      setRevision((value) => value + 1)
    } catch (saveError) {
      if (saveError instanceof ApiError && saveError.status === 401) {
        onSessionExpired()
      } else {
        setError(errorMessage(saveError))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="evaluation-panel" aria-labelledby="evaluation-types-title">
      <div className="evaluation-panel-heading">
        <div>
          <p className="card-label">CATÁLOGO CONFIGURABLE</p>
          <h2 id="evaluation-types-title">Tipos de evaluación</h2>
          <p>Los tipos inactivos se conservan en el historial y no se ofrecen para nuevas plantillas.</p>
        </div>
      </div>
      {notice && <p className="form-success" role="status">{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="evaluation-manage-layout">
        {canManage && (
          <form className="evaluation-form-card" key={selected?.id ?? 'new-type'} onSubmit={submitType}>
            <h3>{selected ? 'Editar tipo' : 'Nuevo tipo'}</h3>
            <label className="field">
              <span>Nombre *</span>
              <input defaultValue={selected?.name ?? ''} maxLength={160} name="name" required />
            </label>
            <label className="field">
              <span>Descripción</span>
              <textarea defaultValue={selected?.description ?? ''} maxLength={2000} name="description" rows={3} />
            </label>
            {selected && (
              <label className="evaluation-check">
                <input defaultChecked={selected.isActive} name="isActive" type="checkbox" />
                <span>Tipo activo</span>
              </label>
            )}
            <div className="evaluation-form-actions">
              {selected && (
                <button className="button button-secondary" onClick={() => setSelected(null)} type="button">
                  Cancelar
                </button>
              )}
              <button className="button button-primary" disabled={busy} type="submit">
                {busy ? 'Guardando…' : selected ? 'Guardar tipo' : 'Crear tipo'}
              </button>
            </div>
          </form>
        )}
        <div className="evaluation-list-card">
          {loading ? (
            <p role="status">Cargando tipos…</p>
          ) : types.length === 0 ? (
            <p className="evaluation-empty">Aún no hay tipos de evaluación.</p>
          ) : (
            <ul className="evaluation-catalog-list">
              {types.map((type) => (
                <li key={type.id}>
                  <div>
                    <strong>{type.name}</strong>
                    <span>{type.description || 'Sin descripción'}</span>
                  </div>
                  <div className="evaluation-list-actions">
                    <span className={`evaluation-status ${type.isActive ? 'is-active' : 'is-inactive'}`}>
                      {type.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                    {canManage && (
                      <button className="text-link" onClick={() => setSelected(type)} type="button">
                        Editar
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {!canManage && <p className="evaluation-permission-note">Tu rol permite consultar tipos, pero no administrarlos.</p>}
    </section>
  )
}

function TemplatesPanel({
  canManage,
  csrfToken,
  onSessionExpired,
}: {
  canManage: boolean
  csrfToken: string
  onSessionExpired: () => void
}) {
  const [types, setTypes] = useState<EvaluationType[]>([])
  const [templates, setTemplates] = useState<EvaluationTemplate[]>([])
  const [selected, setSelected] = useState<EvaluationTemplate | null | undefined>(undefined)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      listEvaluationTypes(controller.signal),
      listEvaluationTemplates(controller.signal),
    ])
      .then(([nextTypes, nextTemplates]) => {
        setTypes(nextTypes)
        setTemplates(nextTemplates)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) {
            onSessionExpired()
          } else {
            setError(errorMessage(loadError))
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [revision, onSessionExpired])

  async function saveTemplate(draft: {
    evaluationTypeId: string
    name: string
    description: string | null
    isActive: boolean
    criteria: EvaluationCriterionDraft[]
  }) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await saveEvaluationTemplate(selected?.id ?? null, draft, csrfToken)
      setSelected(undefined)
      setRevision((value) => value + 1)
      setNotice(
        selected ? 'Se creó una nueva versión de la plantilla.' : 'La plantilla se creó con su primera versión.',
      )
    } catch (saveError) {
      if (saveError instanceof ApiError && saveError.status === 401) {
        onSessionExpired()
      } else {
        setError(errorMessage(saveError))
      }
    } finally {
      setBusy(false)
    }
  }

  if (selected !== undefined && canManage) {
    return (
      <section className="evaluation-panel" aria-labelledby="evaluation-template-editor-title">
        <TemplateEditor
          key={selected?.id ?? 'new-template'}
          template={selected}
          types={types}
          busy={busy}
          error={error}
          onCancel={() => {
            setSelected(undefined)
            setError('')
          }}
          onSave={saveTemplate}
        />
      </section>
    )
  }

  return (
    <section className="evaluation-panel" aria-labelledby="evaluation-templates-title">
      <div className="evaluation-panel-heading">
        <div>
          <p className="card-label">ESTRUCTURAS VERSIONADAS</p>
          <h2 id="evaluation-templates-title">Plantillas de evaluación</h2>
          <p>Editar una plantilla crea una nueva versión; las aplicaciones anteriores conservan su estructura original.</p>
        </div>
        {canManage && (
          <button
            className="button button-primary"
            disabled={!types.some((type) => type.isActive)}
            onClick={() => {
              setError('')
              setSelected(null)
            }}
            type="button"
          >
            Crear plantilla
          </button>
        )}
      </div>
      {notice && <p className="form-success" role="status">{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <p className="evaluation-empty" role="status">Cargando plantillas…</p>
      ) : templates.length === 0 ? (
        <div className="evaluation-empty-card">
          <h3>No hay plantillas</h3>
          <p>Crea un tipo y después define una plantilla con criterios configurables.</p>
        </div>
      ) : (
        <div className="evaluation-template-grid">
          {templates.map((template) => (
            <article className="evaluation-template-card" key={template.id}>
              <div className="evaluation-card-topline">
                <span>{template.evaluationTypeName}</span>
                <span className={`evaluation-status ${template.isActive ? 'is-active' : 'is-inactive'}`}>
                  {template.isActive ? 'Activa' : 'Inactiva'}
                </span>
              </div>
              <h3>{template.name}</h3>
              <p>{template.description || 'Sin descripción'}</p>
              <div className="evaluation-template-meta">
                <span>{template.criteria.length} criterios</span>
                <span>{template.versionNumber ? `Versión ${template.versionNumber}` : 'Sin versión'}</span>
                <span>{template.maxScore === null ? 'Sin puntuación total' : `Máximo ${template.maxScore}`}</span>
              </div>
              {canManage && (
                <button className="button button-secondary" onClick={() => setSelected(template)} type="button">
                  Editar y crear versión
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {!canManage && <p className="evaluation-permission-note">Tu rol permite consultar plantillas, pero no modificarlas.</p>}
    </section>
  )
}

function TemplateEditor({
  template,
  types,
  busy,
  error,
  onCancel,
  onSave,
}: {
  template: EvaluationTemplate | null
  types: EvaluationType[]
  busy: boolean
  error: string
  onCancel: () => void
  onSave: (draft: {
    evaluationTypeId: string
    name: string
    description: string | null
    isActive: boolean
    criteria: EvaluationCriterionDraft[]
  }) => void
}) {
  const activeTypes = types.filter((type) => type.isActive)
  const [typeId, setTypeId] = useState(template?.evaluationTypeId ?? activeTypes[0]?.id ?? '')
  const [name, setName] = useState(template?.name ?? '')
  const [description, setDescription] = useState(template?.description ?? '')
  const [isActive, setIsActive] = useState(template?.isActive ?? true)
  const [criteria, setCriteria] = useState<EvaluationCriterionDraft[]>(
    template?.criteria.map(({ position: _position, ...criterion }) => criterion) ?? [],
  )
  const [formError, setFormError] = useState('')

  function updateCriterion(
    index: number,
    update: (criterion: EvaluationCriterionDraft) => EvaluationCriterionDraft,
  ) {
    setCriteria((current) =>
      current.map((criterion, currentIndex) =>
        currentIndex === index ? update(criterion) : criterion,
      ),
    )
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (!typeId) {
      setFormError('Selecciona un tipo activo.')
      return
    }
    if (criteria.some((criterion) => !criterion.label.trim())) {
      setFormError('Completa el nombre de cada criterio.')
      return
    }
    onSave({
      evaluationTypeId: typeId,
      name,
      description: description || null,
      isActive,
      criteria,
    })
  }

  return (
    <>
      <div className="breadcrumb">
        <button className="breadcrumb-button" onClick={onCancel} type="button">Plantillas</button>
        <span aria-hidden="true">/</span>
        <strong>{template ? 'Nueva versión' : 'Nueva plantilla'}</strong>
      </div>
      <div className="evaluation-panel-heading">
        <div>
          <p className="card-label">PLANTILLA REUTILIZABLE</p>
          <h2 id="evaluation-template-editor-title">{template ? `Editar ${template.name}` : 'Crear plantilla'}</h2>
          <p>{template ? `La versión actual es ${template.versionNumber ?? 0}; guardar conserva su historial.` : 'Define los criterios y sus tipos de respuesta.'}</p>
        </div>
      </div>
      <form className="evaluation-editor-form" onSubmit={submit}>
        <div className="evaluation-form-grid">
          <label className="field">
            <span>Tipo *</span>
            <select onChange={(event) => setTypeId(event.target.value)} required value={typeId}>
              <option value="">Selecciona un tipo</option>
              {activeTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Nombre de plantilla *</span>
            <input maxLength={200} onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label className="field evaluation-wide-field">
            <span>Descripción</span>
            <textarea maxLength={2000} onChange={(event) => setDescription(event.target.value)} rows={2} value={description} />
          </label>
          <label className="evaluation-check">
            <input checked={isActive} onChange={(event) => setIsActive(event.target.checked)} type="checkbox" />
            <span>Plantilla activa</span>
          </label>
        </div>
        <div className="evaluation-criteria-heading">
          <div>
            <h3>Criterios</h3>
            <p>El orden mostrado se conserva en cada versión.</p>
          </div>
          <button
            className="button button-secondary"
            onClick={() => setCriteria((current) => [...current, createCriterion('text')])}
            type="button"
          >
            Añadir criterio
          </button>
        </div>
        {criteria.length === 0 && <p className="evaluation-empty">Añade al menos un criterio.</p>}
        <div className="evaluation-criteria-list">
          {criteria.map((criterion, index) => (
            <fieldset className="evaluation-criterion-editor" key={criterion.id}>
              <legend>Criterio {index + 1}</legend>
              <div className="evaluation-criterion-grid">
                <label className="field">
                  <span>Nombre *</span>
                  <input
                    maxLength={200}
                    onChange={(event) => updateCriterion(index, (current) => ({ ...current, label: event.target.value }))}
                    required
                    value={criterion.label}
                  />
                </label>
                <label className="field">
                  <span>Tipo de respuesta</span>
                  <select
                    onChange={(event) => {
                      const nextType = event.target.value as EvaluationCriterion['type']
                      updateCriterion(index, (current) => createCriterion(nextType, current))
                    }}
                    value={criterion.type}
                  >
                    <option value="number">Numérica</option>
                    <option value="boolean">Cumple / No cumple</option>
                    <option value="scale">Escala configurable</option>
                    <option value="text">Observación cualitativa</option>
                  </select>
                </label>
                <label className="field">
                  <span>Indicaciones</span>
                  <input
                    maxLength={1000}
                    onChange={(event) => updateCriterion(index, (current) => ({ ...current, instructions: event.target.value || null }))}
                    value={criterion.instructions ?? ''}
                  />
                </label>
                <label className="evaluation-check">
                  <input
                    checked={criterion.required}
                    onChange={(event) => updateCriterion(index, (current) => ({ ...current, required: event.target.checked }))}
                    type="checkbox"
                  />
                  <span>Obligatorio</span>
                </label>
              </div>
              {criterion.type === 'number' && (
                <label className="field evaluation-numeric-field">
                  <span>Puntuación máxima</span>
                  <input
                    min="0.01"
                    onChange={(event) => updateCriterion(index, (current) =>
                      current.type === 'number'
                        ? { ...current, maxScore: Number(event.target.value) || 0.01 }
                        : current,
                    )}
                    step="0.01"
                    type="number"
                    value={criterion.maxScore}
                  />
                </label>
              )}
              {criterion.type === 'scale' && (
                <ScaleEditor
                  criterion={criterion}
                  onChange={(next) => updateCriterion(index, () => next)}
                />
              )}
              <button
                className="text-link evaluation-remove-criterion"
                onClick={() => setCriteria((current) => current.filter((_, currentIndex) => currentIndex !== index))}
                type="button"
              >
                Quitar criterio
              </button>
            </fieldset>
          ))}
        </div>
        {(formError || error) && <p className="form-error" role="alert">{formError || error}</p>}
        <div className="evaluation-form-actions">
          <button className="button button-secondary" disabled={busy} onClick={onCancel} type="button">Cancelar</button>
          <button className="button button-primary" disabled={busy || activeTypes.length === 0} type="submit">
            {busy ? 'Guardando…' : template ? 'Guardar nueva versión' : 'Crear plantilla'}
          </button>
        </div>
      </form>
    </>
  )
}

function createCriterion(
  type: EvaluationCriterion['type'],
  previous?: EvaluationCriterionDraft,
): EvaluationCriterionDraft {
  const base = {
    id: previous?.id ?? newId(),
    label: previous?.label ?? '',
    required: previous?.required ?? true,
    instructions: previous?.instructions ?? null,
  }
  switch (type) {
    case 'number':
      return { ...base, type, maxScore: previous?.type === type ? previous.maxScore : 10 }
    case 'boolean':
      return { ...base, type }
    case 'scale':
      return {
        ...base,
        type,
        options: previous?.type === type
          ? previous.options
          : [
              { id: newId(), label: 'Inicial', score: null },
              { id: newId(), label: 'En proceso', score: null },
              { id: newId(), label: 'Logrado', score: null },
            ],
      }
    case 'text':
      return { ...base, type }
  }
}

function ScaleEditor({
  criterion,
  onChange,
}: {
  criterion: Extract<EvaluationCriterionDraft, { type: 'scale' }>
  onChange: (criterion: Extract<EvaluationCriterionDraft, { type: 'scale' }>) => void
}) {
  const hasScore = criterion.options[0]?.score !== null

  function updateOption(index: number, update: (option: EvaluationScaleOption) => EvaluationScaleOption) {
    onChange({
      ...criterion,
      options: criterion.options.map((option, optionIndex) =>
        optionIndex === index ? update(option) : option,
      ),
    })
  }

  return (
    <div className="evaluation-scale-editor">
      <div className="evaluation-scale-heading">
        <strong>Opciones de escala</strong>
        <label className="evaluation-check">
          <input
            checked={hasScore}
            onChange={(event) => onChange({
              ...criterion,
              options: criterion.options.map((option, index) => ({
                ...option,
                score: event.target.checked ? index : null,
              })),
            })}
            type="checkbox"
          />
          <span>Asignar puntuación</span>
        </label>
      </div>
      {criterion.options.map((option, index) => (
        <div className="evaluation-scale-option" key={option.id}>
          <label className="field">
            <span>Opción {index + 1}</span>
            <input
              maxLength={120}
              onChange={(event) => updateOption(index, (current) => ({ ...current, label: event.target.value }))}
              required
              value={option.label}
            />
          </label>
          {hasScore && (
            <label className="field evaluation-option-score">
              <span>Puntos</span>
              <input
                min="0"
                onChange={(event) => updateOption(index, (current) => ({ ...current, score: Number(event.target.value) || 0 }))}
                step="0.01"
                type="number"
                value={option.score ?? 0}
              />
            </label>
          )}
          {criterion.options.length > 2 && (
            <button
              className="text-link"
              onClick={() => onChange({
                ...criterion,
                options: criterion.options.filter((_, optionIndex) => optionIndex !== index),
              })}
              type="button"
            >
              Quitar
            </button>
          )}
        </div>
      ))}
      {criterion.options.length < 12 && (
        <button
          className="text-link"
          onClick={() => onChange({
            ...criterion,
            options: [
              ...criterion.options,
              { id: newId(), label: '', score: hasScore ? criterion.options.length : null },
            ],
          })}
          type="button"
        >
          Añadir opción
        </button>
      )}
    </div>
  )
}

function ApplicationsPanel({
  user,
  csrfToken,
  onSessionExpired,
}: {
  user: SessionUser
  csrfToken: string
  onSessionExpired: () => void
}) {
  const [screen, setScreen] = useState<ApplicationScreen>('list')
  const [templates, setTemplates] = useState<EvaluationTemplate[]>([])
  const [types, setTypes] = useState<EvaluationType[]>([])
  const [items, setItems] = useState<EvaluationApplicationSummary[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'open' | 'closed'>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [typeId, setTypeId] = useState('')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [total, setTotal] = useState(0)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      listEvaluationTypes(controller.signal),
      listEvaluationTemplates(controller.signal),
    ])
      .then(([nextTypes, nextTemplates]) => {
        setTypes(nextTypes)
        setTemplates(nextTemplates)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired()
          else setError(errorMessage(loadError))
        }
      })
    return () => controller.abort()
  }, [onSessionExpired])

  useEffect(() => {
    const controller = new AbortController()
    listEvaluationApplications(
      { search, status, dateFrom, dateTo, typeId, page, perPage: 20 },
      controller.signal,
    )
      .then((response) => {
        setItems(response.items)
        setPageCount(response.pagination.pageCount)
        setTotal(response.pagination.total)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired()
          else setError(errorMessage(loadError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [search, status, dateFrom, dateTo, typeId, page, revision, onSessionExpired])

  if (screen === 'create') {
    return (
      <ApplicationCreate
        templates={templates}
        csrfToken={csrfToken}
        onSessionExpired={onSessionExpired}
        onCancel={() => setScreen('list')}
        onCreated={(id) => {
          setScreen({ detailId: id })
          setRevision((value) => value + 1)
        }}
      />
    )
  }
  if (typeof screen === 'object') {
    return (
      <ApplicationDetails
        applicationId={screen.detailId}
        user={user}
        csrfToken={csrfToken}
        onSessionExpired={onSessionExpired}
        onBack={() => {
          setScreen('list')
          setRevision((value) => value + 1)
        }}
      />
    )
  }

  return (
    <section className="evaluation-panel" aria-labelledby="evaluation-applications-title">
      <div className="evaluation-panel-heading">
        <div>
          <p className="card-label">REGISTRO HISTÓRICO</p>
          <h2 id="evaluation-applications-title">Aplicaciones</h2>
          <p>Selecciona explícitamente participantes para cada aplicación.</p>
        </div>
        {user.permissions.includes('evaluations.create') && (
          <button className="button button-primary" onClick={() => setScreen('create')} type="button">
            Nueva aplicación
          </button>
        )}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="evaluation-filters">
        <label className="field evaluation-search-field">
          <span>Buscar aplicación</span>
          <input
            maxLength={100}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
              setLoading(true)
            }}
            placeholder="Título, plantilla o tipo"
            type="search"
            value={search}
          />
        </label>
        <label className="field">
          <span>Estado</span>
          <select           onChange={(event) => { setStatus(event.target.value as typeof status); setLoading(true) }} value={status}>
            <option value="all">Todos</option>
            <option value="open">Abiertas</option>
            <option value="closed">Cerradas</option>
          </select>
        </label>
        <label className="field">
          <span>Tipo</span>
          <select onChange={(event) => { setTypeId(event.target.value); setLoading(true) }} value={typeId}>
            <option value="">Todos los tipos</option>
            {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Desde</span>
          <input onChange={(event) => { setDateFrom(event.target.value); setPage(1); setLoading(true) }} type="date" value={dateFrom} />
        </label>
        <label className="field">
          <span>Hasta</span>
          <input onChange={(event) => { setDateTo(event.target.value); setPage(1); setLoading(true) }} type="date" value={dateTo} />
        </label>
      </div>
      <div className="evaluation-application-list">
        {loading && items.length === 0 ? (
          <p className="evaluation-empty" role="status">Cargando aplicaciones…</p>
        ) : !loading && items.length === 0 ? (
          <p className="evaluation-empty">No hay aplicaciones para los filtros seleccionados.</p>
        ) : items.map((item) => (
          <article className="evaluation-application-row" key={item.id}>
            <div className="evaluation-application-main">
              <div className="evaluation-card-topline">
                <span>{item.evaluationTypeName}</span>
                <span className={`evaluation-status ${item.status === 'open' ? 'is-active' : 'is-closed'}`}>
                  {item.status === 'open' ? 'Abierta' : 'Cerrada'}
                </span>
              </div>
              <h3>{item.title || item.templateName}</h3>
              <p>{item.templateName} · Versión {item.versionNumber} · {displayDate(item.applicationDate)}</p>
              <div className="evaluation-application-meta">
                <span>{item.participantCount} participantes</span>
                <span>{item.evaluatedCount} con captura</span>
                <span>
                  {item.maxScore === null
                    ? `${item.scoredCount} resultados numéricos disponibles`
                    : item.averageScore === null
                      ? 'Sin calificación total disponible'
                      : `Promedio ${item.averageScore.toFixed(2)} / ${item.maxScore}`}
                </span>
              </div>
            </div>
            <button className="button button-secondary" onClick={() => setScreen({ detailId: item.id })} type="button">
              Abrir detalle
            </button>
          </article>
        ))}
      </div>
      <div className="evaluation-pagination">
        <span>{total} aplicaciones · Página {page} de {pageCount}</span>
        <div>
          <button className="button button-secondary" disabled={page <= 1 || loading} onClick={() => { setPage((value) => value - 1); setLoading(true) }} type="button">Anterior</button>
          <button className="button button-secondary" disabled={page >= pageCount || loading} onClick={() => { setPage((value) => value + 1); setLoading(true) }} type="button">Siguiente</button>
        </div>
      </div>
    </section>
  )
}

function ApplicationCreate({
  templates,
  csrfToken,
  onSessionExpired,
  onCancel,
  onCreated,
}: {
  templates: EvaluationTemplate[]
  csrfToken: string
  onSessionExpired: () => void
  onCancel: () => void
  onCreated: (id: string) => void
}) {
  const availableTemplates = templates.filter(
    (template) => template.isActive && template.versionId !== null && template.criteria.length > 0,
  )
  const [templateId, setTemplateId] = useState(availableTemplates[0]?.id ?? '')
  const [applicationDate, setApplicationDate] = useState(localDate())
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [search, setSearch] = useState('')
  const [participants, setParticipants] = useState<Array<{ id: string; fullName: string }>>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [loadingParticipants, setLoadingParticipants] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    listActiveEvaluationMonaguillos(search, controller.signal)
      .then((items) => setParticipants(items))
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired()
          else setError(errorMessage(loadError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingParticipants(false)
      })
    return () => controller.abort()
  }, [search, onSessionExpired])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (selectedIds.length === 0) {
      setError('Selecciona al menos un participante; nadie se añade automáticamente.')
      return
    }
    setBusy(true)
    try {
      const id = await createEvaluationApplication(
        {
          templateId,
          applicationDate,
          title: title || null,
          notes: notes || null,
          participantIds: selectedIds,
        },
        csrfToken,
      )
      onCreated(id)
    } catch (saveError) {
      if (saveError instanceof ApiError && saveError.status === 401) onSessionExpired()
      else setError(errorMessage(saveError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="evaluation-panel" aria-labelledby="evaluation-create-title">
      <div className="breadcrumb">
        <button className="breadcrumb-button" onClick={onCancel} type="button">Aplicaciones</button>
        <span aria-hidden="true">/</span>
        <strong>Nueva aplicación</strong>
      </div>
      <div className="evaluation-panel-heading">
        <div>
          <p className="card-label">APLICACIÓN HISTÓRICA</p>
          <h2 id="evaluation-create-title">Crear aplicación</h2>
          <p>Se guardará una copia de la versión elegida y solo participarán las personas seleccionadas.</p>
        </div>
      </div>
      <form className="evaluation-editor-form" onSubmit={submit}>
        {availableTemplates.length === 0 && (
          <p className="form-error" role="alert">No hay plantillas activas con criterios. Configura primero una plantilla.</p>
        )}
        <div className="evaluation-form-grid">
          <label className="field">
            <span>Plantilla *</span>
            <select onChange={(event) => setTemplateId(event.target.value)} required value={templateId}>
              <option value="">Selecciona una plantilla</option>
              {availableTemplates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.evaluationTypeName} · {template.name} · v{template.versionNumber}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Fecha *</span>
            <input onChange={(event) => setApplicationDate(event.target.value)} required type="date" value={applicationDate} />
          </label>
          <label className="field">
            <span>Título opcional</span>
            <input maxLength={200} onChange={(event) => setTitle(event.target.value)} value={title} />
          </label>
          <label className="field evaluation-wide-field">
            <span>Observaciones generales</span>
            <textarea maxLength={4000} onChange={(event) => setNotes(event.target.value)} rows={3} value={notes} />
          </label>
        </div>
        <fieldset className="evaluation-participant-picker">
          <legend>Participantes *</legend>
          <p>La selección es explícita. Los integrantes que se incorporen después no se agregan automáticamente.</p>
          <label className="field">
            <span>Buscar monaguillo activo</span>
            <input maxLength={100} onChange={(event) => { setSearch(event.target.value); setLoadingParticipants(true) }} type="search" value={search} />
          </label>
          {loadingParticipants ? (
            <p role="status">Cargando expedientes…</p>
          ) : participants.length === 0 ? (
            <p className="evaluation-empty">No hay expedientes activos que coincidan.</p>
          ) : (
            <div className="evaluation-check-list">
              {participants.map((participant) => (
                <label className="evaluation-check" key={participant.id}>
                  <input
                    checked={selectedIds.includes(participant.id)}
                    onChange={(event) => setSelectedIds((current) =>
                      event.target.checked
                        ? [...current, participant.id]
                        : current.filter((id) => id !== participant.id),
                    )}
                    type="checkbox"
                  />
                  <span>{participant.fullName}</span>
                </label>
              ))}
            </div>
          )}
          <p className="evaluation-selected-count">{selectedIds.length} seleccionados</p>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="evaluation-form-actions">
          <button className="button button-secondary" disabled={busy} onClick={onCancel} type="button">Cancelar</button>
          <button className="button button-primary" disabled={busy || availableTemplates.length === 0} type="submit">
            {busy ? 'Creando…' : 'Crear aplicación'}
          </button>
        </div>
      </form>
    </section>
  )
}

function ApplicationDetails({
  applicationId,
  user,
  csrfToken,
  onSessionExpired,
  onBack,
}: {
  applicationId: string
  user: SessionUser
  csrfToken: string
  onSessionExpired: () => void
  onBack: () => void
}) {
  const [application, setApplication] = useState<EvaluationApplication | null>(null)
  const [participants, setParticipants] = useState<EvaluationParticipant[]>([])
  const [eligible, setEligible] = useState<Array<{ id: string; fullName: string }>>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [editingMetadata, setEditingMetadata] = useState(false)

  const canUpdate = user.permissions.includes('evaluations.update')
  const canRecord = user.permissions.includes('evaluations.record_results')
  const canClose = user.permissions.includes('evaluations.close')
  const canReadObservations = user.permissions.includes('evaluations.read_observations')
  const canAddParticipants = user.permissions.includes('monaguillos.read')

  useEffect(() => {
    const controller = new AbortController()
    getEvaluationApplication(applicationId, controller.signal)
      .then((response) => {
        setApplication(response.application)
        setParticipants(response.participants)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired()
          else setError(errorMessage(loadError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [applicationId, revision, onSessionExpired])

  useEffect(() => {
    if (!application || application.status !== 'open' || !canAddParticipants) return
    const controller = new AbortController()
    listEligibleEvaluationParticipants(applicationId, controller.signal)
      .then(setEligible)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(loadError))
      })
    return () => controller.abort()
  }, [application, applicationId, revision, canAddParticipants])

  async function reload() {
    setLoading(true)
    setError('')
    setRevision((value) => value + 1)
  }

  async function changeStatus(status: 'open' | 'closed') {
    if (!application) return
    const action = status === 'closed' ? 'cerrar' : 'reabrir'
    if (!window.confirm(`¿Confirmas que deseas ${action} esta aplicación?`)) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await setEvaluationApplicationStatus(application.id, status, csrfToken)
      setNotice(status === 'closed' ? 'La aplicación quedó cerrada.' : 'La aplicación fue reabierta.')
      await reload()
    } catch (statusError) {
      if (statusError instanceof ApiError && statusError.status === 401) onSessionExpired()
      else setError(errorMessage(statusError))
    } finally {
      setBusy(false)
    }
  }

  async function addParticipant(monaguilloId: string) {
    if (!application) return
    setBusy(true)
    setError('')
    try {
      await addEvaluationParticipant(application.id, monaguilloId, csrfToken)
      setNotice('Participante agregado explícitamente.')
      await reload()
    } catch (addError) {
      if (addError instanceof ApiError && addError.status === 401) onSessionExpired()
      else setError(errorMessage(addError))
    } finally {
      setBusy(false)
    }
  }

  async function saveMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!application) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await updateEvaluationApplication(
        application.id,
        {
          applicationDate: String(data.get('applicationDate') ?? ''),
          title: String(data.get('title') ?? '') || null,
          notes: String(data.get('notes') ?? '') || null,
        },
        csrfToken,
      )
      setEditingMetadata(false)
      setNotice('La información de la aplicación se guardó.')
      await reload()
    } catch (updateError) {
      if (updateError instanceof ApiError && updateError.status === 401) onSessionExpired()
      else setError(errorMessage(updateError))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <p className="evaluation-empty" role="status">Cargando aplicación…</p>
  if (!application) {
    return (
      <section className="evaluation-panel">
        <button className="breadcrumb-button" onClick={onBack} type="button">Volver a aplicaciones</button>
        <p className="form-error" role="alert">{error || 'No se encontró la aplicación.'}</p>
      </section>
    )
  }
  const isOpen = application.status === 'open'

  return (
    <section className="evaluation-panel" aria-labelledby="evaluation-detail-title">
      <div className="breadcrumb">
        <button className="breadcrumb-button" onClick={onBack} type="button">Aplicaciones</button>
        <span aria-hidden="true">/</span>
        <strong>Detalle</strong>
      </div>
      <div className="evaluation-panel-heading">
        <div>
          <p className="card-label">{application.evaluationTypeName.toLocaleUpperCase('es-MX')}</p>
          <h2 id="evaluation-detail-title">{application.title || application.templateName}</h2>
          <p>{application.templateName} · Versión {application.versionNumber} · {displayDate(application.applicationDate)}</p>
        </div>
        <span className={`evaluation-status ${isOpen ? 'is-active' : 'is-closed'}`}>
          {isOpen ? 'Abierta' : 'Cerrada'}
        </span>
      </div>
      {notice && <p className="form-success" role="status">{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {application.notes && <p className="evaluation-general-notes">{application.notes}</p>}
      <div className="evaluation-detail-actions">
        <span>{application.criteria.length} criterios · {participants.length} participantes</span>
        <div>
          {canUpdate && isOpen && (
            <button className="button button-secondary" onClick={() => setEditingMetadata((value) => !value)} type="button">
              {editingMetadata ? 'Cancelar edición' : 'Editar aplicación'}
            </button>
          )}
          {canClose && (
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={() => void changeStatus(isOpen ? 'closed' : 'open')}
              type="button"
            >
              {isOpen ? 'Cerrar aplicación' : 'Reabrir aplicación'}
            </button>
          )}
        </div>
      </div>
      {editingMetadata && (
        <form className="evaluation-metadata-form" onSubmit={(event) => void saveMetadata(event)}>
          <label className="field">
            <span>Fecha</span>
            <input defaultValue={application.applicationDate} name="applicationDate" required type="date" />
          </label>
          <label className="field">
            <span>Título</span>
            <input defaultValue={application.title} maxLength={200} name="title" />
          </label>
          <label className="field evaluation-wide-field">
            <span>Observaciones generales</span>
            <textarea defaultValue={application.notes ?? ''} maxLength={4000} name="notes" rows={3} />
          </label>
          <button className="button button-primary" disabled={busy} type="submit">Guardar cambios</button>
        </form>
      )}
      {isOpen && canUpdate && eligible.length > 0 && (
        <details className="evaluation-add-participant">
          <summary>Agregar un participante explícitamente</summary>
          <ul>
            {eligible.map((person) => (
              <li key={person.id}>
                <span>{person.fullName}</span>
                <button className="text-link" disabled={busy} onClick={() => void addParticipant(person.id)} type="button">
                  Agregar
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="evaluation-result-list">
        {participants.map((participant) => (
          <ParticipantResultEditor
            application={application}
            canReadObservations={canReadObservations}
            canRecord={canRecord}
            csrfToken={csrfToken}
            key={`${participant.resultId}-${revision}`}
            onSessionExpired={onSessionExpired}
            onSaved={() => {
              setNotice(`Se guardó el resultado de ${participant.fullName}.`)
              setRevision((value) => value + 1)
            }}
            participant={participant}
          />
        ))}
      </div>
      {participants.length === 0 && <p className="evaluation-empty">No hay participantes inscritos.</p>}
      {!isOpen && <p className="evaluation-permission-note">La aplicación está cerrada; solo una persona con permiso puede reabrirla.</p>}
    </section>
  )
}

function ParticipantResultEditor({
  application,
  participant,
  canRecord,
  canReadObservations,
  csrfToken,
  onSessionExpired,
  onSaved,
}: {
  application: EvaluationApplication
  participant: EvaluationParticipant
  canRecord: boolean
  canReadObservations: boolean
  csrfToken: string
  onSessionExpired: () => void
  onSaved: () => void
}) {
  const [answers, setAnswers] = useState<Record<string, string | number | boolean>>(
    participant.result.answers,
  )
  const [observation, setObservation] = useState(participant.result.observation ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canEdit = application.status === 'open' && canRecord

  function answerValue(criterion: EvaluationCriterion): string {
    const value = answers[criterion.id]
    return typeof value === 'string' || typeof value === 'number'
      ? String(value)
      : ''
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const submittedAnswers: Record<string, string | number | boolean | null> = {}
    for (const criterion of application.criteria) {
      if (criterion.type === 'text' && !canReadObservations) continue
      const value = answers[criterion.id]
      if (value === undefined || value === '') submittedAnswers[criterion.id] = null
      else submittedAnswers[criterion.id] = value
    }
    try {
      await saveEvaluationResult(
        application.id,
        participant.monaguilloId,
        {
          answers: submittedAnswers,
          ...(canReadObservations ? { observation: observation || null } : {}),
        },
        csrfToken,
      )
      onSaved()
    } catch (saveError) {
      if (saveError instanceof ApiError && saveError.status === 401) onSessionExpired()
      else setError(errorMessage(saveError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="evaluation-participant-card">
      <div className="evaluation-participant-heading">
        <div>
          <h3>{participant.fullName}</h3>
          <p>
            {participant.result.requiredComplete
              ? 'Criterios obligatorios completos'
              : `${participant.result.answeredCount} de ${participant.result.criteriaCount} respuestas`}
            {participant.result.evaluatedAt ? ` · Guardado ${displayDate(participant.result.evaluatedAt.slice(0, 10))}` : ' · Sin captura'}
          </p>
        </div>
        <strong className="evaluation-score">
          {application.maxScore === null
            ? 'Sin total numérico'
            : participant.result.score === null
              ? 'Total no disponible'
              : `${participant.result.score} / ${application.maxScore}`}
        </strong>
      </div>
      <form onSubmit={(event) => void submit(event)}>
        <div className="evaluation-answer-grid">
          {application.criteria.map((criterion) => (
            <label className="field evaluation-answer-field" key={criterion.id}>
              <span>
                {criterion.label}{criterion.required ? ' *' : ''}
                {criterion.instructions && <small>{criterion.instructions}</small>}
              </span>
              {criterion.type === 'number' ? (
                <input
                  disabled={!canEdit}
                  max={criterion.maxScore}
                  min="0"
                  onChange={(event) => setAnswers((current) => ({
                    ...current,
                    [criterion.id]: event.target.value === '' ? '' : Number(event.target.value),
                  }))}
                  step="0.01"
                  type="number"
                  value={answerValue(criterion)}
                />
              ) : criterion.type === 'boolean' ? (
                <select
                  disabled={!canEdit}
                  onChange={(event) => setAnswers((current) => ({
                    ...current,
                    [criterion.id]: event.target.value === '' ? '' : event.target.value === 'true',
                  }))}
                  value={typeof answers[criterion.id] === 'boolean' ? String(answers[criterion.id]) : ''}
                >
                  <option value="">Sin respuesta</option>
                  <option value="true">Cumple</option>
                  <option value="false">No cumple</option>
                </select>
              ) : criterion.type === 'scale' ? (
                <select
                  disabled={!canEdit}
                  onChange={(event) => setAnswers((current) => ({ ...current, [criterion.id]: event.target.value }))}
                  value={typeof answers[criterion.id] === 'string' ? answers[criterion.id] as string : ''}
                >
                  <option value="">Sin respuesta</option>
                  {criterion.options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}{option.score === null ? '' : ` · ${option.score} puntos`}
                    </option>
                  ))}
                </select>
              ) : canReadObservations ? (
                <textarea
                  disabled={!canEdit}
                  maxLength={5000}
                  onChange={(event) => setAnswers((current) => ({ ...current, [criterion.id]: event.target.value }))}
                  rows={3}
                  value={typeof answers[criterion.id] === 'string' ? answers[criterion.id] as string : ''}
                />
              ) : (
                <span className="evaluation-restricted-answer">Respuesta cualitativa restringida.</span>
              )}
            </label>
          ))}
        </div>
        {canReadObservations && (
          <label className="field evaluation-individual-observation">
            <span>Observación individual (acceso restringido)</span>
            <textarea
              disabled={!canEdit}
              maxLength={2000}
              onChange={(event) => setObservation(event.target.value)}
              rows={2}
              value={observation}
            />
          </label>
        )}
        {participant.result.evaluatedByName && (
          <p className="evaluation-capture-meta">
            Capturó {participant.result.evaluatedByName}
          </p>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {canEdit && (
          <button className="button button-primary evaluation-save-result" disabled={busy} type="submit">
            {busy ? 'Guardando…' : 'Guardar resultado'}
          </button>
        )}
      </form>
    </article>
  )
}

function StatisticsPanel({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statistics, setStatistics] = useState<EvaluationStatistics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getEvaluationStatistics(dateFrom, dateTo, controller.signal)
      .then(setStatistics)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired()
          else setError(errorMessage(loadError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [dateFrom, dateTo, revision, onSessionExpired])

  return (
    <section className="evaluation-panel" aria-labelledby="evaluation-statistics-title">
      <div className="evaluation-panel-heading">
        <div>
          <p className="card-label">DATOS REALES</p>
          <h2 id="evaluation-statistics-title">Estadísticas</h2>
          <p>Los promedios se agrupan por la misma versión de plantilla y no mezclan escalas incompatibles.</p>
        </div>
      </div>
      <div className="evaluation-date-filters">
        <label className="field">
          <span>Desde</span>
          <input onChange={(event) => setDateFrom(event.target.value)} type="date" value={dateFrom} />
        </label>
        <label className="field">
          <span>Hasta</span>
          <input onChange={(event) => setDateTo(event.target.value)} type="date" value={dateTo} />
        </label>
        <button className="button button-secondary" onClick={() => setRevision((value) => value + 1)} type="button">Actualizar</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <p className="evaluation-empty" role="status">Calculando…</p>
      ) : statistics && (
        <>
          <div className="evaluation-stat-cards">
            <article><span>Aplicaciones realizadas</span><strong>{statistics.totalApplications}</strong></article>
            <article><span>Resultados con puntuación</span><strong>{statistics.totalScoredResults}</strong></article>
          </div>
          {statistics.versions.length === 0 ? (
            <p className="evaluation-empty">No hay datos para el periodo seleccionado.</p>
          ) : (
            <div className="evaluation-list-card">
              <h3>Resultados por versión</h3>
              <ul className="evaluation-catalog-list">
                {statistics.versions.map((item) => (
                  <li key={item.templateVersionId}>
                    <div>
                      <strong>{item.templateName} · v{item.versionNumber}</strong>
                      <span>{item.evaluationTypeName} · {item.applications} aplicaciones · {item.scoredResults} puntuaciones</span>
                    </div>
                    <strong>
                      {item.averageScore === null || item.maxScore === null
                        ? 'Sin datos suficientes'
                        : `${item.averageScore.toFixed(2)} / ${item.maxScore}`}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {statistics.trend.length > 0 && (
            <div className="evaluation-list-card">
              <h3>Evolución por periodo y versión</h3>
              <ul className="evaluation-trend-list">
                {statistics.trend.map((item) => (
                  <li key={`${item.templateVersionId}-${item.date}`}>
                    <span>{displayDate(item.date)}</span>
                    <strong>{item.templateName} · v{item.versionNumber}</strong>
                    <span>{item.averageScore.toFixed(2)} promedio · {item.scoredResults} resultados</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  )
}
