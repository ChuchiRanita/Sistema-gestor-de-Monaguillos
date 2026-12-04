import { useEffect, useState } from 'react'
import {
  ApiError,
  createBackup,
  deleteBackup,
  getBackupDownloadUrl,
  listBackups,
  recordManualBackupRestore,
} from '../../services/api'
import type { BackupMetadata } from '../../services/api'

function messageOf(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'No se pudo completar la operación. Verifica tu conexión e inténtalo de nuevo.'
}

function formatBytes(bytes: number | null): string {
  if (bytes === null) return 'No disponible'
  if (bytes < 1024) return `${bytes} bytes`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(value)} ${units[unitIndex]}`
}

function formatDate(value: string | null): string {
  if (!value) return 'Fecha no disponible'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible'
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export default function BackupManagement({
  csrfToken,
  onSessionExpired,
}: {
  csrfToken: string
  onSessionExpired: () => void
}) {
  const [backups, setBackups] = useState<BackupMetadata[]>([])
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [recordingRestoreId, setRecordingRestoreId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    listBackups(controller.signal)
      .then((items) => {
        setBackups(items)
        setError('')
      })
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
  }, [onSessionExpired, revision])

  async function handleCreate() {
    setWorking(true)
    setError('')
    setNotice('')
    try {
      const backup = await createBackup(csrfToken)
      setBackups((current) => [
        backup,
        ...current.filter((item) => item.id !== backup.id),
      ])
      setNotice('El respaldo se creó y pasó la verificación de integridad.')
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        onSessionExpired()
        return
      }
      setError(messageOf(requestError))
    } finally {
      setWorking(false)
    }
  }

  async function handleDelete(backup: BackupMetadata) {
    const confirmation = window.confirm(
      '¿Eliminar este respaldo del almacenamiento privado? Esta acción no se puede deshacer.',
    )
    if (!confirmation) return

    setWorking(true)
    setDeletingId(backup.id)
    setError('')
    setNotice('')
    try {
      await deleteBackup(backup.id, csrfToken)
      setBackups((current) => current.filter((item) => item.id !== backup.id))
      setNotice('El respaldo se eliminó correctamente.')
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        onSessionExpired()
        return
      }
      setError(messageOf(requestError))
    } finally {
      setWorking(false)
      setDeletingId('')
    }
  }

  async function handleRecordRestore(backup: BackupMetadata) {
    const confirmation = window.confirm(
      'Confirma únicamente si ya restauraste la base de datos y las fotografías y comprobaste que la aplicación funciona. Esta acción solo registra tu confirmación; no ejecuta ni verifica la restauración.',
    )
    if (!confirmation) return

    setWorking(true)
    setRecordingRestoreId(backup.id)
    setError('')
    setNotice('')
    try {
      await recordManualBackupRestore(backup.id, csrfToken)
      setNotice(
        'Se registró tu confirmación. La aplicación no verificó la restauración manual.',
      )
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        onSessionExpired()
        return
      }
      setError(messageOf(requestError))
    } finally {
      setWorking(false)
      setRecordingRestoreId('')
    }
  }

  return (
    <section className="settings-section backup-section" aria-labelledby="backup-title">
      <div className="settings-section-heading">
        <div>
          <p className="card-label">RESPALDOS</p>
          <h2 id="backup-title">Copias de seguridad</h2>
          <p>Guarda una copia de la base de datos y de las fotografías privadas.</p>
        </div>
      </div>

      <div className="backup-warning" role="note">
        El archivo contiene datos privados y hashes de contraseña (no contraseñas en texto claro).
        Guárdalo solo en un lugar protegido y no lo compartas.
      </div>
      <p className="settings-help">
        Se guarda fuera del directorio público del servidor. No se eliminan copias automáticamente.
        La creación puede tardar; no cierres esta página mientras termina.
      </p>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="settings-notice" role="status">{notice}</p>}

      <div className="backup-actions">
        <button
          className="button button-primary"
          disabled={working || loading}
          onClick={handleCreate}
          type="button"
        >
          {working && !deletingId ? 'Creando respaldo…' : 'Crear respaldo'}
        </button>
        <button
          className="button button-secondary"
          disabled={working}
          onClick={() => setRevision((value) => value + 1)}
          type="button"
        >
          Actualizar lista
        </button>
      </div>

      <h3 className="backup-list-title">Respaldos guardados</h3>
      {loading ? (
        <p className="settings-help" role="status">Cargando la lista de respaldos…</p>
      ) : backups.length === 0 ? (
        <p className="settings-help">Todavía no hay respaldos guardados.</p>
      ) : (
        <ul className="backup-list">
          {backups.map((backup) => (
            <li className="backup-card" key={backup.id}>
              <div className="backup-card-heading">
                <div>
                  <h3>{formatDate(backup.createdAt)}</h3>
                  <code title={backup.id}>{backup.id}</code>
                </div>
                <span
                  className={`backup-state ${backup.validationStatus === 'valid' ? 'is-valid' : 'is-invalid'}`}
                >
                  {backup.validationStatus === 'valid'
                    ? 'Verificado al crearse'
                    : 'No válido'}
                </span>
              </div>

              <dl className="backup-details">
                <div><dt>Tamaño</dt><dd>{formatBytes(backup.sizeBytes)}</dd></div>
                <div><dt>Tablas</dt><dd>{backup.tableCount ?? '—'}</dd></div>
                <div><dt>Fotografías</dt><dd>{backup.photoCount ?? '—'}</dd></div>
                <div>
                  <dt>Última migración</dt>
                  <dd>{backup.schemaMigration ?? 'No disponible'}</dd>
                </div>
              </dl>

              {backup.sha256 && (
                <details className="backup-hash">
                  <summary>Ver código de integridad SHA-256</summary>
                  <code>{backup.sha256}</code>
                </details>
              )}

              <div className="backup-card-actions">
                {backup.validationStatus === 'valid' && (
                  <>
                    <a
                      className="button button-secondary"
                      href={getBackupDownloadUrl(backup.id)}
                      rel="noreferrer"
                      target="_blank"
                    >
                      Descargar respaldo
                    </a>
                    <button
                      className="button button-secondary"
                      disabled={working}
                      onClick={() => handleRecordRestore(backup)}
                      type="button"
                    >
                      {recordingRestoreId === backup.id
                        ? 'Registrando…'
                        : 'Registrar restauración manual'}
                    </button>
                  </>
                )}
                <button
                  className="button button-danger"
                  disabled={working}
                  onClick={() => handleDelete(backup)}
                  type="button"
                >
                  {deletingId === backup.id ? 'Eliminando…' : 'Eliminar'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <details className="backup-restore-help">
        <summary>Instrucciones para restaurar</summary>
        <ol>
          <li>Detén temporalmente el uso de la aplicación y conserva una copia del estado actual.</li>
          <li>Descarga el archivo y comprueba su código SHA-256 antes de extraerlo.</li>
          <li>Extrae el archivo en un equipo protegido; contiene <code>database.sql</code>, fotografías y migraciones.</li>
          <li>Con el panel de base de datos del hosting, importa <code>database.sql</code> en una base vacía compatible.</li>
          <li>Con el administrador de archivos del hosting, coloca las fotografías UUID en el almacenamiento privado configurado.</li>
          <li>Verifica la versión de la aplicación, los expedientes y sus fotografías antes de reabrir el sistema.</li>
        </ol>
        <p>
          La aplicación no restaura automáticamente. Si no tienes acceso a la base o al almacenamiento privado,
          detente y solicita ayuda al responsable técnico; no importes el respaldo sobre la base activa.
        </p>
      </details>
    </section>
  )
}
