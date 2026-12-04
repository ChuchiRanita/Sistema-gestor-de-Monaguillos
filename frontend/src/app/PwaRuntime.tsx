import { useEffect, useRef, useState } from 'react'
import './PwaRuntime.css'

export default function PwaRuntime() {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [registrationFailed, setRegistrationFailed] = useState(false)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const reloadAfterUpdateRef = useRef(false)

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
      return
    }

    let active = true
    let registration: ServiceWorkerRegistration | null = null

    function showWaitingUpdate() {
      if (registration?.waiting) {
        setUpdateAvailable(true)
      }
    }

    function onControllerChange() {
      if (reloadAfterUpdateRef.current) {
        window.location.reload()
      }
    }

    function checkForUpdate() {
      if (document.visibilityState === 'visible') {
        showWaitingUpdate()
        void registration?.update().catch((error: unknown) => {
          console.error('No se pudo comprobar si hay una actualización PWA.', error)
        })
      }
    }

    navigator.serviceWorker.addEventListener(
      'controllerchange',
      onControllerChange,
    )
    window.addEventListener('focus', checkForUpdate)

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((serviceWorkerRegistration) => {
        if (!active) {
          return
        }

        registration = serviceWorkerRegistration
        registrationRef.current = serviceWorkerRegistration
        showWaitingUpdate()

        serviceWorkerRegistration.addEventListener('updatefound', () => {
          const installing = serviceWorkerRegistration.installing
          installing?.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              setUpdateAvailable(true)
            }
          })
        })
      })
      .catch((error: unknown) => {
        if (active) {
          console.error('No se pudo registrar la aplicación instalable.', error)
          setRegistrationFailed(true)
        }
      })

    return () => {
      active = false
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onControllerChange,
      )
      window.removeEventListener('focus', checkForUpdate)
    }
  }, [])

  function applyUpdate() {
    const waitingWorker = registrationRef.current?.waiting
    if (
      !waitingWorker ||
      !window.confirm(
        'La aplicación se recargará para instalar la actualización. Guarda cualquier cambio pendiente antes de continuar.',
      )
    ) {
      return
    }

    reloadAfterUpdateRef.current = true
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  }

  if (registrationFailed) {
    return (
      <aside className="pwa-notice pwa-notice-warning" role="status">
        No se pudo habilitar la instalación ni el inicio sin conexión. La
        aplicación sigue disponible con conexión.
      </aside>
    )
  }

  if (!updateAvailable) {
    return null
  }

  return (
    <aside className="pwa-notice" aria-live="polite">
      <span>
        Hay una actualización disponible. Guarda los cambios antes de
        actualizar.
      </span>
      <button className="button button-primary" onClick={applyUpdate} type="button">
        Actualizar ahora
      </button>
      <button
        className="button button-quiet"
        onClick={() => setUpdateAvailable(false)}
        type="button"
      >
        Ahora no
      </button>
    </aside>
  )
}
