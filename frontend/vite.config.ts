import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const configDirectory = dirname(fileURLToPath(import.meta.url))

async function collectPublicAssets(
  directory: string,
  prefix = '',
): Promise<Array<[string, string]>> {
  const entries = await readdir(directory, { withFileTypes: true })
  const files: Array<[string, string]> = []

  for (const entry of entries.sort((left, right) =>
    left.name.localeCompare(right.name),
  )) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name
    const filePath = resolve(directory, entry.name)

    if (entry.isDirectory()) {
      files.push(...(await collectPublicAssets(filePath, relativePath)))
    } else {
      files.push([relativePath, await readFile(filePath, 'base64')])
    }
  }

  return files
}

function versionServiceWorker(): Plugin {
  return {
    name: 'version-pwa-service-worker',
    apply: 'build',
    async writeBundle(outputOptions, bundle) {
      if (!outputOptions.dir) {
        throw new Error('La compilación PWA requiere un directorio de salida.')
      }

      const buildContent = JSON.stringify({
        bundle: Object.entries(bundle)
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([fileName, output]) => [
            fileName,
            output.type === 'chunk' ? output.code : output.source,
          ]),
        publicAssets: await collectPublicAssets(resolve(configDirectory, 'public')),
      })
      const buildId = createHash('sha256')
        .update(buildContent)
        .digest('hex')
        .slice(0, 12)
      const serviceWorkerPath = resolve(configDirectory, 'public', 'sw.js')
      const serviceWorker = await readFile(serviceWorkerPath, 'utf8')

      await writeFile(
        resolve(outputOptions.dir, 'sw.js'),
        serviceWorker.replace('__PWA_BUILD_ID__', buildId),
        'utf8',
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionServiceWorker()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
