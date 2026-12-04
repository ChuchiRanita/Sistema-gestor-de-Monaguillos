export interface ApiHealth {
  status: 'ok'
  service: string
}

export interface CoordinationSettings {
  organizationName: string | null
}

export interface AuditEvent {
  id: string
  actorUserId: string | null
  actorUsername: string
  module: string
  action: string
  entityType: string
  entityId: string
  occurredAt: string
  result: string
  contextSummary: string
}

export interface AuditResponse {
  items: AuditEvent[]
  pagination: {
    page: number
    perPage: number
    total: number
    pageCount: number
  }
  filters: {
    actions: string[]
    users: Array<{ id: string; username: string }>
  }
}

export interface BackupMetadata {
  id: string
  createdAt: string | null
  formatVersion: number | null
  tableCount: number | null
  photoCount: number | null
  sizeBytes: number | null
  sha256: string | null
  schemaMigration: string | null
  validationStatus: 'valid' | 'invalid'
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

export interface CelebrationCatalogItem {
  id: string
  name: string
  description: string | null
  isActive: boolean
}

export type CelebrationStatus = 'scheduled' | 'completed' | 'cancelled'
export type CelebrationAssignmentType = 'titular' | 'suplente'

export interface CelebrationSummary {
  id: string
  celebrationTypeId: string
  typeName: string
  title: string
  eventDate: string
  startTime: string
  endTime: string | null
  status: CelebrationStatus
  roleCount: number
  requiredPositions: number
  assignedPositions: number
  vacantPositions: number
}

export interface CelebrationAssignment {
  id: string
  monaguilloId: string
  monaguilloName: string
  roleName: string
  positionNumber: number
  assignmentType: CelebrationAssignmentType
  notes: string | null
  assignedAt: string
  updatedAt: string
  assignedByName: string | null
  updatedByName: string | null
}

export interface CelebrationPosition {
  positionNumber: number
  titular: CelebrationAssignment | null
  substitute: CelebrationAssignment | null
  isVacant: boolean
}

export interface CelebrationRequirement {
  id: string
  roleId: string
  roleName: string
  requiredCount: number
  assignedCount: number
  vacantCount: number
  positions: CelebrationPosition[]
}

export interface CelebrationDetail {
  id: string
  celebrationTypeId: string
  typeName: string
  title: string
  eventDate: string
  startTime: string
  endTime: string | null
  notes: string | null
  status: CelebrationStatus
  version: number
  createdAt: string
  updatedAt: string
  createdByName: string | null
  updatedByName: string | null
  requirements: CelebrationRequirement[]
  requiredPositions: number
  assignedPositions: number
  vacantPositions: number
}

export interface CelebrationHistoryItem {
  celebrationId: string
  eventDate: string
  title: string
  typeName: string
  roleName: string
  assignmentType: CelebrationAssignmentType
  positionNumber: number
  status: CelebrationStatus
}

export interface PaginatedCelebrationHistory {
  items: CelebrationHistoryItem[]
  pagination: {
    page: number
    perPage: number
    total: number
    pageCount: number
  }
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

export interface ParticipationPeriod {
  id: string
  startDate: string
  endDate: string | null
  state: 'current' | 'upcoming' | 'closed' | 'end_unknown'
}

export interface MassScheduleHistoryPeriod {
  id: string
  validFrom: string
  validTo: string | null
  state: 'current' | 'upcoming' | 'historical'
  schedules: Array<{
    id: string
    serviceId: string
    serviceName: string
    weekday: number
    serviceTime: string
    status: string
  }>
}

export interface MassScheduleService {
  id: string
  name: string
  description: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface MassSchedulePeriod {
  id: string
  validFrom: string
  validTo: string | null
  copyFromPeriodId: string | null
  state: 'current' | 'upcoming' | 'historical'
  scheduleCount: number | null
  monaguilloCount: number | null
  createdAt: string
}

export interface MassScheduleAssignment {
  id: string
  monaguilloId: string
  fullName: string
  monaguilloIsActive: boolean
  serviceId: string
  serviceName: string
  weekday: number | null
  serviceTime: string | null
  status: string
}

export interface MassScheduleMember {
  id: string
  fullName: string
}

export interface MassScheduleFilters {
  weekday: number | null
  serviceId: string
  time: string
  memberStatus: 'all' | 'active' | 'inactive'
  search: string
}

export interface MassScheduleDraftEntry {
  serviceId: string
  weekday: number
  serviceTime: string
}

export interface MassScheduleMemberChange {
  monaguilloId: string
  schedules: MassScheduleDraftEntry[]
}

export interface CurrentMassSchedule {
  period: MassSchedulePeriod | null
  assignments: MassScheduleAssignment[]
  unassigned: MassScheduleMember[]
}

function isMassSchedulePeriodState(
  value: unknown,
): value is MassSchedulePeriod['state'] {
  return value === 'current' || value === 'upcoming' || value === 'historical'
}

function isMassScheduleHistoryState(
  value: unknown,
): value is MassScheduleHistoryPeriod['state'] {
  return value === 'current' || value === 'upcoming' || value === 'historical'
}

export interface MonaguilloProfile extends MonaguilloRecord {
  birthDate: string | null
  notes: string | null
  photoUrl: string | null
  participationPeriods: ParticipationPeriod[]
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

export type AttendanceMarkStatus = 'pending' | 'present' | 'absent' | 'justified'
export type AttendanceRecordStatus = AttendanceMarkStatus | 'unclassified'
export type AttendanceSessionStatus = 'open' | 'closed'

export interface AttendanceSessionType {
  id: string
  name: string
}

export interface AttendanceSummary {
  participants: number
  present: number
  absent: number
  justified: number
  pending: number
  unclassified: number
  percentage: number | null
}

export interface AttendanceSession {
  id: string
  sessionTypeId?: string
  typeName: string
  sessionDate: string
  startTime: string | null
  title: string
  notes?: string | null
  status: AttendanceSessionStatus
  createdBy: string
  closedBy: string | null
  closedAt: string | null
  createdAt: string
  updatedAt: string
  summary?: AttendanceSummary
}

export interface AttendanceParticipant {
  id: string
  monaguilloId: string
  fullName: string
  isActive: boolean
  status: AttendanceRecordStatus
  photoUrl: string | null
  recordedBy: string | null
  recordedAt: string | null
  observation?: string | null
}

export interface AttendanceSessionDetail {
  session: AttendanceSession
  participants: AttendanceParticipant[]
}

export interface AttendanceStatistics {
  totalSessions: number
  present: number
  absent: number
  justified: number
  pending: number
  unclassified: number
  percentage: number | null
  hasAttendanceData: boolean
}

export interface AttendanceHistoryItem {
  sessionId: string
  sessionDate: string
  activity: string
  status: AttendanceRecordStatus
  recordedAt: string | null
  recordedBy: string | null
  observation?: string | null
}

export interface PaginatedAttendanceHistory {
  items: AttendanceHistoryItem[]
  pagination: {
    page: number
    perPage: number
    total: number
    pageCount: number
  }
}

export interface EvaluationType {
  id: string
  name: string
  description: string | null
  isActive: boolean
}

export interface EvaluationScaleOption {
  id: string
  label: string
  score: number | null
}

interface EvaluationCriterionBase {
  id: string
  position: number
  label: string
  required: boolean
  instructions: string | null
}

export type EvaluationCriterion =
  | (EvaluationCriterionBase & { type: 'number'; maxScore: number })
  | (EvaluationCriterionBase & { type: 'boolean' })
  | (EvaluationCriterionBase & {
      type: 'scale'
      options: EvaluationScaleOption[]
    })
  | (EvaluationCriterionBase & { type: 'text' })

type DraftCriterion<T> = T extends EvaluationCriterionBase
  ? Omit<T, 'position'>
  : never

export type EvaluationCriterionDraft = DraftCriterion<EvaluationCriterion>

export interface EvaluationTemplate {
  id: string
  evaluationTypeId: string
  evaluationTypeName: string
  name: string
  description: string | null
  isActive: boolean
  versionId: string | null
  versionNumber: number | null
  criteria: EvaluationCriterion[]
  maxScore: number | null
}

export interface EvaluationApplicationSummary {
  id: string
  templateVersionId: string
  templateName: string
  evaluationTypeName: string
  versionNumber: number
  applicationDate: string
  title: string
  notes: string | null
  status: 'open' | 'closed'
  createdBy: string
  closedBy: string | null
  closedAt: string | null
  createdAt: string
  updatedAt: string
  participantCount: number
  evaluatedCount: number
  scoredCount: number
  averageScore: number | null
  maxScore: number | null
}

export interface EvaluationResult {
  answers: Record<string, string | number | boolean>
  observation?: string | null
  score: number | null
  evaluatedAt: string | null
  evaluatedBy: string | null
  evaluatedByName: string | null
  answeredCount: number
  criteriaCount: number
  requiredComplete: boolean
}

export interface EvaluationApplication {
  id: string
  templateVersionId: string
  templateName: string
  templateDescription: string | null
  evaluationTypeName: string
  versionNumber: number
  criteria: EvaluationCriterion[]
  maxScore: number | null
  applicationDate: string
  title: string
  notes: string | null
  status: 'open' | 'closed'
  createdBy: string
  closedBy: string | null
  closedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface EvaluationParticipant {
  resultId: string
  monaguilloId: string
  fullName: string
  isActive: boolean
  result: EvaluationResult
}

export interface EvaluationStatistics {
  totalApplications: number
  totalScoredResults: number
  versions: Array<{
    templateVersionId: string
    templateName: string
    evaluationTypeName: string
    versionNumber: number
    maxScore: number | null
    applications: number
    scoredResults: number
    averageScore: number | null
  }>
  trend: Array<{
    date: string
    templateVersionId: string
    templateName: string
    versionNumber: number
    averageScore: number
    scoredResults: number
  }>
}

export interface EvaluationHistoryItem {
  applicationId: string
  applicationDate: string
  title: string
  status: 'open' | 'closed'
  templateName: string
  evaluationTypeName: string
  versionNumber: number
  maxScore: number | null
  criteria: EvaluationCriterion[]
  result: EvaluationResult
}

export interface PaginatedEvaluationHistory {
  items: EvaluationHistoryItem[]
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

function isAuditEvent(value: unknown): value is AuditEvent {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    (typeof value.actorUserId === 'string' || value.actorUserId === null) &&
    typeof value.actorUsername === 'string' &&
    typeof value.module === 'string' &&
    typeof value.action === 'string' &&
    typeof value.entityType === 'string' &&
    typeof value.entityId === 'string' &&
    typeof value.occurredAt === 'string' &&
    typeof value.result === 'string' &&
    typeof value.contextSummary === 'string'
  )
}

function isAuditResponse(value: unknown): value is AuditResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isAuditEvent) &&
    isRecord(value.pagination) &&
    Number.isInteger(value.pagination.page) &&
    Number.isInteger(value.pagination.perPage) &&
    Number.isInteger(value.pagination.total) &&
    Number.isInteger(value.pagination.pageCount) &&
    isRecord(value.filters) &&
    Array.isArray(value.filters.actions) &&
    value.filters.actions.every((action) => typeof action === 'string') &&
    Array.isArray(value.filters.users) &&
    value.filters.users.every(
      (user) =>
        isRecord(user) &&
        typeof user.id === 'string' &&
        typeof user.username === 'string',
    )
  )
}

function isBackupMetadata(value: unknown): value is BackupMetadata {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    (typeof value.createdAt === 'string' || value.createdAt === null) &&
    (Number.isInteger(value.formatVersion) || value.formatVersion === null) &&
    (Number.isInteger(value.tableCount) || value.tableCount === null) &&
    (Number.isInteger(value.photoCount) || value.photoCount === null) &&
    (Number.isInteger(value.sizeBytes) || value.sizeBytes === null) &&
    (typeof value.sha256 === 'string' || value.sha256 === null) &&
    (typeof value.schemaMigration === 'string' || value.schemaMigration === null) &&
    (value.validationStatus === 'valid' || value.validationStatus === 'invalid')
  )
}

function readBackup(value: unknown): BackupMetadata {
  if (!isBackupMetadata(value)) {
    throw new Error('La API devolvió información de respaldo no válida.')
  }

  return value
}

function isAttendanceMarkStatus(value: unknown): value is AttendanceMarkStatus {
  return (
    value === 'pending' ||
    value === 'present' ||
    value === 'absent' ||
    value === 'justified'
  )
}

function isAttendanceRecordStatus(value: unknown): value is AttendanceRecordStatus {
  return isAttendanceMarkStatus(value) || value === 'unclassified'
}

function readAttendanceType(value: unknown): AttendanceSessionType {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string'
  ) {
    throw new Error('La API devolvió un tipo de actividad no válido.')
  }

