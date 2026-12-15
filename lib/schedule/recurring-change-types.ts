import { normalizeClassDurationMinutes } from '@/lib/schedule/class-duration'

export type RecurringChangeScope = 'occurrence' | 'series'

export interface PendingRecurringScheduleChange {
  studentId: string
  studentName: string
  sessionId: string
  slotId: string
  targetDate: Date
  startMinute: number
  durationMinutes: number
  dayOfWeek: number
}

/**
 * Whether drag/edit of a weekly-linked class should ask “only this” vs “every week”.
 * Past / finished classes skip the prompt and apply as a single occurrence.
 */
export function shouldOfferRecurringSeriesChoice(
  session: { status: string; scheduledFor: string; durationMin?: number },
  nowMs: number = Date.now(),
): boolean {
  const status = session.status
  if (status === 'completed' || status === 'cancelled' || status === 'missed') return false
  if (status === 'in_progress') return false

  const startMs = new Date(session.scheduledFor).getTime()
  if (!Number.isFinite(startMs)) return true
  const durationMin = normalizeClassDurationMinutes(session.durationMin, 30)
  return startMs + durationMin * 60_000 > nowMs
}
