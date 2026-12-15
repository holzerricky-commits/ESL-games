import type { StudentClassSession, StudentClassStatus } from '@/lib/types'

const RECAP_MAX = 140
/** Soft words shown on WELCOME / wrap — keep the start screen short. */
export const REVIEW_WORD_CAP = 3
const STREAK_SHOW_MIN = 2

const TERMINAL: StudentClassStatus[] = ['completed', 'missed', 'cancelled']

function sessionSortTime(session: StudentClassSession): number {
  const ended = session.classEndedAt ? Date.parse(session.classEndedAt) : NaN
  if (Number.isFinite(ended)) return ended
  const scheduled = Date.parse(session.scheduledFor)
  return Number.isFinite(scheduled) ? scheduled : 0
}

function newestFirst(sessions: StudentClassSession[]): StudentClassSession[] {
  return [...sessions].sort((a, b) => sessionSortTime(b) - sessionSortTime(a) || a.id.localeCompare(b.id))
}

/** Consecutive completed classes from the newest terminal class. Missed/cancelled breaks it. */
export function classroomHomeCompletedStreak(sessions: StudentClassSession[]): number {
  const terminal = newestFirst(sessions.filter((session) => TERMINAL.includes(session.status)))
  let streak = 0
  for (const session of terminal) {
    if (session.status !== 'completed') break
    streak += 1
  }
  return streak
}

export function classroomHomeShouldShowStreak(streak: number): boolean {
  return streak >= STREAK_SHOW_MIN
}

export interface ClassroomHomeLastTime {
  recap: string | null
  reviewWords: string[]
}

/** Newest completed class that is not the open session. */
export function classroomHomePreviousCompletedClass(
  sessions: StudentClassSession[],
  currentSessionId?: string | null,
): StudentClassSession | null {
  return (
    newestFirst(
      sessions.filter(
        (session) => session.status === 'completed' && session.id !== currentSessionId,
      ),
    )[0] ?? null
  )
}

export type ClassroomHomeWelcomeWarmupScope = {
  /** Lesson pin from the previous completed class, when known. */
  lastLesson: { bookId: string; unitId: string; lessonId: string } | null
  /** Wall-clock window of that class (for vault cards touched then). */
  lastClassWindow: { startMs: number; endMs: number } | null
}

/** Scope WELCOME flashcards to the previous completed class. */
export function classroomHomeWelcomeWarmupScope(
  previous: StudentClassSession | null,
): ClassroomHomeWelcomeWarmupScope {
  if (!previous) return { lastLesson: null, lastClassWindow: null }

  const section = previous.selectedSection
  const lessonId = (section?.lessonId ?? previous.lessonContextId ?? '').trim()
  const bookId = (section?.bookId ?? '').trim()
  const unitId = (section?.unitId ?? '').trim()
  const lastLesson =
    bookId && unitId && lessonId ? { bookId, unitId, lessonId } : null

  const endMs = previous.classEndedAt ? Date.parse(previous.classEndedAt) : NaN
  const startedMs = previous.classStartedAt ? Date.parse(previous.classStartedAt) : NaN
  const scheduledMs = Date.parse(previous.scheduledFor)
  const durationMs = Math.max(1, previous.durationMin || 60) * 60_000
  const startMs = Number.isFinite(startedMs)
    ? startedMs
    : Number.isFinite(scheduledMs)
      ? scheduledMs
      : Number.isFinite(endMs)
        ? endMs - durationMs
        : NaN
  const resolvedEndMs = Number.isFinite(endMs)
    ? endMs
    : Number.isFinite(startMs)
      ? startMs + durationMs
      : NaN
  const lastClassWindow =
    Number.isFinite(startMs) && Number.isFinite(resolvedEndMs)
      ? { startMs, endMs: resolvedEndMs }
      : null

  return { lastLesson, lastClassWindow }
}

export function classroomHomeLastTime(input: {
  sessions: StudentClassSession[]
  currentSessionId?: string | null
  needsPracticeWords?: string[] | null
}): ClassroomHomeLastTime | null {
  const previous = classroomHomePreviousCompletedClass(input.sessions, input.currentSessionId)
  const recapRaw = previous?.classEndNote?.trim() ?? ''
  const recap = recapRaw ? (recapRaw.length > RECAP_MAX ? `${recapRaw.slice(0, RECAP_MAX - 1).trimEnd()}…` : recapRaw) : null
  const reviewWords: string[] = []
  const seen = new Set<string>()
  for (const raw of input.needsPracticeWords ?? []) {
    const word = raw.trim()
    if (!word) continue
    const key = word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    reviewWords.push(word)
    if (reviewWords.length >= REVIEW_WORD_CAP) break
  }
  if (!recap && reviewWords.length === 0) return null
  return { recap, reviewWords }
}
