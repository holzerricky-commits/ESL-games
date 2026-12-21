/**
 * Pure wording and formatting for class cards. No lifecycle rules live here:
 * callers resolve the state, and these helpers only name and format it.
 */

import type { TodayClassTeachingState } from '@/lib/students/class-schedule-lifecycle'

export type ClassChipTone = 'info' | 'live' | 'ok' | 'warn' | 'bad' | 'quiet'

export type ClassChip = { label: string; tone: ClassChipTone }

/**
 * Lifecycle chip for a class that has not ended, or the Dashboard "done" state.
 * A class that is still far from its start reads Planned or Prepared (from the stored
 * status). Once it is near, live, or over, the teaching state names it instead.
 */
export function classLifecycleChip(state: TodayClassTeachingState, sessionStatus?: string): ClassChip {
  switch (state) {
    case 'upcoming':
      return sessionStatus === 'prepared'
        ? { label: 'Prepared', tone: 'info' }
        : { label: 'Planned', tone: 'info' }
    case 'starting':
      return { label: 'Soon', tone: 'info' }
    case 'live':
      return { label: 'Live', tone: 'live' }
    case 'grace':
      return { label: 'Grace', tone: 'live' }
    case 'ending':
      return { label: 'Ending', tone: 'live' }
    case 'done':
      return { label: 'Completed', tone: 'ok' }
    case 'missed':
      return { label: 'No show', tone: 'bad' }
    case 'cancelled':
      return { label: 'Cancelled', tone: 'bad' }
  }
}

/** Outcome chip for an ended class (completed, no show, cancelled). */
export function classOutcomeChip(status: string): ClassChip {
  if (status === 'completed') return { label: 'Completed', tone: 'ok' }
  if (status === 'missed') return { label: 'No show', tone: 'bad' }
  if (status === 'cancelled') return { label: 'Cancelled', tone: 'bad' }
  return { label: status, tone: 'quiet' }
}

/** Trial or gift, from existing fields only. A trial wins over a gift price. */
export function classTypeLabel(session: { demo?: boolean; chargeUsdCents?: number }): string | null {
  if (session.demo) return 'Trial'
  if (session.chargeUsdCents === 0) return 'Gift'
  return null
}

/**
 * "Prepared" as quiet meta text. Only used once the chip no longer says it (Soon and later);
 * a far-out prepared class already carries a Prepared chip.
 */
export function classPrepLabel(status: string, state?: TodayClassTeachingState): string | null {
  if (status !== 'prepared') return null
  return state === 'upcoming' ? null : 'Prepared'
}

function validDate(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

/** "Sun, Dec 20" */
export function formatClassDay(iso: string | null | undefined): string {
  const date = validDate(iso)
  if (!date) return iso ?? ''
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

/** "4:00 PM" */
export function formatClassClock(iso: string | null | undefined): string {
  const date = validDate(iso)
  if (!date) return iso ?? ''
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function formatClassDuration(durationMin: number | null | undefined): string {
  return typeof durationMin === 'number' && Number.isFinite(durationMin) && durationMin > 0
    ? `${durationMin} min`
    : ''
}

/** Dot-joined meta line parts; empty parts are dropped. */
export function joinMeta(parts: ReadonlyArray<string | null | undefined | false>): string {
  return parts.filter((part): part is string => Boolean(part && part.trim())).join(' · ')
}

/** "Ended 5:02 PM · 45 min", or "Scheduled 4:00 PM · 45 min" when it never started. */
export function formatEndedMeta(session: {
  classEndedAt?: string
  scheduledFor: string
  durationMin?: number
}): string {
  const when = session.classEndedAt
    ? `Ended ${formatClassClock(session.classEndedAt)}`
    : `Scheduled ${formatClassClock(session.scheduledFor)}`
  return joinMeta([when, formatClassDuration(session.durationMin)])
}

/** "Ended 5:02 PM" when the class actually ended, otherwise empty (the shared line already has the scheduled time). */
export function formatEndedAt(session: { classEndedAt?: string }): string {
  return session.classEndedAt ? `Ended ${formatClassClock(session.classEndedAt)}` : ''
}
export function homeworkReviewRowLabel(title: string): string {
  const text = title.trim()
  return text ? `Review homework: ${text}` : 'Review homework'
}

type OutcomeItem = { status?: string; skipDisposition?: string }

/**
 * "4 of 5 planned done". Only when the class ended with plan outcomes recorded;
 * a plan where nothing was ever marked says nothing instead of "0 of 5".
 */
export function summarizePlanOutcomes(
  items: ReadonlyArray<OutcomeItem> | null | undefined,
  sessionStatus: string,
): string | null {
  if (sessionStatus !== 'completed') return null
  const rows = items ?? []
  if (rows.length === 0) return null
  if (rows.every((item) => !item.status || item.status === 'not_started')) return null
  const done = rows.filter((item) => item.status === 'completed').length
  return `${done} of ${rows.length} planned done`
}

/** Short outcome note for one plan row on an ended class. Empty when none was recorded. */
export function planOutcomeLabel(item: OutcomeItem): string {
  switch (item.status) {
    case 'completed':
      return 'Done'
    case 'skipped':
      return item.skipDisposition === 'revisit_later' ? 'Skipped · revisit later' : 'Skipped'
    case 'not_reached':
      return 'Not reached'
    case 'carried_over':
      return 'Carried over'
    case 'in_progress':
      return 'Not finished'
    default:
      return ''
  }
}

type NumberedSession = { id: string; scheduledFor: string; status: string }

/**
 * Class numbers, ClassIn style, derived from the student's class order.
 * Cancelled and no-show classes do not get a number and do not count.
 * When a stored course model exists, only this function needs to change.
 */
export function buildClassNumberMap(sessions: ReadonlyArray<NumberedSession> | null | undefined): Map<string, number> {
  const counted = (sessions ?? [])
    .filter((session) => session.status !== 'cancelled' && session.status !== 'missed')
    .map((session) => ({ id: session.id, ms: new Date(session.scheduledFor).getTime() }))
    .sort((a, b) => {
      const left = Number.isFinite(a.ms) ? a.ms : Number.MAX_SAFE_INTEGER
      const right = Number.isFinite(b.ms) ? b.ms : Number.MAX_SAFE_INTEGER
      return left - right || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    })
  const numbers = new Map<string, number>()
  counted.forEach((session, index) => numbers.set(session.id, index + 1))
  return numbers
}

export function classNumberFor(
  sessions: ReadonlyArray<NumberedSession> | null | undefined,
  sessionId: string,
): number | null {
  return buildClassNumberMap(sessions).get(sessionId) ?? null
}

const EMPTY_COURSE_LABELS = new Set(['', '—', '-', 'No book assigned'])

/** "Wonders 2 · Class 14". Falls back to the course, the number, then the given fallback. */
export function classCardTitle(
  courseLabel: string | null | undefined,
  classNumber: number | null | undefined,
  fallback: string,
): string {
  const course = (courseLabel ?? '').trim()
  const parts = [
    EMPTY_COURSE_LABELS.has(course) ? '' : course,
    typeof classNumber === 'number' ? `Class ${classNumber}` : '',
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : fallback
}
