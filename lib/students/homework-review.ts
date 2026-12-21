/**
 * Bring outstanding homework into the next class as one review row.
 *
 * Three placement states, separate from the assignment result:
 * - awaiting: status is still `assigned` and there is no queue mark. The next
 *   class receives one review row.
 * - postponed: the teacher left the row (not reached, or skip for now). The
 *   same row moves forward. Status stays `assigned`.
 * - dismissed: the teacher removed the row or skipped it permanently. It is
 *   not inserted again. Status stays `assigned` and completion stays empty.
 *
 * Opening, preparing, or showing a class does not change assignment status.
 * Status becomes `reviewed` only when the teacher records the student result.
 */

import {
  projectPlanItemsToPrepTimeBlocks,
  resolveSessionPlanFields,
  sanitizeClassPlanItems,
  type ClassPlanItem,
} from '@/lib/students/class-plan-item'
import {
  isHomeworkAssignmentId,
  type HomeworkAssignment,
  type HomeworkReviewQueue,
  type HomeworkReviewQueueState,
} from '@/lib/students/homework'
import type { StudentClassSession } from '@/lib/types'

const ACTIVE_REVIEW_STATUSES = new Set<StudentClassSession['status']>(['planned', 'prepared', 'in_progress'])
const RELEASE_REVIEW_STATUSES = new Set<StudentClassSession['status']>(['cancelled', 'missed'])

export function homeworkReviewPlanItemId(assignmentId: string): string {
  return `hwr_${assignmentId.trim()}`
}

export function sanitizeHomeworkReviewQueue(
  raw: unknown,
): Record<string, HomeworkReviewQueueState> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const next: Record<string, HomeworkReviewQueueState> = {}
  for (const [id, value] of Object.entries(raw)) {
    const assignmentId = id.trim()
    if (!isHomeworkAssignmentId(assignmentId)) continue
    if (value === 'postponed' || value === 'dismissed') next[assignmentId] = value
  }
  return Object.keys(next).length > 0 ? next : undefined
}

/** Closed assignments are not in the automatic queue. */
export function homeworkReviewQueueFor(
  assignment: HomeworkAssignment,
  queue: Record<string, HomeworkReviewQueueState> | null | undefined,
): HomeworkReviewQueue | null {
  if (assignment.status !== 'assigned') return null
  const mark = queue?.[assignment.id]
  if (mark === 'dismissed' || mark === 'postponed') return mark
  return 'awaiting'
}

/**
 * Removing a homework-review row from the outline dismisses that assignment.
 * Rows that are still in the saved outline keep their mark.
 */
export function queueAfterOutlineRemoval(
  queue: Record<string, HomeworkReviewQueueState> | null | undefined,
  previous: readonly ClassPlanItem[] | null | undefined,
  next: readonly ClassPlanItem[],
): Record<string, HomeworkReviewQueueState> | undefined {
  const nextIds = new Set(next.map((item) => item.id))
  const updated: Record<string, HomeworkReviewQueueState> = { ...(sanitizeHomeworkReviewQueue(queue) ?? {}) }
  for (const item of previous ?? []) {
    if (!isHomeworkReviewRow(item) || !item.homeworkAssignmentId) continue
    if (nextIds.has(item.id)) continue
    updated[item.homeworkAssignmentId] = 'dismissed'
  }
  return Object.keys(updated).length > 0 ? updated : undefined
}

/**
 * Apply the teacher's plan choices to the queue.
 * Permanent skip dismisses. Not reached and skip-for-now postpone.
 * A reviewed assignment leaves the queue. Other rows keep their mark.
 */
export function queueAfterPlanReview(
  queue: Record<string, HomeworkReviewQueueState> | null | undefined,
  items: readonly ClassPlanItem[],
  assignments: readonly HomeworkAssignment[],
): Record<string, HomeworkReviewQueueState> | undefined {
  const byId = new Map(assignments.map((assignment) => [assignment.id, assignment]))
  const updated: Record<string, HomeworkReviewQueueState> = { ...(sanitizeHomeworkReviewQueue(queue) ?? {}) }
  for (const item of items) {
    if (!isHomeworkReviewRow(item) || !item.homeworkAssignmentId) continue
    const assignment = byId.get(item.homeworkAssignmentId)
    if (!assignment || assignment.status !== 'assigned') {
      delete updated[item.homeworkAssignmentId]
      continue
    }
    if (item.status === 'skipped' && item.skipDisposition === 'permanent') {
      updated[item.homeworkAssignmentId] = 'dismissed'
      continue
    }
    if (item.status === 'not_reached' || (item.status === 'skipped' && item.skipDisposition === 'revisit_later')) {
      updated[item.homeworkAssignmentId] = 'postponed'
    }
  }
  return Object.keys(updated).length > 0 ? updated : undefined
}