  return { id: value.id, name: value.name }
}

function readAttendanceSummary(value: unknown): AttendanceSummary {
  if (
    !isRecord(value) ||
    typeof value.participants !== 'number' ||
    typeof value.present !== 'number' ||
    typeof value.absent !== 'number' ||
    typeof value.justified !== 'number' ||
    typeof value.pending !== 'number' ||
    typeof value.unclassified !== 'number' ||
    !(typeof value.percentage === 'number' || value.percentage === null)
  ) {
    throw new Error('La API devolvió un resumen de asistencia no válido.')
  }

  return {
    participants: value.participants,
    present: value.present,
    absent: value.absent,
    justified: value.justified,
    pending: value.pending,
    unclassified: value.unclassified,
    percentage: value.percentage,
  }
}

function readAttendanceSession(value: unknown): AttendanceSession {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.typeName !== 'string' ||
    typeof value.sessionDate !== 'string' ||
    !(typeof value.startTime === 'string' || value.startTime === null) ||
    typeof value.title !== 'string' ||
    (value.status !== 'open' && value.status !== 'closed') ||
    typeof value.createdBy !== 'string' ||
    !(typeof value.closedBy === 'string' || value.closedBy === null) ||
    !(typeof value.closedAt === 'string' || value.closedAt === null) ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string'
  ) {
    throw new Error('La API devolvió una sesión no válida.')
  }

  return {
    id: value.id,
    ...(typeof value.sessionTypeId === 'string'
      ? { sessionTypeId: value.sessionTypeId }
      : {}),
    typeName: value.typeName,
    sessionDate: value.sessionDate,
    startTime: value.startTime,
    title: value.title,
    ...(typeof value.notes === 'string' || value.notes === null
      ? { notes: value.notes }
      : {}),
    status: value.status,
    createdBy: value.createdBy,
    closedBy: value.closedBy,
    closedAt: value.closedAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    ...(value.summary === undefined
      ? {}
      : { summary: readAttendanceSummary(value.summary) }),
  }
}

function readAttendanceParticipant(value: unknown): AttendanceParticipant {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.monaguilloId !== 'string' ||
    typeof value.fullName !== 'string' ||
    typeof value.isActive !== 'boolean' ||
    !isAttendanceRecordStatus(value.status) ||
    !(typeof value.photoUrl === 'string' || value.photoUrl === null) ||
    !(typeof value.recordedBy === 'string' || value.recordedBy === null) ||
    !(typeof value.recordedAt === 'string' || value.recordedAt === null)
  ) {
    throw new Error('La API devolvió un registro de asistencia no válido.')
  }

  const participant: AttendanceParticipant = {
    id: value.id,
    monaguilloId: value.monaguilloId,
    fullName: value.fullName,
    isActive: value.isActive,
    status: value.status,
    photoUrl: value.photoUrl,
    recordedBy: value.recordedBy,
    recordedAt: value.recordedAt,
  }
  if ('observation' in value) {
    const observation = value.observation
    if (typeof observation !== 'string' && observation !== null) {
      throw new Error('La API devolvió una observación no válida.')
    }
    participant.observation = observation
  }

  return participant
}

function isApiHealth(value: unknown): value is ApiHealth {
  return (
    isRecord(value) &&
    value.status === 'ok' &&
    typeof value.service === 'string'
  )
}

function readCoordinationSettings(value: unknown): CoordinationSettings {
  if (
    !isRecord(value) ||
    (typeof value.organizationName !== 'string' && value.organizationName !== null)
  ) {
    throw new Error('La API devolvió la configuración general con un formato no válido.')
  }

  return { organizationName: value.organizationName }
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
    Array.isArray(value.participationPeriods) &&
    value.participationPeriods.every(isParticipationPeriod) &&
    (!('guardianName' in value) ||
      typeof value.guardianName === 'string' ||
      value.guardianName === null) &&
    (!('guardianPhone' in value) ||
      typeof value.guardianPhone === 'string' ||
      value.guardianPhone === null)
  )
}

function isParticipationPeriod(value: unknown): value is ParticipationPeriod {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.startDate === 'string' &&
    (typeof value.endDate === 'string' || value.endDate === null) &&
    ['current', 'upcoming', 'closed', 'end_unknown'].includes(String(value.state))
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
  let response: Response

  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...options.headers,
      },
    })
  } catch (error) {
    if (error instanceof TypeError) {
      window.dispatchEvent(new Event('app:connection-lost'))
      throw new ApiError(
        'No se pudo conectar con el servidor. Verifica tu conexión; los cambios no se guardaron.',
        0,
      )
    }

    throw error
  }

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

export async function getCoordinationSettings(
  signal?: AbortSignal,
): Promise<CoordinationSettings> {
  const payload = await request('/settings/coordination', { signal })

  if (!isRecord(payload)) {
    throw new Error('La API devolvió la configuración general con un formato no válido.')
  }

  return readCoordinationSettings(payload.settings)
}

export async function saveCoordinationSettings(
  organizationName: string,
  csrfToken: string,
): Promise<CoordinationSettings> {
  const payload = await request(
    '/settings/coordination',
    jsonOptions('PATCH', { organizationName }, csrfToken),
  )

  if (!isRecord(payload)) {
    throw new Error('La API devolvió la configuración general con un formato no válido.')
  }

  return readCoordinationSettings(payload.settings)
}

