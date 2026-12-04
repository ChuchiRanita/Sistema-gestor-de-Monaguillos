export type SectionId =
  | 'home'
  | 'monaguillos'
  | 'attendance'
  | 'evaluations'
  | 'celebrations'
  | 'services'
  | 'users'
  | 'audit'
  | 'settings'

export interface NavigationItem {
  id: SectionId
  label: string
  description: string
  permission?: string
}

export const navigationItems: NavigationItem[] = [
  {
    id: 'home',
    label: 'Inicio',
    description: 'Resumen de la coordinación y accesos rápidos.',
  },
  {
    id: 'monaguillos',
    label: 'Monaguillos',
    description: 'Expedientes e historial de participación.',
    permission: 'monaguillos.read',
  },
  {
    id: 'attendance',
    label: 'Asistencias',
    description: 'Sesiones de asistencia y sus registros.',
    permission: 'attendance.read',
  },
  {
    id: 'evaluations',
    label: 'Evaluaciones',
    description: 'Tipos, aplicaciones y resultados de evaluaciones.',
    permission: 'evaluations.read',
  },
  {
    id: 'celebrations',
    label: 'Celebraciones',
    description: 'Celebraciones, roles y asignaciones.',
    permission: 'celebrations.read',
  },
  {
    id: 'services',
    label: 'Horarios de misa',
    description: 'Horarios habituales, periodos y tipos de servicio litúrgico.',
    permission: 'mass_schedules.read',
  },
  {
    id: 'users',
    label: 'Usuarios',
    description: 'Cuentas de operadores, roles y acceso.',
    permission: 'users.read',
  },
  {
    id: 'audit',
    label: 'Auditoría',
    description: 'Historial de acciones importantes del sistema.',
    permission: 'audit.read',
  },
  {
    id: 'settings',
    label: 'Configuración',
    description: 'Catálogos y opciones de la coordinación.',
    permission: 'catalogs.manage',
  },
]

export function getVisibleNavigation(
  permissions: readonly string[],
): NavigationItem[] {
  return navigationItems.filter(
    (item) => item.permission === undefined || permissions.includes(item.permission),
  )
}

export function getSection(sectionId: SectionId): NavigationItem {
  const section = navigationItems.find((item) => item.id === sectionId)

  if (!section) {
    throw new Error(`Unknown application section: ${sectionId}`)
  }

  return section
}