export function placeHomeworkReviewRows(input: {
  sessions: readonly StudentClassSession[]
  pending?: readonly ClassPlanItem[] | null
  assignments: readonly HomeworkAssignment[]
  queue?: Record<string, HomeworkReviewQueueState> | null
}): {
  sessions: StudentClassSession[]
  pending: ClassPlanItem[] | undefined
  changed: boolean
} {
  const sessions = input.sessions
  const pending = input.pending?.length ? input.pending : undefined
  const queue = sanitizeHomeworkReviewQueue(input.queue)
  const additions = new Map<string, ClassPlanItem[]>()
  const removals = new Map<string, Set<string>>()

  const eligible = input.assignments
    .filter((assignment) => {
      const mark = homeworkReviewQueueFor(assignment, queue)
      return mark === 'awaiting' || mark === 'postponed'
    })
    .sort((a, b) => a.assignedAt.localeCompare(b.assignedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

  for (const assignment of eligible) {
    const planId = homeworkReviewPlanItemId(assignment.id)
    const onPending = (pending ?? []).some((item) => item.id === planId || item.homeworkAssignmentId === assignment.id)
    const activeHost = sessions.find(
      (session) =>
        ACTIVE_REVIEW_STATUSES.has(session.status) && holdsReview(planItemsOf(session), assignment.id, planId),
    )
    let hosted = Boolean(activeHost || onPending)
    if (!hosted) {
      const destination = findReviewDestination(sessions)
      if (destination && !holdsReview(planItemsOf(destination), assignment.id, planId)) {
        const bucket = additions.get(destination.id) ?? []
        if (!bucket.some((item) => item.id === planId)) {
          additions.set(destination.id, [...bucket, reviewPlanItem(assignment)])
          hosted = true
        }
      }
    }
    if (!hosted) continue
    for (const session of sessions) {
      if (!RELEASE_REVIEW_STATUSES.has(session.status)) continue
      const ids = planItemsOf(session)
        .filter(
          (item) =>
            isUnfinishedHomeworkReview(item) &&
            (item.id === planId || item.homeworkAssignmentId === assignment.id),
        )
        .map((item) => item.id)
      if (ids.length === 0) continue
      const set = removals.get(session.id) ?? new Set<string>()
      for (const id of ids) set.add(id)
      removals.set(session.id, set)
    }
  }

  if (additions.size === 0 && removals.size === 0) {
    return { sessions: sessions as StudentClassSession[], pending, changed: false }
  }

  const nextSessions = sessions.map((session) => {
    const remove = removals.get(session.id)
    const add = additions.get(session.id)
    if (!remove?.size && !add?.length) return session
    const kept = planItemsOf(session).filter((item) => !remove?.has(item.id))
    return withPlan(session, [...(add ?? []), ...kept])
  })

  return { sessions: nextSessions, pending, changed: true }
}

function planItemsOf(session: StudentClassSession): ClassPlanItem[] {
  return resolveSessionPlanFields(session).planItems ?? []
}

function isHomeworkReviewRow(item: ClassPlanItem): boolean {
  return item.source === 'homework_review' && Boolean(item.homeworkAssignmentId)
}

function isUnfinishedHomeworkReview(item: ClassPlanItem): boolean {
  if (!isHomeworkReviewRow(item)) return false
  if (item.status === 'not_started' || item.status === 'in_progress' || item.status === 'not_reached') return true
  return item.status === 'skipped' && item.skipDisposition === 'revisit_later'
}

function holdsReview(items: readonly ClassPlanItem[], assignmentId: string, planId: string): boolean {
  return items.some((item) => item.id === planId || item.homeworkAssignmentId === assignmentId)
}

function reviewPlanItem(assignment: HomeworkAssignment): ClassPlanItem {
  const description = assignment.description.replace(/\s+/g, ' ').trim()
  const label = description.length > 160 ? `${description.slice(0, 157)}...` : description
  return {
    id: homeworkReviewPlanItemId(assignment.id),
    label: label || 'Homework review',
    minutes: 5,
    objective: 'Review the homework.',
    activityType: 'review',
    source: 'homework_review',
    status: 'not_started',
    homeworkAssignmentId: assignment.id,
  }
}

function withPlan(session: StudentClassSession, items: ClassPlanItem[]): StudentClassSession {
  const planItems = sanitizeClassPlanItems(items)
  const prepTimeBlocks = projectPlanItemsToPrepTimeBlocks(planItems)
  return {
    ...session,
    status: session.status === 'planned' && planItems?.length ? 'prepared' : session.status,
    planItems,
    prepTimeBlocks,
  }
}

function findReviewDestination(sessions: readonly StudentClassSession[]): StudentClassSession | null {
  const candidates = sessions.filter((session) => {
    if (!ACTIVE_REVIEW_STATUSES.has(session.status)) return false
    return Number.isFinite(Date.parse(session.scheduledFor))
  })
  candidates.sort(
    (a, b) => Date.parse(a.scheduledFor) - Date.parse(b.scheduledFor) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
  return candidates[0] ?? null
}
