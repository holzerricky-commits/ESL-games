/**
 * Carry unfinished plan rows into the next class (A4).
 *
 * A reviewed session contributes `not_reached` rows and `skipped` rows whose
 * disposition is `revisit_later`. The source session keeps those outcomes.
 * The copy uses the same plan-item id, starts `not_started`, and records
 * `carriedFromSessionId`.
 *
 * One review places each id on at most one destination: the earliest later
 * planned or prepared session, or `pendingPlanCarryOver` when none exists.
 * A later pass skips an id that is already on another session with this
 * source, already on the destination, or already waiting. Later schedule
 * runs do not scan old reviews again.
 *
 * If the class holding a copy is cancelled, missed, or deleted, unfinished
 * copies return to the waiting list. Completed rows and permanent skips stay
 * out. The queued copy is anchored to the closed class so the next placement
 * is after that class.
 */

import {
  projectPlanItemsToPrepTimeBlocks,
  resolveSessionPlanFields,
  sanitizeClassPlanItems,
  type ClassPlanItem,
} from '@/lib/students/class-plan-item'
import type { StudentClassSession } from '@/lib/types'

const DESTINATION_STATUSES = new Set<StudentClassSession['status']>(['planned', 'prepared'])

export function isCarryEligiblePlanItem(item: ClassPlanItem): boolean {
  if (item.status === 'not_reached') return true
  return item.status === 'skipped' && item.skipDisposition === 'revisit_later'
}

function sessionInstant(session: { scheduledFor: string }): number {
  const time = Date.parse(session.scheduledFor)
  return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY
}

function planItemsOf(session: StudentClassSession): ClassPlanItem[] {
  return resolveSessionPlanFields(session).planItems ?? []
}

function hasReviewMarker(session: StudentClassSession): boolean {
  const marker = session.planReviewCompletedAt?.trim()
  return Boolean(marker && Number.isFinite(Date.parse(marker)))
}

