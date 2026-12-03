import { useEffect, useState } from 'react'
import { ApiError, getCelebrationHistory, listCelebrationTypes } from '../../services/api'
import type {
  CelebrationCatalogItem,
  CelebrationHistoryItem,
} from '../../services/api'
import './CelebrationHistory.css'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function dateLabel(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(date)
}

function statusLabel(status: CelebrationHistoryItem['status']): string {
  switch (status) {
    case 'scheduled':
      return 'Programada'
    case 'completed':
      return 'Completada'
    case 'cancelled':
      return 'Cancelada'
  }
}

export default function CelebrationHistory({
  monaguilloId,
  onSessionExpired,
}: {
  monaguilloId: string
  onSessionExpired: () => void
}) {
  const [types, setTypes] = useState<CelebrationCatalogItem[]>([])
  const [items, setItems] = useState<CelebrationHistoryItem[]>([])
  const [typeId, setTypeId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    listCelebrationTypes(controller.signal)
      .then(setTypes)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired()
          else setError(messageOf(loadError))
        }
      })
    return () => controller.abort()
  }, [onSessionExpired])

  useEffect(() => {
    const controller = new AbortController()
    getCelebrationHistory(
      monaguilloId,
      { dateFrom, dateTo, typeId, page, perPage: 10 },
      controller.signal,
    )
      .then((response) => {
        setItems(response.items)
        setPageCount(response.pagination.pageCount)
        setTotal(response.pagination.total)
        setError('')
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          if (loadError instanceof ApiError && loadError.status === 401) onSessionExpired()
          else setError(messageOf(loadError))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [monaguilloId, dateFrom, dateTo, typeId, page, onSessionExpired])

  return (
    <section className="celebration-history" aria-labelledby="celebration-history-title">
      <header className="celebration-history-heading">
        <div>
          <p className="card-label">HISTORIAL</p>
          <h2 id="celebration-history-title">Celebraciones</h2>
          <p>Asignaciones conservadas en el historial del expediente.</p>
        </div>
        <div className="celebration-history-filters">
          <label className="field">
            <span>Tipo</span>
            <select onChange={(event) => { setLoading(true); setTypeId(event.target.value); setPage(1) }} value={typeId}>
              <option value="">Todos los tipos</option>
              {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Desde</span>
            <input onChange={(event) => { setLoading(true); setDateFrom(event.target.value); setPage(1) }} type="date" value={dateFrom} />
          </label>
          <label className="field">
            <span>Hasta</span>
            <input onChange={(event) => { setLoading(true); setDateTo(event.target.value); setPage(1) }} type="date" value={dateTo} />
          </label>
        </div>
      </header>
      {error && <p className="celebration-history-error" role="alert">{error}</p>}
      {loading ? (
        <p className="celebration-history-empty" role="status">Cargando historial…</p>
      ) : items.length === 0 ? (
        <p className="celebration-history-empty">No hay asignaciones para el periodo seleccionado.</p>
      ) : (
        <>
          <div className="celebration-history-list">
            {items.map((item, index) => (
              <article className="celebration-history-item" key={`${item.celebrationId}-${item.roleName}-${item.assignmentType}-${index}`}>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.typeName} · {dateLabel(item.eventDate)}</span>
                </div>
                <div className="celebration-history-role">
                  <strong>{item.roleName}</strong>
                  <span>{item.assignmentType === 'titular' ? 'Titular' : 'Suplente'} · Puesto {item.positionNumber}</span>
                </div>
                <span className={`celebration-history-status is-${item.status}`}>{statusLabel(item.status)}</span>
              </article>
            ))}
          </div>
          <div className="celebration-history-pagination">
            <span>{total} asignaciones</span>
            <button className="button button-secondary" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1) }} type="button">Anterior</button>
            <span>{page} / {pageCount}</span>
            <button className="button button-secondary" disabled={page >= pageCount} onClick={() => { setLoading(true); setPage((value) => value + 1) }} type="button">Siguiente</button>
          </div>
        </>
      )}
    </section>
  )
}
