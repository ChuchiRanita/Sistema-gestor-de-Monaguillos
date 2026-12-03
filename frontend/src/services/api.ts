export interface ApiHealth {
  status: 'ok'
  service: string
}

export interface SessionUser {
  id: string
  username: string
  role: {
    id: string
    code: string
    name: string
  }
  permissions: string[]
}

export interface SessionResponse {
  authenticated: boolean
  user: SessionUser | null
  csrfToken: string
}

export interface UserRole {
  id: string
  code: string
  name: string
}

export interface ManagedUser {
  id: string
  username: string
  role: UserRole
  isActive: boolean
  createdAt: string
  lastLoginAt: string | null
}

export interface UsersResponse {
  users: ManagedUser[]
  roles: UserRole[]
}

export interface MonaguilloRecord {
  id: string
  firstName: string
  lastName: string
  fullName: string
  isActive: boolean
  entryDate: string | null
  createdAt: string
  updatedAt: string
}

export interface MonaguilloProfile extends MonaguilloRecord {
  birthDate: string | null
  notes: string | null
  photoUrl: string | null
  guardianName?: string | null
  guardianPhone?: string | null
}

export interface MonaguilloDraft {
  firstName: string
  lastName: string
  birthDate: string | null
  entryDate: string
  notes: string | null
  guardianName?: string | null
  guardianPhone?: string | null
}

export interface MonaguillosResponse {
  items: MonaguilloRecord[]
  pagination: {
    page: number
    perPage: number
    total: number
    pageCount: number
  }
}

export class ApiError extends Error {
  readonly status: number

  constructor(
    message: string,
    status: number,
  ) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(
  /\/+$/,
  '',
)

let pendingSessionRequest: Promise<SessionResponse> | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isApiHealth(value: unknown): value is ApiHealth {
  return (
    isRecord(value) &&
    value.status === 'ok' &&
    typeof value.service === 'string'
  )
}

function isSessionUser(value: unknown): value is SessionUser {
  if (!isRecord(value) || !isRecord(value.role)) {
    return false
  }

  return (
    typeof value.id === 'string' &&
    typeof value.username === 'string' &&
    typeof value.role.id === 'string' &&
    typeof value.role.code === 'string' &&
    typeof value.role.name === 'string' &&
    Array.isArray(value.permissions) &&
    value.permissions.every((permission) => typeof permission === 'string')
  )
}

function isUserRole(value: unknown): value is UserRole {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.code === 'string' &&
    typeof value.name === 'string'
  )
}

function isManagedUser(value: unknown): value is ManagedUser {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.username === 'string' &&
    isUserRole(value.role) &&
    typeof value.isActive === 'boolean' &&
    typeof value.createdAt === 'string' &&
    (typeof value.lastLoginAt === 'string' || value.lastLoginAt === null)
  )
}

function isMonaguilloRecord(value: unknown): value is MonaguilloRecord {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    typeof value.fullName === 'string' &&
    typeof value.isActive === 'boolean' &&
    (typeof value.entryDate === 'string' || value.entryDate === null) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  )
}

function isMonaguilloProfile(value: unknown): value is MonaguilloProfile {
  if (!isRecord(value) || !isMonaguilloRecord(value)) {
    return false
  }

  return (
    (typeof value.birthDate === 'string' || value.birthDate === null) &&
    (typeof value.notes === 'string' || value.notes === null) &&
    (typeof value.photoUrl === 'string' || value.photoUrl === null) &&
    (!('guardianName' in value) ||
      typeof value.guardianName === 'string' ||
      value.guardianName === null) &&
    (!('guardianPhone' in value) ||
      typeof value.guardianPhone === 'string' ||
      value.guardianPhone === null)
  )
}

function isMonaguillosResponse(value: unknown): value is MonaguillosResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isMonaguilloRecord) &&
    isRecord(value.pagination) &&
    typeof value.pagination.page === 'number' &&
    Number.isInteger(value.pagination.page) &&
    typeof value.pagination.perPage === 'number' &&
    Number.isInteger(value.pagination.perPage) &&
    typeof value.pagination.total === 'number' &&
    Number.isInteger(value.pagination.total) &&
    typeof value.pagination.pageCount === 'number' &&
    Number.isInteger(value.pagination.pageCount)
  )
}

