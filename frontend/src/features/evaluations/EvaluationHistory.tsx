import { useEffect, useState } from 'react'
import {
  ApiError,
  getEvaluationHistory,
  listEvaluationTypes,
} from '../../services/api'
import type {
  EvaluationCriterion,
  EvaluationHistoryItem,
  EvaluationType,
} from '../../services/api'
import './EvaluationHistory.css'

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(date)
}

function answerLabel(criterion: EvaluationCriterion, item: EvaluationHistoryItem): string {
  const value = item.result.answers[criterion.id]
  if (value === undefined) {
    return criterion.type === 'text' ? 'Respuesta cualitativa restringida o sin captura.' : 'Sin respuesta'
  }
  if (criterion.type === 'boolean') return value ? 'Cumple' : 'No cumple'
  if (criterion.type === 'scale') {
    const option = criterion.options.find((candidate) => candidate.id === value)
    return option ? `${option.label}${option.score === null ? '' : ` (${option.score})`}` : 'Opción no disponible'
  }
  return String(value)
}

export default function EvaluationHistory({
  monaguilloId,
  canReadObservations,
  onSessionExpired,
}: {
  monaguilloId: string
  canReadObservations: boolean
  onSessionExpired: () => void
}) {
  const [types, setTypes] = useState<EvaluationType[]>([])
  const [items, setItems] = useState<EvaluationHistoryItem[]>([])
  const [typeId, setTypeId] = useState('')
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
    listEvaluationTypes(controller.signal)
      .then(setTypes)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired()
          else setError(message(loadError))
        }
      })
    return () => controller.abort()
  }, [onSessionExpired])

  useEffect(() => {
    const controller = new AbortController()
    getEvaluationHistory(
      monaguilloId,
      { dateFrom, dateTo, typeId, page, perPage: 10 },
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
          else setError(message(loadError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [monaguilloId, dateFrom, dateTo, typeId, page, revision, onSessionExpired])

  return (
    <section className="evaluation-history" aria-labelledby="evaluation-history-title">
      <header className="evaluation-history-heading">
        <div>
          <p className="card-label">HISTORIAL</p>
          <h2 id="evaluation-history-title">Evaluaciones</h2>
          <p>Resultados y criterios guardados con la versión aplicada en cada fecha.</p>
        </div>
        <div className="evaluation-history-filters">
          <label className="field">
            <span>Tipo</span>
            <select
              onChange={(event) => {
                setTypeId(event.target.value)
                setPage(1)
                setLoading(true)
              }}
              value={typeId}
            >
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
      </header>

      {error && (
        <div className="evaluation-history-error" role="alert">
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
        <p className="evaluation-history-empty" role="status">Cargando historial…</p>
      ) : !error && items.length === 0 ? (
        <p className="evaluation-history-empty">No hay evaluaciones para el periodo seleccionado.</p>
      ) : (
        <>
          <div className="evaluation-history-list">
            {items.map((item) => (
              <details className="evaluation-history-item" key={item.applicationId}>
                <summary>
                  <span>
                    <strong>{item.title || item.templateName}</strong>
                    <small>{item.evaluationTypeName} · {item.templateName} v{item.versionNumber} · {formatDate(item.applicationDate)}</small>
                  </span>
                  <span className="evaluation-history-score">
                    {item.maxScore === null
                      ? 'Sin puntuación total'
                      : item.result.score === null
                        ? 'Total no disponible'
                        : `${item.result.score} / ${item.maxScore}`}
                  </span>
                </summary>
                <div className="evaluation-history-detail">
                  <p>
                    {item.result.requiredComplete
                      ? 'Criterios obligatorios completos.'
                      : `${item.result.answeredCount} de ${item.result.criteriaCount} respuestas registradas.`}
                    {item.result.evaluatedByName ? ` Capturó ${item.result.evaluatedByName}.` : ''}
                  </p>
                  <dl>
                    {item.criteria.map((criterion) => (
                      <div key={criterion.id}>
                        <dt>{criterion.label}</dt>
                        <dd>{answerLabel(criterion, item)}</dd>
                      </div>
                    ))}
                  </dl>
                  {canReadObservations && item.result.observation && (
                    <p className="evaluation-history-observation">
                      <strong>Observación individual:</strong> {item.result.observation}
                    </p>
                  )}
                  {item.status === 'closed' && <span className="evaluation-history-closed">Aplicación cerrada</span>}
                </div>
              </details>
            ))}
          </div>
          <div className="evaluation-history-pagination">
            <span>{total} registros</span>
            <button
              className="button button-secondary"
              disabled={page <= 1}
              onClick={() => { setPage((value) => value - 1); setLoading(true) }}
              type="button"
            >
              Anterior
            </button>
            <span>{page} / {pageCount}</span>
            <button
              className="button button-secondary"
              disabled={page >= pageCount}
              onClick={() => { setPage((value) => value + 1); setLoading(true) }}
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
