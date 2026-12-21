/**
 * Live classroom access to homework review.
 * Derived from this session's plan rows. Nothing here is stored, and nothing here
 * changes homework status, plan item status, or curriculum progress.
 */

import {
  resolveSessionPlanFields,
  type ClassPlanItem,
} from '@/lib/students/class-plan-item'
import { getStudentClassSessionById } from '@/lib/students/selectors'

export type ClassroomHomeworkReviewItem = {
  assignmentId: string
  planItemId: string
  label: string
}

/** Homework review rows on this class, in plan order. Includes assignments with no work yet. */
export function listClassroomHomeworkReviewItems(
  session: { planItems?: unknown; prepTimeBlocks?: unknown } | null | undefined,
): ClassroomHomeworkReviewItem[] {
  if (!session) return []
  const plan = resolveSessionPlanFields({
    planItems: session.planItems,
    prepTimeBlocks: session.prepTimeBlocks,
  })
  const seen = new Set<string>()
  const items: ClassroomHomeworkReviewItem[] = []
  for (const item of plan.planItems ?? []) {
    if (item.source !== 'homework_review') continue
    const assignmentId = item.homeworkAssignmentId?.trim()
    if (!assignmentId || seen.has(assignmentId)) continue
    seen.add(assignmentId)
    items.push({ assignmentId, planItemId: item.id, label: item.label })
  }
  return items
}

/**
 * The saved plan for this class, read from storage so END CLASS sees activities
 * added during the lesson. Falls back to the session already in hand.
 */
export function latestClassPlanItems(
  studentId: string,
  session: { id: string; planItems?: unknown; prepTimeBlocks?: unknown },
): ClassPlanItem[] {
  const stored = getStudentClassSessionById(studentId, session.id)
  const source = stored ?? session
  return (
    resolveSessionPlanFields({
      planItems: source.planItems,
      prepTimeBlocks: source.prepTimeBlocks,
    }).planItems ?? []
  )
}