/** Earliest later planned or prepared session. Not the source, and not a live or closed class. */
export function findCarryDestination(
  sessions: readonly StudentClassSession[],
  sourceSessionId: string,
): StudentClassSession | null {
  const source = sessions.find((session) => session.id === sourceSessionId)
  const sourceInstant = source ? sessionInstant(source) : Number.NaN
  const candidates = sessions.filter((session) => {
    if (session.id === sourceSessionId) return false
    if (!DESTINATION_STATUSES.has(session.status)) return false
    const instant = sessionInstant(session)
    if (!Number.isFinite(instant)) return false
    if (!source || !Number.isFinite(sourceInstant)) return instant >= Date.now()
    if (instant > sourceInstant) return true
    if (instant < sourceInstant) return false
    return session.id > source.id
  })
  candidates.sort((a, b) => sessionInstant(a) - sessionInstant(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return candidates[0] ?? null
}

function carriedPlanItem(item: ClassPlanItem, sourceSessionId: string): ClassPlanItem | null {
  const [copy] = sanitizeClassPlanItems([
    {
      ...item,
      status: 'not_started',
      carriedFromSessionId: sourceSessionId,
    },
  ]) ?? []
  return copy ?? null
}

function sanitizePending(raw: readonly ClassPlanItem[] | null | undefined): ClassPlanItem[] {
  if (!raw?.length) return []
  const normalized = raw.map((item) => ({ ...item, status: 'not_started' as const }))
  return (sanitizeClassPlanItems(normalized) ?? []).filter((item) => item.carriedFromSessionId)
}

function alreadyDelivered(
  sessions: readonly StudentClassSession[],
  itemId: string,
  sourceSessionId: string,
): boolean {
  return sessions.some((session) => {
    if (session.id === sourceSessionId) return false
    return planItemsOf(session).some(
      (item) => item.id === itemId && item.carriedFromSessionId === sourceSessionId,
    )
  })
}

function withCarriedPlan(session: StudentClassSession, items: ClassPlanItem[]): StudentClassSession {
  const planItems = sanitizeClassPlanItems(items)
  if (!planItems?.length) return session
  const prepTimeBlocks = projectPlanItemsToPrepTimeBlocks(planItems)
  return {
    ...session,
    status: session.status === 'planned' ? 'prepared' : session.status,
    planItems,
    prepTimeBlocks,
  }
}

/**
 * Place eligible rows from `reviewSourceId` (when that session is completed
 * and reviewed) and any pending rows. Safe to call again with the result.
 */
export function settlePlanCarryOver(input: {
  sessions: readonly StudentClassSession[]
  pending?: readonly ClassPlanItem[] | null
  reviewSourceId?: string
}): { sessions: StudentClassSession[]; pending: ClassPlanItem[] | undefined } {
  const sessions = input.sessions.slice()
  const queue = sanitizePending(input.pending)
  const reviewSourceId = input.reviewSourceId?.trim()

  if (reviewSourceId) {
    const source = sessions.find((session) => session.id === reviewSourceId)
    if (source && source.status === 'completed' && hasReviewMarker(source)) {
      for (const item of planItemsOf(source)) {
        if (!isCarryEligiblePlanItem(item)) continue
        if (queue.some((row) => row.id === item.id)) continue
        if (alreadyDelivered(sessions, item.id, source.id)) continue
        const copy = carriedPlanItem(item, source.id)
        if (copy) queue.push(copy)
      }
    }
  }

  const extras = new Map<string, ClassPlanItem[]>()
  const stillPending: ClassPlanItem[] = []
  for (const item of queue) {
    const sourceId = item.carriedFromSessionId
    if (!sourceId) continue
    if (alreadyDelivered(sessions, item.id, sourceId)) continue
    const destination = findCarryDestination(sessions, sourceId)
    if (!destination) {
      stillPending.push(item)
      continue
    }
    const bucket = extras.get(destination.id) ?? []
    const taken = new Set<string>([...planItemsOf(destination).map((row) => row.id), ...bucket.map((row) => row.id)])
    if (taken.has(item.id)) continue
    extras.set(destination.id, [...bucket, item])
  }

  const nextSessions = sessions.map((session) => {
    const added = extras.get(session.id)
    if (!added?.length) return session
    return withCarriedPlan(session, [...added, ...planItemsOf(session)])
  })

  return {
    sessions: nextSessions,
    pending: stillPending.length > 0 ? stillPending : undefined,
  }
}

const ACTIVE_PLAN_STATUSES = new Set<StudentClassSession['status']>(['planned', 'prepared', 'in_progress'])

/** Carried row that is still unfinished on the class being closed. */
export function isUnfinishedCarriedPlanItem(item: ClassPlanItem): boolean {
  if (!item.carriedFromSessionId) return false
  if (item.status === 'not_started' || item.status === 'in_progress' || item.status === 'not_reached') return true
  return item.status === 'skipped' && item.skipDisposition === 'revisit_later'
}

function onAnotherActivePlan(
  sessions: readonly StudentClassSession[],
  itemId: string,
  closingIds: ReadonlySet<string>,
): boolean {
  return sessions.some((session) => {
    if (closingIds.has(session.id)) return false
    if (!ACTIVE_PLAN_STATUSES.has(session.status)) return false
    return planItemsOf(session).some((item) => item.id === itemId)
  })
}

function carriedOnwardFrom(
  sessions: readonly StudentClassSession[],
  itemId: string,
  closedSessionId: string,
): boolean {
  return sessions.some((session) => {
    if (session.id === closedSessionId) return false
    return planItemsOf(session).some(
      (item) => item.id === itemId && item.carriedFromSessionId === closedSessionId,
    )
  })
}

/**
 * Move unfinished carried rows off a class that is closing.
 * Completed rows, permanent skips, bare skips, and ordinary rows stay.
 * Safe to call again: an id already waiting is not queued twice.
 */
export function reclaimUnfinishedCarriedPlanItems(input: {
  session: StudentClassSession
  sessions: readonly StudentClassSession[]
  pending?: readonly ClassPlanItem[] | null
  /** Other classes closed in the same save. They do not count as an active plan. */
  closingSessionIds?: ReadonlySet<string>
}): { session: StudentClassSession; pending: ClassPlanItem[] | undefined } {
  const closingIds = input.closingSessionIds ?? new Set([input.session.id])
  const queue = sanitizePending(input.pending)
  const kept: ClassPlanItem[] = []
  let removed = false

  for (const item of planItemsOf(input.session)) {
    if (!isUnfinishedCarriedPlanItem(item)) {
      kept.push(item)
      continue
    }
    if (queue.some((row) => row.id === item.id)) {
      removed = true
      continue
    }
    if (
      carriedOnwardFrom(input.sessions, item.id, input.session.id) ||
      onAnotherActivePlan(input.sessions, item.id, closingIds)
    ) {
      kept.push(item)
      continue
    }
    const copy = carriedPlanItem(item, input.session.id)
    if (!copy) {
      kept.push(item)
      continue
    }
    queue.push(copy)
    removed = true
  }

  if (!removed) {
    return { session: input.session, pending: queue.length > 0 ? queue : undefined }
  }

  const planItems = sanitizeClassPlanItems(kept)
  return {
    session: {
      ...input.session,
      planItems,
      prepTimeBlocks: projectPlanItemsToPrepTimeBlocks(planItems),
    },
    pending: queue.length > 0 ? queue : undefined,
  }
}
