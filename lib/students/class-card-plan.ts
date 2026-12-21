/**
 * The saved class plan as it reads on an Upcoming lessons card.
 * Derived from the session's plan items. Nothing here is stored, and it adds no
 * status, completion rule, or progress rule of its own.
 */

import { resolveSessionPlanFields, type ClassPlanItem } from '@/lib/students/class-plan-item'

export type ClassCardPlanRow = {
  id: string
  label: string
  /** A homework review row. The card shows the existing Homework Review row for it. */
  homeworkReviewAssignmentId?: string
  /** Added from a Homework Review suggestion. */
  addedFromHomework: boolean
  carriedOver: boolean
  /** The teacher may remove this row before class. */
  removable: boolean
  /** Recorded outcome, shown on ended classes. */
  status?: string
  skipDisposition?: string
}

/** Only a homework suggestion the teacher added to this class, before the class starts. */
export function canRemoveAddedHomeworkItem(
  item: Pick<ClassPlanItem, 'homeworkSuggestionId' | 'carriedFromSessionId'>,
  sessionStatus: string | null | undefined,
): boolean {
  if (!item.homeworkSuggestionId || item.carriedFromSessionId) return false
  return sessionStatus === 'planned' || sessionStatus === 'prepared'
}

/** Plan rows in saved order. A homework review assignment or an activity id appears once. */
export function listClassCardPlanRows(
  session: { status?: string | null; planItems?: unknown; prepTimeBlocks?: unknown } | null | undefined,
): ClassCardPlanRow[] {
  if (!session) return []
  const items = resolveSessionPlanFields({
    planItems: session.planItems,
    prepTimeBlocks: session.prepTimeBlocks,
  }).planItems
  const seenIds = new Set<string>()
  const seenReviews = new Set<string>()
  const rows: ClassCardPlanRow[] = []
  for (const item of items ?? []) {
    if (seenIds.has(item.id)) continue
    seenIds.add(item.id)
    const label = item.label.trim()
    if (!label) continue
    const reviewId =
      item.source === 'homework_review' ? item.homeworkAssignmentId?.trim() || undefined : undefined
    if (reviewId) {
      if (seenReviews.has(reviewId)) continue
      seenReviews.add(reviewId)
    }
    rows.push({
      id: item.id,
      label,
      ...(reviewId ? { homeworkReviewAssignmentId: reviewId } : {}),
      addedFromHomework: Boolean(item.homeworkSuggestionId),
      carriedOver: Boolean(item.carriedFromSessionId),
      removable: canRemoveAddedHomeworkItem(item, session.status),
      status: item.status,
      ...(item.skipDisposition ? { skipDisposition: item.skipDisposition } : {}),
    })
  }
  return rows
}

/** Suggestion ids from Homework Review that are already on this class. */
export function addedHomeworkSuggestionIds(
  session: { planItems?: unknown; prepTimeBlocks?: unknown } | null | undefined,
): Set<string> {
  const ids = new Set<string>()
  if (!session) return ids
  const items = resolveSessionPlanFields({
    planItems: session.planItems,
    prepTimeBlocks: session.prepTimeBlocks,
  }).planItems
  for (const item of items ?? []) {
    if (item.homeworkSuggestionId) ids.add(item.homeworkSuggestionId)
  }
  return ids
}
