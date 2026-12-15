import { statusFilterKeyForSession, type ScheduleStatusFilterKey } from '@/lib/schedule/schedule-status-filter'
import type { TodaysClassSessionRow } from '@/lib/students/selectors'

export interface ScheduleStudentPeriodStats {
  total: number
  upcoming: number
  live: number
  completed: number
  cancelled: number
  missed: number
  rows: TodaysClassSessionRow[]
}

const EMPTY_STATS: ScheduleStudentPeriodStats = {
  total: 0,
  upcoming: 0,
  live: 0,
  completed: 0,
  cancelled: 0,
  missed: 0,
  rows: [],
}

function bump(
  stats: ScheduleStudentPeriodStats,
  key: ScheduleStatusFilterKey,
): void {
  stats[key] += 1
}

function sortSessionsByTime(rows: TodaysClassSessionRow[]): TodaysClassSessionRow[] {
  return rows.slice().sort((a, b) => {
    const aTime = new Date(a.session.scheduledFor).getTime()
    const bTime = new Date(b.session.scheduledFor).getTime()
    return (Number.isFinite(aTime) ? aTime : 0) - (Number.isFinite(bTime) ? bTime : 0)
  })
}

function tallySessionStats(rows: TodaysClassSessionRow[]): ScheduleStudentPeriodStats {
  const stats: ScheduleStudentPeriodStats = {
    total: rows.length,
    upcoming: 0,
    live: 0,
    completed: 0,
    cancelled: 0,
    missed: 0,
    rows,
  }
  for (const row of rows) {
    const key = statusFilterKeyForSession(row.session.status)
    if (key) bump(stats, key)
  }
  return stats
}

/** Aggregate all sessions in the already-scoped week/month list. */
export function buildSchedulePeriodStats(
  sessions: ReadonlyArray<TodaysClassSessionRow>,
): ScheduleStudentPeriodStats {
  return tallySessionStats(sortSessionsByTime([...sessions]))
}

/** Count unique students represented in a period session list. */
export function countUniqueStudentsInSessions(
  sessions: ReadonlyArray<TodaysClassSessionRow>,
): number {
  return new Set(sessions.map((row) => row.studentId)).size
}

/** Count one student’s sessions in the already-scoped week/month session list. */
export function buildScheduleStudentPeriodStats(
  sessions: ReadonlyArray<TodaysClassSessionRow>,
  studentId: string | null | undefined,
): ScheduleStudentPeriodStats {
  if (!studentId) return EMPTY_STATS

  const rows = sortSessionsByTime(sessions.filter((row) => row.studentId === studentId))
  return tallySessionStats(rows)
}

const BREAKDOWN_ORDER: ReadonlyArray<{ key: ScheduleStatusFilterKey; label: string }> = [
  { key: 'upcoming', label: 'upcoming' },
  { key: 'live', label: 'live' },
  { key: 'completed', label: 'completed' },
  { key: 'cancelled', label: 'cancelled' },
  { key: 'missed', label: 'missed' },
]

/** Non-zero buckets only, e.g. "5 completed · 3 cancelled · 1 upcoming". */
export function formatScheduleStudentPeriodBreakdown(stats: ScheduleStudentPeriodStats): string {
  return BREAKDOWN_ORDER.filter((row) => stats[row.key] > 0)
    .map((row) => `${stats[row.key]} ${row.label}`)
    .join(' · ')
}