async function request(
  path: string,
  options: RequestInit = {},
): Promise<unknown> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  })

  let payload: unknown

  try {
    payload = await response.json()
  } catch {
    throw new ApiError(
      response.ok
        ? 'La API devolvió una respuesta no válida.'
        : `La API respondió con HTTP ${response.status}.`,
      response.status,
    )
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.message === 'string'
        ? payload.message
        : `La API respondió con HTTP ${response.status}.`
    throw new ApiError(message, response.status)
  }

  return payload
}

function jsonOptions(
  method: 'POST' | 'PATCH',
  body: unknown,
  csrfToken: string,
): RequestInit {
  return {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify(body),
  }
}

function readSession(value: unknown): SessionResponse {
  if (
    !isRecord(value) ||
    typeof value.authenticated !== 'boolean' ||
    typeof value.csrfToken !== 'string' ||
    !(value.user === null || isSessionUser(value.user))
  ) {
    throw new Error('La API devolvió una sesión no válida.')
  }

  return {
    authenticated: value.authenticated,
    user: value.user,
    csrfToken: value.csrfToken,
  }
}

function waitForPromise<T>(
  promise: Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!signal) {
    return promise
  }

  if (signal.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
  }

  return new Promise((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', handleAbort)
    const handleAbort = () => {
      cleanup()
      reject(new DOMException('The operation was aborted.', 'AbortError'))
    }

    signal.addEventListener('abort', handleAbort, { once: true })
    promise.then(
      (value) => {
        cleanup()
        resolve(value)
      },
      (error: unknown) => {
        cleanup()
        reject(error)
      },
    )
  })
}

function readManagedUser(value: unknown): ManagedUser {
  if (!isManagedUser(value)) {
    throw new Error('La API devolvió un usuario no válido.')
  }

  return value
}

function readMonaguilloProfile(value: unknown): MonaguilloProfile {
  if (!isMonaguilloProfile(value)) {
    throw new Error('La API devolvió un expediente no válido.')
  }

  return value
}

export async function getApiHealth(
  signal?: AbortSignal,
): Promise<ApiHealth> {
  const payload = await request('/health', { signal })

  if (!isApiHealth(payload)) {
    throw new Error('La API devolvió una respuesta de salud no válida.')
  }

  return payload
}

export function getSession(
  signal?: AbortSignal,
): Promise<SessionResponse> {
  if (!pendingSessionRequest) {
    // Keep the shared bootstrap request alive when React StrictMode remounts in development.
    const requestPromise = request('/auth/me').then(readSession)
    pendingSessionRequest = requestPromise
    const clearPendingRequest = () => {
      if (pendingSessionRequest === requestPromise) {
        pendingSessionRequest = null
      }
    }

    requestPromise.then(clearPendingRequest, clearPendingRequest)
  }

  return waitForPromise(pendingSessionRequest, signal)
}

export async function login(
  username: string,
  password: string,
  csrfToken: string,
): Promise<SessionResponse> {
  const session = readSession(
    await request(
      '/auth/login',
      jsonOptions('POST', { username, password }, csrfToken),
    ),
  )

  if (!session.authenticated || session.user === null) {
    throw new Error('La API no confirmó el inicio de sesión.')
  }

  return session
}

export async function logout(csrfToken: string): Promise<void> {
  await request('/auth/logout', jsonOptions('POST', {}, csrfToken))
}

export async function listUsers(signal?: AbortSignal): Promise<UsersResponse> {
  const payload = await request('/users', { signal })

  if (
    !isRecord(payload) ||
    !Array.isArray(payload.users) ||
    !payload.users.every(isManagedUser) ||
    !Array.isArray(payload.roles) ||
    !payload.roles.every(isUserRole)
  ) {
    throw new Error('La API devolvió una lista de usuarios no válida.')
  }

  return {
    users: payload.users,
    roles: payload.roles,
  }
}

export async function createUser(
  username: string,
  password: string,
  roleId: string,
  csrfToken: string,
): Promise<ManagedUser> {
  const payload = await request(
    '/users',
    jsonOptions('POST', { username, password, roleId }, csrfToken),
  )

  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readManagedUser(payload.user)
}