export async function listBackups(signal?: AbortSignal): Promise<BackupMetadata[]> {
  const payload = await request('/backups', { signal })
  if (!isRecord(payload) || !Array.isArray(payload.backups)) {
    throw new Error('La API devolvió una lista de respaldos no válida.')
  }

  return payload.backups.map(readBackup)
}

export async function createBackup(
  csrfToken: string,
): Promise<BackupMetadata> {
  const payload = await request(
    '/backups',
    jsonOptions('POST', {}, csrfToken),
  )
  if (!isRecord(payload)) {
    throw new Error('La API devolvió un respaldo no válido.')
  }

  const backup = readBackup(payload.backup)
  if (backup.validationStatus !== 'valid') {
    throw new Error('El respaldo creado no pasó la validación.')
  }

  return backup
}

export async function deleteBackup(
  id: string,
  csrfToken: string,
): Promise<void> {
  await request(`/backups/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'X-CSRF-Token': csrfToken },
  })
}

export async function recordManualBackupRestore(
  id: string,
  csrfToken: string,
): Promise<void> {
  await request(`/backups/${encodeURIComponent(id)}/restore-record`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ confirmed: true }),
  })
}

export function getBackupDownloadUrl(id: string): string {
  return `${apiBaseUrl}/backups/${encodeURIComponent(id)}/download`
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
  effectiveDate: string,
  csrfToken: string,
): Promise<MonaguilloProfile> {
  const payload = await request(
    `/monaguillos/${encodeURIComponent(monaguilloId)}/status`,
    jsonOptions('PATCH', { isActive, effectiveDate }, csrfToken),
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

export async function listAttendanceTypes(
  signal?: AbortSignal,
): Promise<AttendanceSessionType[]> {
  const payload = await request('/attendance/session-types', { signal })

  if (!isRecord(payload) || !Array.isArray(payload.types)) {
    throw new Error('La API devolvió tipos de actividad no válidos.')
  }

  return payload.types.map(readAttendanceType)
}

export async function createAttendanceType(
  name: string,
  csrfToken: string,
): Promise<AttendanceSessionType> {
  const payload = await request(
    '/attendance/session-types',
    jsonOptions('POST', { name }, csrfToken),
  )

  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readAttendanceType(payload.type)
}

export async function listAttendanceSessions(
  filters: {
    search: string
    status: 'all' | AttendanceSessionStatus
    dateFrom: string
    dateTo: string
    typeId: string
    page: number
    perPage: number
  },
  signal?: AbortSignal,
): Promise<{
  items: AttendanceSession[]
  pagination: { page: number; perPage: number; total: number; pageCount: number }
}> {
  const query = new URLSearchParams({
    search: filters.search,
    status: filters.status,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    typeId: filters.typeId,
    page: String(filters.page),
    perPage: String(filters.perPage),
  })
  const payload = await request(`/attendance/sessions?${query}`, { signal })

  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !isRecord(payload.pagination) ||
    typeof payload.pagination.page !== 'number' ||
    typeof payload.pagination.perPage !== 'number' ||
    typeof payload.pagination.total !== 'number' ||
    typeof payload.pagination.pageCount !== 'number'
  ) {
    throw new Error('La API devolvió una lista de sesiones no válida.')
  }

  return {
    items: payload.items.map((item) => {
      const session = readAttendanceSession(item)
      if (!session.summary) {
        throw new Error('La API devolvió una sesión sin resumen de asistencia.')
      }
      return session
    }),
    pagination: {
      page: payload.pagination.page,
      perPage: payload.pagination.perPage,
      total: payload.pagination.total,
      pageCount: payload.pagination.pageCount,
    },
  }
}

export async function createAttendanceSession(
  draft: {
    sessionTypeId: string
    sessionDate: string
    startTime: string | null
    title: string
    notes: string | null
  },
  csrfToken: string,
): Promise<string> {
  const payload = await request(
    '/attendance/sessions',
    jsonOptions('POST', draft, csrfToken),
  )

  if (!isRecord(payload) || typeof payload.sessionId !== 'string') {
    throw new Error('La API devolvió una sesión no válida.')
  }

  return payload.sessionId
}

export async function getAttendanceSession(
  sessionId: string,
  signal?: AbortSignal,
): Promise<AttendanceSessionDetail> {
  const payload = await request(
    `/attendance/sessions/${encodeURIComponent(sessionId)}`,
    { signal },
  )

  if (
    !isRecord(payload) ||
    !Array.isArray(payload.participants)
  ) {
    throw new Error('La API devolvió una sesión no válida.')
  }

  return {
    session: readAttendanceSession(payload.session),
    participants: payload.participants.map(readAttendanceParticipant),
  }
}

export async function updateAttendanceSession(
  sessionId: string,
  changes: {
    sessionTypeId?: string
    sessionDate?: string
    startTime?: string | null
    title?: string
    notes?: string | null
  },
  csrfToken: string,
): Promise<void> {
  await request(
    `/attendance/sessions/${encodeURIComponent(sessionId)}`,
    jsonOptions('PATCH', changes, csrfToken),
  )
}

export async function setAttendanceSessionStatus(
  sessionId: string,
  status: AttendanceSessionStatus,
  csrfToken: string,
): Promise<void> {
  await request(
    `/attendance/sessions/${encodeURIComponent(sessionId)}/status`,
    jsonOptions('PATCH', { status }, csrfToken),
  )
}

export async function listEligibleAttendanceParticipants(
  sessionId: string,
  signal?: AbortSignal,
): Promise<Array<{ id: string; fullName: string }>> {
  const payload = await request(
    `/attendance/sessions/${encodeURIComponent(sessionId)}/eligible-participants`,
    { signal },
  )

  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error('La API devolvió participantes disponibles no válidos.')
  }

  return payload.items.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.fullName !== 'string'
    ) {
      throw new Error('La API devolvió un participante disponible no válido.')
    }

    return { id: item.id, fullName: item.fullName }
  })
}

export async function addAttendanceParticipant(
  sessionId: string,
  monaguilloId: string,
  csrfToken: string,
): Promise<void> {
  await request(
    `/attendance/sessions/${encodeURIComponent(sessionId)}/participants`,
    jsonOptions('POST', { monaguilloId }, csrfToken),
  )
}

export async function saveAttendanceRecords(
  sessionId: string,
  records: Array<{
    monaguilloId: string
    status: AttendanceMarkStatus
    observation?: string | null
  }>,
  csrfToken: string,
): Promise<number> {
  const payload = await request(
    `/attendance/sessions/${encodeURIComponent(sessionId)}/records`,
    jsonOptions('PATCH', { records }, csrfToken),
  )

  if (!isRecord(payload) || typeof payload.saved !== 'number') {
    throw new Error('La API devolvió una respuesta de guardado no válida.')
  }

  return payload.saved
}

export async function getAttendanceStatistics(
  dateFrom: string,
  dateTo: string,
  signal?: AbortSignal,
): Promise<AttendanceStatistics> {
  const query = new URLSearchParams({ dateFrom, dateTo })
  const payload = await request(`/attendance/statistics?${query}`, { signal })

  if (
    !isRecord(payload) ||
    !isRecord(payload.statistics) ||
    typeof payload.statistics.totalSessions !== 'number' ||
    typeof payload.statistics.present !== 'number' ||
    typeof payload.statistics.absent !== 'number' ||
    typeof payload.statistics.justified !== 'number' ||
    typeof payload.statistics.pending !== 'number' ||
    typeof payload.statistics.unclassified !== 'number' ||
    !(typeof payload.statistics.percentage === 'number' ||
      payload.statistics.percentage === null) ||
    typeof payload.statistics.hasAttendanceData !== 'boolean'
  ) {
    throw new Error('La API devolvió estadísticas no válidas.')
  }

  return {
    totalSessions: payload.statistics.totalSessions,
    present: payload.statistics.present,
    absent: payload.statistics.absent,
    justified: payload.statistics.justified,
    pending: payload.statistics.pending,
    unclassified: payload.statistics.unclassified,
    percentage: payload.statistics.percentage,
    hasAttendanceData: payload.statistics.hasAttendanceData,
  }
}

export async function getAttendanceHistory(
  monaguilloId: string,
  filters: {
    dateFrom: string
    dateTo: string
    page: number
    perPage: number
  },
  signal?: AbortSignal,
): Promise<PaginatedAttendanceHistory> {
  const query = new URLSearchParams({
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    page: String(filters.page),
    perPage: String(filters.perPage),
  })
  const payload = await request(
    `/attendance/monaguillos/${encodeURIComponent(monaguilloId)}/history?${query}`,
    { signal },
  )

  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !isRecord(payload.pagination) ||
    typeof payload.pagination.page !== 'number' ||
    typeof payload.pagination.perPage !== 'number' ||
    typeof payload.pagination.total !== 'number' ||
    typeof payload.pagination.pageCount !== 'number'
  ) {
    throw new Error('La API devolvió un historial de asistencia no válido.')
  }

  const items = payload.items.map((item): AttendanceHistoryItem => {
    if (
      !isRecord(item) ||
      typeof item.sessionId !== 'string' ||
      typeof item.sessionDate !== 'string' ||
      typeof item.activity !== 'string' ||
      !isAttendanceRecordStatus(item.status) ||
      !(typeof item.recordedAt === 'string' || item.recordedAt === null) ||
      !(typeof item.recordedBy === 'string' || item.recordedBy === null) ||
      ('observation' in item &&
        !(typeof item.observation === 'string' || item.observation === null))
    ) {
      throw new Error('La API devolvió un registro histórico no válido.')
    }

    const historyItem: AttendanceHistoryItem = {
      sessionId: item.sessionId,
      sessionDate: item.sessionDate,
      activity: item.activity,
      status: item.status,
      recordedAt: item.recordedAt,
      recordedBy: item.recordedBy,
    }
    if ('observation' in item) {
      const observation = item.observation
      if (typeof observation !== 'string' && observation !== null) {
        throw new Error('La API devolvió un registro histórico no válido.')
      }
      historyItem.observation = observation
    }

    return historyItem
  })

  return {
    items,
    pagination: {
      page: payload.pagination.page,
      perPage: payload.pagination.perPage,
      total: payload.pagination.total,
      pageCount: payload.pagination.pageCount,
    },
  }
}

function readEvaluationType(value: unknown): EvaluationType {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    !(typeof value.description === 'string' || value.description === null) ||
    typeof value.isActive !== 'boolean'
  ) {
    throw new Error('La API devolvió un tipo de evaluación no válido.')
  }

  return {
    id: value.id,
    name: value.name,
    description: value.description,
    isActive: value.isActive,
  }
}

function readEvaluationCriterion(value: unknown): EvaluationCriterion {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.position !== 'number' ||
    typeof value.label !== 'string' ||
    typeof value.required !== 'boolean' ||
    !(typeof value.instructions === 'string' || value.instructions === null)
  ) {
    throw new Error('La API devolvió un criterio de evaluación no válido.')
  }

  const base = {
    id: value.id,
    position: value.position,
    label: value.label,
    required: value.required,
    instructions: value.instructions,
  }
  if (value.type === 'number' && typeof value.maxScore === 'number') {
    return { ...base, type: 'number', maxScore: value.maxScore }
  }
  if (value.type === 'boolean') {
    return { ...base, type: 'boolean' }
  }
  if (value.type === 'text') {
    return { ...base, type: 'text' }
  }
  if (value.type === 'scale' && Array.isArray(value.options)) {
    const options = value.options.map((option): EvaluationScaleOption => {
      if (
        !isRecord(option) ||
        typeof option.id !== 'string' ||
        typeof option.label !== 'string' ||
        !(typeof option.score === 'number' || option.score === null)
      ) {
        throw new Error('La API devolvió una opción de escala no válida.')
      }

      return { id: option.id, label: option.label, score: option.score }
    })
    return { ...base, type: 'scale', options }
  }

  throw new Error('La API devolvió un tipo de criterio no válido.')
}

function readEvaluationTemplate(value: unknown): EvaluationTemplate {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.evaluationTypeId !== 'string' ||
    typeof value.evaluationTypeName !== 'string' ||
    typeof value.name !== 'string' ||
    !(typeof value.description === 'string' || value.description === null) ||
    typeof value.isActive !== 'boolean' ||
    !(typeof value.versionId === 'string' || value.versionId === null) ||
    !(typeof value.versionNumber === 'number' || value.versionNumber === null) ||
    !Array.isArray(value.criteria) ||
    !(typeof value.maxScore === 'number' || value.maxScore === null)
  ) {
    throw new Error('La API devolvió una plantilla de evaluación no válida.')
  }

  return {
    id: value.id,
    evaluationTypeId: value.evaluationTypeId,
    evaluationTypeName: value.evaluationTypeName,
    name: value.name,
    description: value.description,
    isActive: value.isActive,
    versionId: value.versionId,
    versionNumber: value.versionNumber,
    criteria: value.criteria.map(readEvaluationCriterion),
    maxScore: value.maxScore,
  }
}

function readEvaluationResult(value: unknown): EvaluationResult {
  if (
    !isRecord(value) ||
    !isRecord(value.answers) ||
    !(typeof value.score === 'number' || value.score === null) ||
    !(typeof value.evaluatedAt === 'string' || value.evaluatedAt === null) ||
    !(typeof value.evaluatedBy === 'string' || value.evaluatedBy === null) ||
    !(typeof value.evaluatedByName === 'string' || value.evaluatedByName === null) ||
    typeof value.answeredCount !== 'number' ||
    typeof value.criteriaCount !== 'number' ||
    typeof value.requiredComplete !== 'boolean' ||
    ('observation' in value &&
      !(typeof value.observation === 'string' || value.observation === null))
  ) {
    throw new Error('La API devolvió un resultado de evaluación no válido.')
  }
  const answers: EvaluationResult['answers'] = {}
  for (const [criterionId, answer] of Object.entries(value.answers)) {
    if (
      typeof answer !== 'string' &&
      typeof answer !== 'number' &&
      typeof answer !== 'boolean'
    ) {
      throw new Error('La API devolvió una respuesta de criterio no válida.')
    }
    answers[criterionId] = answer
  }

  return {
    answers,
    ...(typeof value.observation === 'string' || value.observation === null
      ? { observation: value.observation }
      : {}),
    score: value.score,
    evaluatedAt: value.evaluatedAt,
    evaluatedBy: value.evaluatedBy,
    evaluatedByName: value.evaluatedByName,
    answeredCount: value.answeredCount,
    criteriaCount: value.criteriaCount,
    requiredComplete: value.requiredComplete,
  }
}

function readEvaluationApplicationSummary(value: unknown): EvaluationApplicationSummary {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.templateVersionId !== 'string' ||
    typeof value.templateName !== 'string' ||
    typeof value.evaluationTypeName !== 'string' ||
    typeof value.versionNumber !== 'number' ||
    typeof value.applicationDate !== 'string' ||
    typeof value.title !== 'string' ||
    !(typeof value.notes === 'string' || value.notes === null) ||
    (value.status !== 'open' && value.status !== 'closed') ||
    typeof value.createdBy !== 'string' ||
    !(typeof value.closedBy === 'string' || value.closedBy === null) ||
    !(typeof value.closedAt === 'string' || value.closedAt === null) ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    typeof value.participantCount !== 'number' ||
    typeof value.evaluatedCount !== 'number' ||
    typeof value.scoredCount !== 'number' ||
    !(typeof value.averageScore === 'number' || value.averageScore === null) ||
    !(typeof value.maxScore === 'number' || value.maxScore === null)
  ) {
    throw new Error('La API devolvió una aplicación de evaluación no válida.')
  }

  return {
    id: value.id,
    templateVersionId: value.templateVersionId,
    templateName: value.templateName,
    evaluationTypeName: value.evaluationTypeName,
    versionNumber: value.versionNumber,
    applicationDate: value.applicationDate,
    title: value.title,
    notes: value.notes,
    status: value.status,
    createdBy: value.createdBy,
    closedBy: value.closedBy,
    closedAt: value.closedAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    participantCount: value.participantCount,
    evaluatedCount: value.evaluatedCount,
    scoredCount: value.scoredCount,
    averageScore: value.averageScore,
    maxScore: value.maxScore,
  }
}

function readEvaluationApplication(value: unknown): EvaluationApplication {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.templateVersionId !== 'string' ||
    typeof value.templateName !== 'string' ||
    !(typeof value.templateDescription === 'string' || value.templateDescription === null) ||
    typeof value.evaluationTypeName !== 'string' ||
    typeof value.versionNumber !== 'number' ||
    !Array.isArray(value.criteria) ||
    !(typeof value.maxScore === 'number' || value.maxScore === null) ||
    typeof value.applicationDate !== 'string' ||
    typeof value.title !== 'string' ||
    !(typeof value.notes === 'string' || value.notes === null) ||
    (value.status !== 'open' && value.status !== 'closed') ||
    typeof value.createdBy !== 'string' ||
    !(typeof value.closedBy === 'string' || value.closedBy === null) ||
    !(typeof value.closedAt === 'string' || value.closedAt === null) ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string'
  ) {
    throw new Error('La API devolvió una aplicación de evaluación no válida.')
  }

  return {
    id: value.id,
    templateVersionId: value.templateVersionId,
    templateName: value.templateName,
    templateDescription: value.templateDescription,
    evaluationTypeName: value.evaluationTypeName,
    versionNumber: value.versionNumber,
    criteria: value.criteria.map(readEvaluationCriterion),
    maxScore: value.maxScore,
    applicationDate: value.applicationDate,
    title: value.title,
    notes: value.notes,
    status: value.status,
    createdBy: value.createdBy,
    closedBy: value.closedBy,
    closedAt: value.closedAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}

export async function listEvaluationTypes(signal?: AbortSignal): Promise<EvaluationType[]> {
  const payload = await request('/evaluations/types', { signal })
  if (!isRecord(payload) || !Array.isArray(payload.types)) {
    throw new Error('La API devolvió una lista de tipos de evaluación no válida.')
  }

  return payload.types.map(readEvaluationType)
}

export async function createEvaluationType(
  draft: { name: string; description: string | null },
  csrfToken: string,
): Promise<EvaluationType> {
  const payload = await request(
    '/evaluations/types',
    jsonOptions('POST', draft, csrfToken),
  )
  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readEvaluationType(payload.type)
}

export async function updateEvaluationType(
  typeId: string,
  changes: Partial<{ name: string; description: string | null; isActive: boolean }>,
  csrfToken: string,
): Promise<EvaluationType> {
  const payload = await request(
    `/evaluations/types/${encodeURIComponent(typeId)}`,
    jsonOptions('PATCH', changes, csrfToken),
  )
  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readEvaluationType(payload.type)
}

export async function listEvaluationTemplates(
  signal?: AbortSignal,
): Promise<EvaluationTemplate[]> {
  const payload = await request('/evaluations/templates', { signal })
  if (!isRecord(payload) || !Array.isArray(payload.templates)) {
    throw new Error('La API devolvió una lista de plantillas no válida.')
  }

  return payload.templates.map(readEvaluationTemplate)
}

export async function saveEvaluationTemplate(
  templateId: string | null,
  draft: {
    evaluationTypeId: string
    name: string
    description: string | null
    isActive: boolean
    criteria: EvaluationCriterionDraft[]
  },
  csrfToken: string,
): Promise<EvaluationTemplate> {
  const path = templateId
    ? `/evaluations/templates/${encodeURIComponent(templateId)}`
    : '/evaluations/templates'
  const payload = await request(
    path,
    jsonOptions(templateId ? 'PATCH' : 'POST', draft, csrfToken),
  )
  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }

  return readEvaluationTemplate(payload.template)
}

export async function listEvaluationApplications(
  filters: {
    search: string
    status: 'all' | 'open' | 'closed'
    dateFrom: string
    dateTo: string
    typeId: string
    page: number
    perPage: number
  },
  signal?: AbortSignal,
): Promise<{
  items: EvaluationApplicationSummary[]
  pagination: { page: number; perPage: number; total: number; pageCount: number }
}> {
  const query = new URLSearchParams({
    search: filters.search,
    status: filters.status,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    typeId: filters.typeId,
    page: String(filters.page),
    perPage: String(filters.perPage),
  })
  const payload = await request(`/evaluations/applications?${query}`, { signal })
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !isRecord(payload.pagination) ||
    typeof payload.pagination.page !== 'number' ||
    typeof payload.pagination.perPage !== 'number' ||
    typeof payload.pagination.total !== 'number' ||
    typeof payload.pagination.pageCount !== 'number'
  ) {
    throw new Error('La API devolvió una lista de aplicaciones no válida.')
  }

  return {
    items: payload.items.map(readEvaluationApplicationSummary),
    pagination: {
      page: payload.pagination.page,
      perPage: payload.pagination.perPage,
      total: payload.pagination.total,
      pageCount: payload.pagination.pageCount,
    },
  }
}

export async function createEvaluationApplication(
  draft: {
    templateId: string
    applicationDate: string
    title: string | null
    notes: string | null
    participantIds: string[]
  },
  csrfToken: string,
): Promise<string> {
  const payload = await request(
    '/evaluations/applications',
    jsonOptions('POST', draft, csrfToken),
  )
  if (!isRecord(payload) || typeof payload.applicationId !== 'string') {
    throw new Error('La API devolvió una aplicación no válida.')
  }

  return payload.applicationId
}

export async function getEvaluationApplication(
  applicationId: string,
  signal?: AbortSignal,
): Promise<{ application: EvaluationApplication; participants: EvaluationParticipant[] }> {
  const payload = await request(
    `/evaluations/applications/${encodeURIComponent(applicationId)}`,
    { signal },
  )
  if (!isRecord(payload) || !Array.isArray(payload.participants)) {
    throw new Error('La API devolvió una aplicación no válida.')
  }

  const participants = payload.participants.map((participant): EvaluationParticipant => {
    if (
      !isRecord(participant) ||
      typeof participant.resultId !== 'string' ||
      typeof participant.monaguilloId !== 'string' ||
      typeof participant.fullName !== 'string' ||
      typeof participant.isActive !== 'boolean'
    ) {
      throw new Error('La API devolvió un participante no válido.')
    }

    return {
      resultId: participant.resultId,
      monaguilloId: participant.monaguilloId,
      fullName: participant.fullName,
      isActive: participant.isActive,
      result: readEvaluationResult(participant.result),
    }
  })

  return {
    application: readEvaluationApplication(payload.application),
    participants,
  }
}

export async function updateEvaluationApplication(
  applicationId: string,
  changes: Partial<{ applicationDate: string; title: string | null; notes: string | null }>,
  csrfToken: string,
): Promise<void> {
  await request(
    `/evaluations/applications/${encodeURIComponent(applicationId)}`,
    jsonOptions('PATCH', changes, csrfToken),
  )
}

export async function setEvaluationApplicationStatus(
  applicationId: string,
  status: 'open' | 'closed',
  csrfToken: string,
): Promise<void> {
  await request(
    `/evaluations/applications/${encodeURIComponent(applicationId)}/status`,
    jsonOptions('PATCH', { status }, csrfToken),
  )
}

export async function listActiveEvaluationMonaguillos(
  search: string,
  signal?: AbortSignal,
): Promise<Array<{ id: string; fullName: string }>> {
  const query = new URLSearchParams({ search })
  const payload = await request(`/evaluations/monaguillos?${query}`, { signal })
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error('La API devolvió participantes no válidos.')
  }

  return payload.items.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.fullName !== 'string'
    ) {
      throw new Error('La API devolvió un participante no válido.')
    }

    return { id: item.id, fullName: item.fullName }
  })
}

export async function listEligibleEvaluationParticipants(
  applicationId: string,
  signal?: AbortSignal,
): Promise<Array<{ id: string; fullName: string }>> {
  const payload = await request(
    `/evaluations/applications/${encodeURIComponent(applicationId)}/eligible-participants`,
    { signal },
  )
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error('La API devolvió participantes disponibles no válidos.')
  }

  return payload.items.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.fullName !== 'string'
    ) {
      throw new Error('La API devolvió un participante disponible no válido.')
    }

    return { id: item.id, fullName: item.fullName }
  })
}

export async function addEvaluationParticipant(
  applicationId: string,
  monaguilloId: string,
  csrfToken: string,
): Promise<void> {
  await request(
    `/evaluations/applications/${encodeURIComponent(applicationId)}/participants`,
    jsonOptions('POST', { monaguilloId }, csrfToken),
  )
}

export async function saveEvaluationResult(
  applicationId: string,
  monaguilloId: string,
  changes: {
    answers?: Record<string, string | number | boolean | null>
    observation?: string | null
  },
  csrfToken: string,
): Promise<EvaluationResult> {
  const payload = await request(
    `/evaluations/applications/${encodeURIComponent(applicationId)}/participants/${encodeURIComponent(monaguilloId)}/result`,
    jsonOptions('PATCH', changes, csrfToken),
  )
  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta de resultado no válida.')
  }

  return readEvaluationResult(payload.result)
}

export async function getEvaluationStatistics(
  dateFrom: string,
  dateTo: string,
  signal?: AbortSignal,
): Promise<EvaluationStatistics> {
  const query = new URLSearchParams({ dateFrom, dateTo })
  const payload = await request(`/evaluations/statistics?${query}`, { signal })
  if (
    !isRecord(payload) ||
    !isRecord(payload.statistics) ||
    typeof payload.statistics.totalApplications !== 'number' ||
    typeof payload.statistics.totalScoredResults !== 'number' ||
    !Array.isArray(payload.statistics.versions) ||
    !Array.isArray(payload.statistics.trend)
  ) {
    throw new Error('La API devolvió estadísticas no válidas.')
  }

  const versions = payload.statistics.versions.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.templateVersionId !== 'string' ||
      typeof item.templateName !== 'string' ||
      typeof item.evaluationTypeName !== 'string' ||
      typeof item.versionNumber !== 'number' ||
      !(typeof item.maxScore === 'number' || item.maxScore === null) ||
      typeof item.applications !== 'number' ||
      typeof item.scoredResults !== 'number' ||
      !(typeof item.averageScore === 'number' || item.averageScore === null)
    ) {
      throw new Error('La API devolvió una estadística de versión no válida.')
    }
    return item as EvaluationStatistics['versions'][number]
  })
  const trend = payload.statistics.trend.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.date !== 'string' ||
      typeof item.templateVersionId !== 'string' ||
      typeof item.templateName !== 'string' ||
      typeof item.versionNumber !== 'number' ||
      typeof item.averageScore !== 'number' ||
      typeof item.scoredResults !== 'number'
    ) {
      throw new Error('La API devolvió una tendencia no válida.')
    }
    return item as EvaluationStatistics['trend'][number]
  })

  return {
    totalApplications: payload.statistics.totalApplications,
    totalScoredResults: payload.statistics.totalScoredResults,
    versions,
    trend,
  }
}

export async function getEvaluationHistory(
  monaguilloId: string,
  filters: {
    dateFrom: string
    dateTo: string
    typeId: string
    page: number
    perPage: number
  },
  signal?: AbortSignal,
): Promise<PaginatedEvaluationHistory> {
  const query = new URLSearchParams({
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    typeId: filters.typeId,
    page: String(filters.page),
    perPage: String(filters.perPage),
  })
  const payload = await request(
    `/evaluations/monaguillos/${encodeURIComponent(monaguilloId)}/history?${query}`,
    { signal },
  )
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !isRecord(payload.pagination) ||
    typeof payload.pagination.page !== 'number' ||
    typeof payload.pagination.perPage !== 'number' ||
    typeof payload.pagination.total !== 'number' ||
    typeof payload.pagination.pageCount !== 'number'
  ) {
    throw new Error('La API devolvió un historial de evaluaciones no válido.')
  }

  const items = payload.items.map((item): EvaluationHistoryItem => {
    if (
      !isRecord(item) ||
      typeof item.applicationId !== 'string' ||
      typeof item.applicationDate !== 'string' ||
      typeof item.title !== 'string' ||
      (item.status !== 'open' && item.status !== 'closed') ||
      typeof item.templateName !== 'string' ||
      typeof item.evaluationTypeName !== 'string' ||
      typeof item.versionNumber !== 'number' ||
      !(typeof item.maxScore === 'number' || item.maxScore === null) ||
      !Array.isArray(item.criteria)
    ) {
      throw new Error('La API devolvió un registro histórico no válido.')
    }
    return {
      applicationId: item.applicationId,
      applicationDate: item.applicationDate,
      title: item.title,
      status: item.status,
      templateName: item.templateName,
      evaluationTypeName: item.evaluationTypeName,
      versionNumber: item.versionNumber,
      maxScore: item.maxScore,
      criteria: item.criteria.map(readEvaluationCriterion),
      result: readEvaluationResult(item.result),
    }
  })

  return {
    items,
    pagination: {
      page: payload.pagination.page,
      perPage: payload.pagination.perPage,
      total: payload.pagination.total,
      pageCount: payload.pagination.pageCount,
    },
  }
}

function readCelebrationCatalogItem(value: unknown): CelebrationCatalogItem {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    !(typeof value.description === 'string' || value.description === null) ||
    typeof value.isActive !== 'boolean'
  ) {
    throw new Error('La API devolvió un elemento del catálogo de celebraciones no válido.')
  }
  return {
    id: value.id,
    name: value.name,
    description: value.description,
    isActive: value.isActive,
  }
}

function readCelebrationSummary(value: unknown): CelebrationSummary {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.celebrationTypeId !== 'string' ||
    typeof value.typeName !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.eventDate !== 'string' ||
    typeof value.startTime !== 'string' ||
    !(typeof value.endTime === 'string' || value.endTime === null) ||
    (value.status !== 'scheduled' && value.status !== 'completed' && value.status !== 'cancelled') ||
    typeof value.roleCount !== 'number' ||
    typeof value.requiredPositions !== 'number' ||
    typeof value.assignedPositions !== 'number' ||
    typeof value.vacantPositions !== 'number'
  ) {
    throw new Error('La API devolvió una celebración no válida.')
  }
  return {
    id: value.id,
    celebrationTypeId: value.celebrationTypeId,
    typeName: value.typeName,
    title: value.title,
    eventDate: value.eventDate,
    startTime: value.startTime,
    endTime: value.endTime,
    status: value.status,
    roleCount: value.roleCount,
    requiredPositions: value.requiredPositions,
    assignedPositions: value.assignedPositions,
    vacantPositions: value.vacantPositions,
  }
}

function readCelebrationAssignment(value: unknown): CelebrationAssignment {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.monaguilloId !== 'string' ||
    typeof value.monaguilloName !== 'string' ||
    typeof value.roleName !== 'string' ||
    typeof value.positionNumber !== 'number' ||
    (value.assignmentType !== 'titular' && value.assignmentType !== 'suplente') ||
    !(typeof value.notes === 'string' || value.notes === null) ||
    typeof value.assignedAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    !(typeof value.assignedByName === 'string' || value.assignedByName === null) ||
    !(typeof value.updatedByName === 'string' || value.updatedByName === null)
  ) {
    throw new Error('La API devolvió una asignación de celebración no válida.')
  }
  return {
    id: value.id,
    monaguilloId: value.monaguilloId,
    monaguilloName: value.monaguilloName,
    roleName: value.roleName,
    positionNumber: value.positionNumber,
    assignmentType: value.assignmentType,
    notes: value.notes,
    assignedAt: value.assignedAt,
    updatedAt: value.updatedAt,
    assignedByName: value.assignedByName,
    updatedByName: value.updatedByName,
  }
}

function readCelebrationDetail(value: unknown): CelebrationDetail {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.celebrationTypeId !== 'string' ||
    typeof value.typeName !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.eventDate !== 'string' ||
    typeof value.startTime !== 'string' ||
    !(typeof value.endTime === 'string' || value.endTime === null) ||
    !(typeof value.notes === 'string' || value.notes === null) ||
    (value.status !== 'scheduled' && value.status !== 'completed' && value.status !== 'cancelled') ||
    typeof value.version !== 'number' ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    !(typeof value.createdByName === 'string' || value.createdByName === null) ||
    !(typeof value.updatedByName === 'string' || value.updatedByName === null) ||
    !Array.isArray(value.requirements) ||
    typeof value.requiredPositions !== 'number' ||
    typeof value.assignedPositions !== 'number' ||
    typeof value.vacantPositions !== 'number'
  ) {
    throw new Error('La API devolvió el detalle de celebración no válido.')
  }
  const requirements = value.requirements.map((requirement): CelebrationRequirement => {
    if (
      !isRecord(requirement) ||
      typeof requirement.id !== 'string' ||
      typeof requirement.roleId !== 'string' ||
      typeof requirement.roleName !== 'string' ||
      typeof requirement.requiredCount !== 'number' ||
      typeof requirement.assignedCount !== 'number' ||
      typeof requirement.vacantCount !== 'number' ||
      !Array.isArray(requirement.positions)
    ) {
      throw new Error('La API devolvió los puestos requeridos no válidos.')
    }
    const positions = requirement.positions.map((position): CelebrationPosition => {
      if (
        !isRecord(position) ||
        typeof position.positionNumber !== 'number' ||
        !(position.titular === null || isRecord(position.titular)) ||
        !(position.substitute === null || isRecord(position.substitute)) ||
        typeof position.isVacant !== 'boolean'
      ) {
        throw new Error('La API devolvió un puesto de celebración no válido.')
      }
      return {
        positionNumber: position.positionNumber,
        titular: position.titular === null ? null : readCelebrationAssignment(position.titular),
        substitute: position.substitute === null
          ? null
          : readCelebrationAssignment(position.substitute),
        isVacant: position.isVacant,
      }
    })
    return {
      id: requirement.id,
      roleId: requirement.roleId,
      roleName: requirement.roleName,
      requiredCount: requirement.requiredCount,
      assignedCount: requirement.assignedCount,
      vacantCount: requirement.vacantCount,
      positions,
    }
  })
  return {
    id: value.id,
    celebrationTypeId: value.celebrationTypeId,
    typeName: value.typeName,
    title: value.title,
    eventDate: value.eventDate,
    startTime: value.startTime,
    endTime: value.endTime,
    notes: value.notes,
    status: value.status,
    version: value.version,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    createdByName: value.createdByName,
    updatedByName: value.updatedByName,
    requirements,
    requiredPositions: value.requiredPositions,
    assignedPositions: value.assignedPositions,
    vacantPositions: value.vacantPositions,
  }
}

export async function listCelebrationTypes(signal?: AbortSignal): Promise<CelebrationCatalogItem[]> {
  const payload = await request('/celebrations/types', { signal })
  if (!isRecord(payload) || !Array.isArray(payload.types)) {
    throw new Error('La API devolvió una lista de tipos de celebración no válida.')
  }
  return payload.types.map(readCelebrationCatalogItem)
}

export async function saveCelebrationType(
  typeId: string | null,
  data: { name: string; description: string | null; isActive?: boolean },
  csrfToken: string,
): Promise<CelebrationCatalogItem> {
  const payload = await request(
    typeId ? `/celebrations/types/${encodeURIComponent(typeId)}` : '/celebrations/types',
    jsonOptions(typeId ? 'PATCH' : 'POST', data, csrfToken),
  )
  if (!isRecord(payload)) throw new Error('La API no confirmó el tipo de celebración.')
  return readCelebrationCatalogItem(payload.type)
}

export async function listCelebrationRoles(signal?: AbortSignal): Promise<CelebrationCatalogItem[]> {
  const payload = await request('/celebrations/roles', { signal })
  if (!isRecord(payload) || !Array.isArray(payload.roles)) {
    throw new Error('La API devolvió una lista de roles no válida.')
  }
  return payload.roles.map(readCelebrationCatalogItem)
}

export async function saveCelebrationRole(
  roleId: string | null,
  data: { name: string; description: string | null; isActive?: boolean },
  csrfToken: string,
): Promise<CelebrationCatalogItem> {
  const payload = await request(
    roleId ? `/celebrations/roles/${encodeURIComponent(roleId)}` : '/celebrations/roles',
    jsonOptions(roleId ? 'PATCH' : 'POST', data, csrfToken),
  )
  if (!isRecord(payload)) throw new Error('La API no confirmó el rol litúrgico.')
  return readCelebrationCatalogItem(payload.role)
}

export async function listCelebrations(
  filters: {
    search: string
    status: 'all' | CelebrationStatus
    typeId: string
    dateFrom: string
    dateTo: string
    page: number
    perPage: number
  },
  signal?: AbortSignal,
): Promise<{
  items: CelebrationSummary[]
  pagination: { page: number; perPage: number; total: number; pageCount: number }
}> {
  const query = new URLSearchParams({
    search: filters.search,
    status: filters.status,
    typeId: filters.typeId,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    page: String(filters.page),
    perPage: String(filters.perPage),
  })
  const payload = await request(`/celebrations?${query}`, { signal })
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !isRecord(payload.pagination) ||
    typeof payload.pagination.page !== 'number' ||
    typeof payload.pagination.perPage !== 'number' ||
    typeof payload.pagination.total !== 'number' ||
    typeof payload.pagination.pageCount !== 'number'
  ) {
    throw new Error('La API devolvió una lista de celebraciones no válida.')
  }
  return {
    items: payload.items.map(readCelebrationSummary),
    pagination: {
      page: payload.pagination.page,
      perPage: payload.pagination.perPage,
      total: payload.pagination.total,
      pageCount: payload.pagination.pageCount,
    },
  }
}

export async function createCelebration(
  data: {
    celebrationTypeId: string
    title: string
    eventDate: string
    startTime: string
    endTime: string | null
    notes: string | null
    requirements: Array<{ roleId: string; requiredCount: number }>
  },
  csrfToken: string,
): Promise<string> {
  const payload = await request('/celebrations', jsonOptions('POST', data, csrfToken))
  if (!isRecord(payload) || !isRecord(payload.celebration) || typeof payload.celebration.id !== 'string') {
    throw new Error('La API no confirmó la celebración.')
  }
  return payload.celebration.id
}

export async function getCelebration(
  celebrationId: string,
  signal?: AbortSignal,
): Promise<CelebrationDetail> {
  return readCelebrationDetail(
    await request(`/celebrations/${encodeURIComponent(celebrationId)}`, { signal }),
  )
}

export async function updateCelebration(
  celebrationId: string,
  data: {
    celebrationTypeId: string
    title: string
    eventDate: string
    startTime: string
    endTime: string | null
    notes: string | null
  },
  csrfToken: string,
): Promise<void> {
  await request(
    `/celebrations/${encodeURIComponent(celebrationId)}`,
    jsonOptions('PATCH', data, csrfToken),
  )
}

export async function setCelebrationStatus(
  celebrationId: string,
  status: CelebrationStatus,
  csrfToken: string,
): Promise<void> {
  await request(
    `/celebrations/${encodeURIComponent(celebrationId)}/status`,
    jsonOptions('PATCH', { status }, csrfToken),
  )
}

export async function updateCelebrationRequirements(
  celebrationId: string,
  requirements: Array<{ roleId: string; requiredCount: number }>,
  csrfToken: string,
): Promise<void> {
  await request(
    `/celebrations/${encodeURIComponent(celebrationId)}/requirements`,
    jsonOptions('PATCH', { requirements }, csrfToken),
  )
}

export async function listEligibleCelebrationMonaguillos(
  search: string,
  signal?: AbortSignal,
): Promise<Array<{ id: string; fullName: string }>> {
  const query = new URLSearchParams({ search })
  const payload = await request(`/celebrations/monaguillos?${query}`, { signal })
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error('La API devolvió la lista de monaguillos no válida.')
  }
  return payload.items.map((item) => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.fullName !== 'string') {
      throw new Error('La API devolvió un monaguillo no válido.')
    }
    return { id: item.id, fullName: item.fullName }
  })
}

export async function createCelebrationAssignment(
  celebrationId: string,
  data: {
    roleId: string
    positionNumber: number
    assignmentType: CelebrationAssignmentType
    monaguilloId: string
    notes: string | null
    confirmConflict: boolean
  },
  csrfToken: string,
): Promise<void> {
  const payload = await request(
    `/celebrations/${encodeURIComponent(celebrationId)}/assignments`,
    jsonOptions('POST', data, csrfToken),
  )
  if (!isRecord(payload) || typeof payload.assignmentId !== 'string') {
    throw new Error('La API no confirmó la asignación.')
  }
}

export async function removeCelebrationAssignment(
  celebrationId: string,
  assignmentId: string,
  csrfToken: string,
): Promise<void> {
  await request(
    `/celebrations/${encodeURIComponent(celebrationId)}/assignments/${encodeURIComponent(assignmentId)}`,
    {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  )
}

export async function getCelebrationHistory(
  monaguilloId: string,
  filters: {
    dateFrom: string
    dateTo: string
    typeId: string
    page: number
    perPage: number
  },
  signal?: AbortSignal,
): Promise<PaginatedCelebrationHistory> {
  const query = new URLSearchParams({
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    typeId: filters.typeId,
    page: String(filters.page),
    perPage: String(filters.perPage),
  })
  const payload = await request(
    `/celebrations/monaguillos/${encodeURIComponent(monaguilloId)}/history?${query}`,
    { signal },
  )
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !isRecord(payload.pagination) ||
    typeof payload.pagination.page !== 'number' ||
    typeof payload.pagination.perPage !== 'number' ||
    typeof payload.pagination.total !== 'number' ||
    typeof payload.pagination.pageCount !== 'number'
  ) {
    throw new Error('La API devolvió el historial de celebraciones no válido.')
  }
  const items = payload.items.map((item): CelebrationHistoryItem => {
    if (
      !isRecord(item) ||
      typeof item.celebrationId !== 'string' ||
      typeof item.eventDate !== 'string' ||
      typeof item.title !== 'string' ||
      typeof item.typeName !== 'string' ||
      typeof item.roleName !== 'string' ||
      (item.assignmentType !== 'titular' && item.assignmentType !== 'suplente') ||
      typeof item.positionNumber !== 'number' ||
      (item.status !== 'scheduled' && item.status !== 'completed' && item.status !== 'cancelled')
    ) {
      throw new Error('La API devolvió un registro de historial no válido.')
    }
    return {
      celebrationId: item.celebrationId,
      eventDate: item.eventDate,
      title: item.title,
      typeName: item.typeName,
      roleName: item.roleName,
      assignmentType: item.assignmentType,
      positionNumber: item.positionNumber,
      status: item.status,
    }
  })
  return {
    items,
    pagination: {
      page: payload.pagination.page,
      perPage: payload.pagination.perPage,
      total: payload.pagination.total,
      pageCount: payload.pagination.pageCount,
    },
  }
}

export async function getMassScheduleHistory(
  monaguilloId: string,
  signal?: AbortSignal,
): Promise<MassScheduleHistoryPeriod[]> {
  const payload = await request(
    `/mass-schedules/monaguillos/${encodeURIComponent(monaguilloId)}/history`,
    { signal },
  )

  if (!isRecord(payload) || !Array.isArray(payload.periods)) {
    throw new Error('La API devolvió el historial de horarios no válido.')
  }

  return payload.periods.map((period): MassScheduleHistoryPeriod => {
    if (
      !isRecord(period) ||
      typeof period.id !== 'string' ||
      typeof period.validFrom !== 'string' ||
      (typeof period.validTo !== 'string' && period.validTo !== null) ||
      !isMassScheduleHistoryState(period.state) ||
      !Array.isArray(period.schedules)
    ) {
      throw new Error('La API devolvió un periodo de horarios no válido.')
    }

    const schedules = period.schedules.map((schedule) => {
      if (
        !isRecord(schedule) ||
        typeof schedule.id !== 'string' ||
        typeof schedule.serviceId !== 'string' ||
        typeof schedule.serviceName !== 'string' ||
        typeof schedule.weekday !== 'number' ||
        typeof schedule.serviceTime !== 'string' ||
        typeof schedule.status !== 'string'
      ) {
        throw new Error('La API devolvió un horario no válido.')
      }

      return {
        id: schedule.id,
        serviceId: schedule.serviceId,
        serviceName: schedule.serviceName,
        weekday: schedule.weekday,
        serviceTime: schedule.serviceTime,
        status: schedule.status,
      }
    })

    return {
      id: period.id,
      validFrom: period.validFrom,
      validTo: period.validTo,
      state: period.state,
      schedules,
    }
  })
}

function isMassScheduleService(value: unknown): value is MassScheduleService {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (typeof value.description === 'string' || value.description === null) &&
    typeof value.isActive === 'boolean' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  )
}

function readMassScheduleService(value: unknown): MassScheduleService {
  if (!isMassScheduleService(value)) {
    throw new Error('La API devolvió un tipo de servicio no válido.')
  }
  return value
}

function isMassSchedulePeriod(value: unknown): value is MassSchedulePeriod {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.validFrom === 'string' &&
    (typeof value.validTo === 'string' || value.validTo === null) &&
    (typeof value.copyFromPeriodId === 'string' || value.copyFromPeriodId === null) &&
    isMassSchedulePeriodState(value.state) &&
    (typeof value.scheduleCount === 'number' || value.scheduleCount === null) &&
    (typeof value.monaguilloCount === 'number' || value.monaguilloCount === null) &&
    typeof value.createdAt === 'string'
  )
}

function readMassSchedulePeriod(value: unknown): MassSchedulePeriod {
  if (!isMassSchedulePeriod(value)) {
    throw new Error('La API devolvió un periodo de horarios no válido.')
  }
  return value
}

function isMassScheduleAssignment(value: unknown): value is MassScheduleAssignment {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.monaguilloId === 'string' &&
    typeof value.fullName === 'string' &&
    typeof value.monaguilloIsActive === 'boolean' &&
    typeof value.serviceId === 'string' &&
    typeof value.serviceName === 'string' &&
    (typeof value.weekday === 'number' || value.weekday === null) &&
    (typeof value.serviceTime === 'string' || value.serviceTime === null) &&
    typeof value.status === 'string'
  )
}

function readMassScheduleAssignment(value: unknown): MassScheduleAssignment {
  if (!isMassScheduleAssignment(value)) {
    throw new Error('La API devolvió una asignación de horario no válida.')
  }
  return value
}

export async function listMassScheduleServices(
  signal?: AbortSignal,
): Promise<MassScheduleService[]> {
  const payload = await request('/mass-schedules/services', { signal })
  if (!isRecord(payload) || !Array.isArray(payload.services)) {
    throw new Error('La API devolvió los tipos de servicio no válidos.')
  }
  return payload.services.map(readMassScheduleService)
}

export async function saveMassScheduleService(
  input: { id?: string; name: string; description: string | null; isActive?: boolean },
  csrfToken: string,
): Promise<MassScheduleService> {
  const serviceId = input.id
  const isUpdate = serviceId !== undefined
  const payload = await request(
    isUpdate
      ? `/mass-schedules/services/${encodeURIComponent(serviceId)}`
      : '/mass-schedules/services',
    jsonOptions(
      isUpdate ? 'PATCH' : 'POST',
      isUpdate
        ? { name: input.name, description: input.description, isActive: input.isActive }
        : { name: input.name, description: input.description },
      csrfToken,
    ),
  )
  if (!isRecord(payload)) {
    throw new Error('La API devolvió una respuesta no válida.')
  }
  return readMassScheduleService(payload.service)
}

export async function listMassSchedulePeriods(
  signal?: AbortSignal,
): Promise<MassSchedulePeriod[]> {
  const payload = await request('/mass-schedules/periods', { signal })
  if (!isRecord(payload) || !Array.isArray(payload.periods)) {
    throw new Error('La API devolvió los periodos de horarios no válidos.')
  }
  return payload.periods.map(readMassSchedulePeriod)
}

export async function getCurrentMassSchedule(
  filters: MassScheduleFilters,
  signal?: AbortSignal,
): Promise<CurrentMassSchedule> {
  const query = new URLSearchParams({
    weekday: filters.weekday === null ? '' : String(filters.weekday),
    serviceId: filters.serviceId,
    time: filters.time,
    memberStatus: filters.memberStatus,
    search: filters.search,
  })
  const payload = await request(`/mass-schedules?${query}`, { signal })
  if (
    !isRecord(payload) ||
    (payload.period !== null && !isMassSchedulePeriod(payload.period)) ||
    !Array.isArray(payload.assignments) ||
    !Array.isArray(payload.unassigned)
  ) {
    throw new Error('La API devolvió el horario vigente no válido.')
  }
  const unassigned = payload.unassigned.map((member) => {
    if (!isRecord(member) || typeof member.id !== 'string' || typeof member.fullName !== 'string') {
      throw new Error('La API devolvió un monaguillo no válido.')
    }
    return { id: member.id, fullName: member.fullName }
  })
  return {
    period: payload.period === null ? null : readMassSchedulePeriod(payload.period),
    assignments: payload.assignments.map(readMassScheduleAssignment),
    unassigned,
  }
}

export async function getMassSchedulePeriod(
  periodId: string,
  signal?: AbortSignal,
): Promise<{ period: MassSchedulePeriod; assignments: MassScheduleAssignment[] }> {
  const payload = await request(
    `/mass-schedules/periods/${encodeURIComponent(periodId)}`,
    { signal },
  )
  if (!isRecord(payload) || !Array.isArray(payload.assignments)) {
    throw new Error('La API devolvió el detalle del periodo no válido.')
  }
  return {
    period: readMassSchedulePeriod(payload.period),
    assignments: payload.assignments.map(readMassScheduleAssignment),
  }
}

export async function listActiveMassScheduleMembers(
  signal?: AbortSignal,
): Promise<MassScheduleMember[]> {
  const payload = await request('/mass-schedules/monaguillos', { signal })
  if (!isRecord(payload) || !Array.isArray(payload.monaguillos)) {
    throw new Error('La API devolvió la lista de monaguillos no válida.')
  }
  return payload.monaguillos.map((member) => {
    if (!isRecord(member) || typeof member.id !== 'string' || typeof member.fullName !== 'string') {
      throw new Error('La API devolvió un monaguillo no válido.')
    }
    return { id: member.id, fullName: member.fullName }
  })
}

export async function createMassSchedulePeriod(
  input: {
    validFrom: string
    validTo: string | null
    copyFromPeriodId: string | null
    changes: MassScheduleMemberChange[]
  },
  csrfToken: string,
): Promise<{ period: MassSchedulePeriod; copiedCount: number; changedMonaguillos: number }> {
  const payload = await request(
    '/mass-schedules/periods',
    jsonOptions('POST', input, csrfToken),
  )
  if (
    !isRecord(payload) ||
    !isMassSchedulePeriod(payload.period) ||
    typeof payload.copiedCount !== 'number' ||
    typeof payload.changedMonaguillos !== 'number'
  ) {
    throw new Error('La API devolvió el nuevo periodo no válido.')
  }
  return {
    period: payload.period,
    copiedCount: payload.copiedCount,
    changedMonaguillos: payload.changedMonaguillos,
  }
}

export async function updateMassSchedulePeriod(
  periodId: string,
  input: {
    validFrom: string
    validTo: string | null
    changes: MassScheduleMemberChange[]
  },
  csrfToken: string,
): Promise<{
  period: MassSchedulePeriod
  assignments: MassScheduleAssignment[]
  changedMonaguillos: number
}> {
  const payload = await request(
    `/mass-schedules/periods/${encodeURIComponent(periodId)}`,
    jsonOptions('PATCH', input, csrfToken),
  )
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.assignments) ||
    typeof payload.changedMonaguillos !== 'number'
  ) {
    throw new Error('La API devolvió los cambios del periodo en un formato no válido.')
  }
  return {
    period: readMassSchedulePeriod(payload.period),
    assignments: payload.assignments.map(readMassScheduleAssignment),
    changedMonaguillos: payload.changedMonaguillos,
  }
}

export async function deleteMassSchedulePeriod(
  periodId: string,
  csrfToken: string,
): Promise<void> {
  const payload = await request(
    `/mass-schedules/periods/${encodeURIComponent(periodId)}`,
    {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  )
  if (
    !isRecord(payload) ||
    payload.deleted !== true ||
    payload.id !== periodId
  ) {
    throw new Error('La API no confirmó la eliminación del periodo.')
  }
}

export async function listAuditEvents(
  filters: {
    module: string
    action: string
    userId: string
    dateFrom: string
    dateTo: string
    page: number
    perPage: number
  },
  signal?: AbortSignal,
): Promise<AuditResponse> {
  const query = new URLSearchParams({
    page: String(filters.page),
    perPage: String(filters.perPage),
  })
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === 'string' && value !== '') {
      query.set(key, value)
    }
  }

  const payload = await request(`/audit?${query}`, { signal })
  if (!isAuditResponse(payload)) {
    throw new Error('La API devolvió un historial de auditoría no válido.')
  }

  return payload
}
