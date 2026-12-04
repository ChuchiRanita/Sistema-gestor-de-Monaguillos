const CACHE_PREFIX = 'monaguillos-pwa-'
const BUILD_ID = '__PWA_BUILD_ID__'
const SHELL_CACHE = `${CACHE_PREFIX}${BUILD_ID}-shell`
const ASSET_CACHE = `${CACHE_PREFIX}${BUILD_ID}-assets`
const APP_SHELL_URL = new URL('./', self.registration.scope).href

function isApiRequest(url, request) {
  const path = url.pathname
  const acceptsJson = (request.headers.get('accept') || '')
    .toLowerCase()
    .includes('application/json')

  return path === '/api' || path.startsWith('/api/') || acceptsJson
}

function isPublicStaticAsset(url) {
  const scopePath = new URL(self.registration.scope).pathname
  const publicPaths = [
    `${scopePath}assets/`,
    `${scopePath}icons/`,
    `${scopePath}favicon.svg`,
    `${scopePath}manifest.webmanifest`,
  ]

  return publicPaths.some((path) =>
    path.endsWith('/')
      ? url.pathname.startsWith(path)
      : url.pathname === path,
  )
}

async function cacheShellAndAssets() {
  const shellResponse = await fetch(APP_SHELL_URL, { cache: 'reload' })
  if (!shellResponse.ok || shellResponse.type !== 'basic') {
    throw new Error('No fue posible obtener el shell de la aplicación.')
  }

  const html = await shellResponse.clone().text()
  const shellCache = await caches.open(SHELL_CACHE)
  await shellCache.put(APP_SHELL_URL, shellResponse)

  const assetUrls = new Set([new URL('manifest.webmanifest', APP_SHELL_URL).href])
  const references = html.matchAll(/(?:src|href)=["']([^"']+)["']/g)
  for (const reference of references) {
    const url = new URL(reference[1], APP_SHELL_URL)
    if (url.origin === self.location.origin && isPublicStaticAsset(url)) {
      assetUrls.add(url.href)
    }
  }

  const manifestUrl = new URL('manifest.webmanifest', APP_SHELL_URL)
  const manifestResponse = await fetch(manifestUrl, { cache: 'reload' })
  if (!manifestResponse.ok || manifestResponse.type !== 'basic') {
    throw new Error('No fue posible obtener el manifest público.')
  }

  const manifest = await manifestResponse.clone().json()
  for (const icon of manifest.icons || []) {
    const iconUrl = new URL(icon.src, manifestUrl)
    if (iconUrl.origin === self.location.origin && isPublicStaticAsset(iconUrl)) {
      assetUrls.add(iconUrl.href)
    }
  }

  const assetCache = await caches.open(ASSET_CACHE)
  await assetCache.put(manifestUrl.href, manifestResponse)
  await Promise.all(
    [...assetUrls]
      .filter((url) => url !== manifestUrl.href)
      .map(async (assetUrl) => {
        const response = await fetch(assetUrl, { cache: 'reload' })
        if (!response.ok || response.type !== 'basic') {
          throw new Error(`No fue posible obtener el recurso público ${assetUrl}.`)
        }
        await assetCache.put(assetUrl, response)
      }),
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheShellAndAssets())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys()
      await Promise.all(
        cacheNames
          .filter(
            (name) =>
              name.startsWith(CACHE_PREFIX) &&
              name !== SHELL_CACHE &&
              name !== ASSET_CACHE,
          )
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)

  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    isApiRequest(url, request)
  ) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        let response
        try {
          response = await fetch(request)
        } catch {
          const cache = await caches.open(SHELL_CACHE)
          const shell = await cache.match(APP_SHELL_URL)
          if (shell) {
            return shell
          }

          return new Response(
            'No hay conexión. Recupera el acceso a internet para continuar.',
            {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            },
          )
        }

        if (response.ok && response.type === 'basic') {
          const cache = await caches.open(SHELL_CACHE)
          await cache.put(APP_SHELL_URL, response.clone())
        }
        return response
      })(),
    )
    return
  }

  if (!isPublicStaticAsset(url)) {
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(ASSET_CACHE)
      const cached = await cache.match(request, { ignoreVary: true })
      if (cached) {
        return cached
      }

      const response = await fetch(request)
      if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone())
      }
      return response
    })(),
  )
})
