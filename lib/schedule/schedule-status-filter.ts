import { SESSION_STATUS_LEGEND } from '@/lib/schedule/week-view-layout'

export type ScheduleStatusFilterKey = (typeof SESSION_STATUS_LEGEND)[number]['key']

export const ALL_SCHEDULE_STATUS_FILTER_KEYS: ReadonlyArray<ScheduleStatusFilterKey> =
  SESSION_STATUS_LEGEND.map((row) => row.key)

export function defaultScheduleStatusFilters(): Set<ScheduleStatusFilterKey> {
  return new Set(ALL_SCHEDULE_STATUS_FILTER_KEYS)
}

export function statusFilterKeyForSession(status: string): ScheduleStatusFilterKey | null {
  if (status === 'planned' || status === 'prepared') return 'upcoming'
  if (status === 'in_progress') return 'live'
  if (status === 'completed') return 'completed'
  if (status === 'cancelled') return 'cancelled'
  if (status === 'missed') return 'missed'
  return null
}

/** Empty set = no matches (dim all). Full set / matching key = focus. */
export function sessionMatchesStatusFilter(
  status: string,
  enabled: ReadonlySet<ScheduleStatusFilterKey>,
): boolean {
  if (enabled.size === 0) return false
  const key = statusFilterKeyForSession(status)
  if (!key) return false
  return enabled.has(key)
}