export async function updateUser(
  userId: string,
  changes: { roleId?: string; isActive?: boolean },
  csrfToken: string,
): Promise<ManagedUser> {
  const payload = await request(
    `/users/${encodeURIComponent(userId)}`,
    jsonOptions('PATCH', changes, csrfToken),
  )

  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readManagedUser(payload.user)
}

export async function resetUserPassword(
  userId: string,
  password: string,
  csrfToken: string,
): Promise<void> {
  await request(
    `/users/${encodeURIComponent(userId)}/password`,
    jsonOptions('POST', { password }, csrfToken),
  )
}

export async function listMonaguillos(
  options: {
    search: string
    status: 'active' | 'inactive' | 'all'
    page: number
    perPage: number
  },
  signal?: AbortSignal,
): Promise<MonaguillosResponse> {
  const query = new URLSearchParams({
    search: options.search,
    status: options.status,
    page: String(options.page),
    perPage: String(options.perPage),
  })
  const payload = await request(`/monaguillos?${query}`, { signal })

  if (!isMonaguillosResponse(payload)) {
    throw new Error('La API devolvió una lista de expedientes no válida.')
  }

  return payload
}

export async function getMonaguillo(
  monaguilloId: string,
  signal?: AbortSignal,
): Promise<MonaguilloProfile> {
  const payload = await request(
    `/monaguillos/${encodeURIComponent(monaguilloId)}`,
    { signal },
  )

  if (!isRecord(payload)) {
    throw new Error('La API devolvió un expediente no válido.')
  }

  return readMonaguilloProfile(payload.monaguillo)
}

export async function createMonaguillo(
  draft: MonaguilloDraft,
  csrfToken: string,
): Promise<MonaguilloProfile> {
  const payload = await request(
    '/monaguillos',
    jsonOptions('POST', draft, csrfToken),
  )

  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readMonaguilloProfile(payload.monaguillo)
}

export async function updateMonaguillo(
  monaguilloId: string,
  changes: Partial<MonaguilloDraft>,
  csrfToken: string,
): Promise<MonaguilloProfile> {
  const payload = await request(
    `/monaguillos/${encodeURIComponent(monaguilloId)}`,
    jsonOptions('PATCH', changes, csrfToken),
  )

  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readMonaguilloProfile(payload.monaguillo)
}

export async function setMonaguilloActive(
  monaguilloId: string,
  isActive: boolean,
  csrfToken: string,
): Promise<MonaguilloProfile> {
  const payload = await request(
    `/monaguillos/${encodeURIComponent(monaguilloId)}/status`,
    jsonOptions('PATCH', { isActive }, csrfToken),
  )

  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readMonaguilloProfile(payload.monaguillo)
}

export async function uploadMonaguilloPhoto(
  monaguilloId: string,
  file: File,
  csrfToken: string,
): Promise<{ photoUrl: string; cleanupWarning: boolean }> {
  const formData = new FormData()
  formData.append('photo', file)
  const payload = await request(
    `/monaguillos/${encodeURIComponent(monaguilloId)}/photo`,
    {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body: formData,
    },
  )

  if (
    !isRecord(payload) ||
    typeof payload.photoUrl !== 'string' ||
    typeof payload.cleanupWarning !== 'boolean'
  ) {
    throw new Error('La API devolvió una respuesta de fotografía no válida.')
  }

  return {
    photoUrl: payload.photoUrl,
    cleanupWarning: payload.cleanupWarning,
  }
}

export async function removeMonaguilloPhoto(
  monaguilloId: string,
  csrfToken: string,
): Promise<{ cleanupWarning: boolean }> {
  const payload = await request(
    `/monaguillos/${encodeURIComponent(monaguilloId)}/photo`,
    { method: 'DELETE', headers: { 'X-CSRF-Token': csrfToken } },
  )

  if (!isRecord(payload) || typeof payload.cleanupWarning !== 'boolean') {
    throw new Error('La API devolvió una respuesta de fotografía no válida.')
  }

  return { cleanupWarning: payload.cleanupWarning }
}
