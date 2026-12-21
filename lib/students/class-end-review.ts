/**
 * End-of-class review (A3).
 *
 * Plan-item status records what happened to a planned task.
 * Content progress records that the teacher confirmed a curriculum part is complete.
 * Those are separate. A bookmark, page, reader activity, or the clock is not an input.
 *
 * Skip disposition is chosen here. Carry-over runs later, only after a reviewed finish.
 * `carried_over` is not a review outcome and is left as stored.
 */

import type { ClassPlanItem, ClassPlanItemSkipDisposition } from '@/lib/students/class-plan-item'
import {
  contentProgressPartKey,
  type ContentProgressPartRef,
  type ContentProgressStore,
} from '@/lib/students/content-progress'

export const END_OF_CLASS_OUTCOME_STATUSES = [
  'not_started',
  'in_progress',
  'completed',
  'not_reached',
  'skipped',
] as const

export type EndOfClassOutcomeStatus = (typeof END_OF_CLASS_OUTCOME_STATUSES)[number]

export const END_OF_CLASS_OUTCOME_LABELS: Record<EndOfClassOutcomeStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Done',
  not_reached: 'Not reached',
  skipped: 'Skipped',
}

export const SKIP_CHOICE_REQUIRED_ERROR = 'Choose whether to skip for now or skip permanently.'
export const HOMEWORK_REVIEW_RESULT_REQUIRED = 'Record whether the student did the homework.'

export interface EndOfClassPlanOutcome {
  id: string
  status: EndOfClassOutcomeStatus
  /** Explicit curriculum completion. Ignored unless this row has a full lesson part. */
  confirmCurriculum?: boolean
  /** Set only when the teacher chose one. Omitted means “leave the stored choice”. */
  skipDisposition?: ClassPlanItemSkipDisposition
}

export interface ClassEndReviewDraft {
  id: string
  label: string
  status: EndOfClassOutcomeStatus
  confirmCurriculum: boolean
  alreadyConfirmed: boolean
  curriculumEligible: boolean
  /** `carried_over` rows are shown and left unchanged. */
  locked: boolean
  skipDisposition?: ClassPlanItemSkipDisposition
  /** Already stored as skipped with no disposition. Finish may leave it unset. */
  legacySkipWithoutDisposition: boolean
  /** Copied from an earlier reviewed class. Still editable. */
  carriedOver: boolean
  /** Set on a homework-review row. The student result is chosen when this row is Done. */
  homeworkAssignmentId?: string
  homeworkCompletion?: 'completed' | 'not_completed'
}

export interface CurriculumCompletionConfirm {
  studentId: string
  sessionId: string
  part: ContentProgressPartRef
  partKey: string
}

export type PlanOutcomeResult =
  | { ok: true; items: ClassPlanItem[] }
  | { ok: false; error: string }

export type CurriculumConfirmResult =
  | { ok: true; confirms: CurriculumCompletionConfirm[] }
  | { ok: false; error: string }

const PART_KEY_SEPARATOR = '::'

function isStableId(value: string): boolean {
  return value.length > 0 && !value.includes(PART_KEY_SEPARATOR)
}

export function isEndOfClassOutcomeStatus(value: unknown): value is EndOfClassOutcomeStatus {
  return (
    typeof value === 'string' &&
    (END_OF_CLASS_OUTCOME_STATUSES as readonly string[]).includes(value)
  )
}

/** Full lesson-part reference required by content progress. Book and unit alone are not enough. */
export function curriculumPartFromPlanItem(item: ClassPlanItem): ContentProgressPartRef | null {
  const ref = item.curriculumRef
  if (!ref) return null
  const bookId = ref.bookId.trim()
  const unitId = ref.unitId.trim()
  const lessonId = ref.lessonId?.trim() ?? ''
  const partId = ref.partId?.trim() ?? ''
  if (![bookId, unitId, lessonId, partId].every(isStableId)) return null
  return { bookId, unitId, lessonId, partId }
}

export function isCurriculumPartCompleted(
  store: ContentProgressStore,
  studentId: string,
  part: ContentProgressPartRef,
): boolean {
  const key = contentProgressPartKey(part)
  return store.byStudent[studentId.trim()]?.parts[key]?.status === 'completed'
}

/**
 * Update statuses on the current session's rows.
 * Unknown ids and unsupported statuses reject the whole patch.
 * Omitted ids, labels, and curriculum refs stay as they are.
 */
export function applyPlanItemOutcomes(
  items: readonly ClassPlanItem[],
  outcomes: readonly EndOfClassPlanOutcome[],
): PlanOutcomeResult {
  const byId = new Map<string, EndOfClassPlanOutcome>()
  for (const outcome of outcomes) {
    const id = outcome.id.trim()
    if (!id) return { ok: false, error: 'A plan item id is required.' }
    if (!isEndOfClassOutcomeStatus(outcome.status)) {
      return { ok: false, error: 'That plan outcome is not available.' }
    }
    if (
      outcome.status === 'skipped' &&
      outcome.skipDisposition != null &&
      outcome.skipDisposition !== 'permanent' &&
      outcome.skipDisposition !== 'revisit_later'
    ) {
      return { ok: false, error: 'That skip choice is not available.' }
    }
    if (byId.has(id)) return { ok: false, error: 'Each plan item can be confirmed once.' }
    byId.set(id, { ...outcome, id, status: outcome.status })
  }

  const known = new Set(items.map((item) => item.id))
  for (const id of byId.keys()) {
    if (!known.has(id)) return { ok: false, error: 'That plan item is not in this class.' }
  }

  const next = items.map((item) => {
    const outcome = byId.get(item.id)
    if (!outcome) return item
    const chosen =
      outcome.status === 'skipped' &&
      (outcome.skipDisposition === 'permanent' || outcome.skipDisposition === 'revisit_later')
        ? outcome.skipDisposition
        : undefined
    const skipDisposition =
      outcome.status !== 'skipped'
        ? undefined
        : (chosen ?? (item.status === 'skipped' ? item.skipDisposition : undefined))
    if (outcome.status === item.status && skipDisposition === item.skipDisposition) return item
    const updated: ClassPlanItem = { ...item, status: outcome.status }
    if (skipDisposition) updated.skipDisposition = skipDisposition
    else delete updated.skipDisposition
    return updated
  })
  return { ok: true, items: next }
}

/**
 * One explicit completion per student and part.
 * A checked row without a lesson part is an error, not a guess.
 */
export function buildCurriculumConfirmations(
  studentId: string,
  sessionId: string,
  items: readonly ClassPlanItem[],
  outcomes: readonly EndOfClassPlanOutcome[],
): CurriculumConfirmResult {
  const student = studentId.trim()
  const session = sessionId.trim()
  if (!isStableId(student)) return { ok: false, error: 'Student id is invalid.' }
  if (!isStableId(session)) return { ok: false, error: 'Class session id is invalid.' }

  const itemsById = new Map(items.map((item) => [item.id, item]))
  const confirms: CurriculumCompletionConfirm[] = []
  const seen = new Set<string>()

  for (const outcome of outcomes) {
    if (outcome.confirmCurriculum !== true) continue
    const id = outcome.id.trim()
    const item = itemsById.get(id)
    if (!item) return { ok: false, error: 'That plan item is not in this class.' }
    const part = curriculumPartFromPlanItem(item)
    if (!part) {
      return { ok: false, error: 'Curriculum completion needs a lesson part on that plan item.' }
    }
    const partKey = contentProgressPartKey(part)
    if (seen.has(partKey)) continue
    seen.add(partKey)
    confirms.push({ studentId: student, sessionId: session, part, partKey })
  }

  return { ok: true, confirms }
}

export function curriculumConfirmCommand(confirm: CurriculumCompletionConfirm): {
  action: 'confirm'
  confirmed: true
  studentId: string
  part: ContentProgressPartRef
  status: 'completed'
  source: 'end_class'
  confirmedInSessionId: string
} {
  return {
    action: 'confirm',
    confirmed: true,
    studentId: confirm.studentId,
    part: confirm.part,
    status: 'completed',
    source: 'end_class',
    confirmedInSessionId: confirm.sessionId,
  }
}

export function buildClassEndReviewDrafts(
  items: readonly ClassPlanItem[],
  store: ContentProgressStore,
  studentId: string,
): ClassEndReviewDraft[] {
  return items.map((item) => {
    const part = curriculumPartFromPlanItem(item)
    const locked = item.status === 'carried_over'
    const alreadyConfirmed = part ? isCurriculumPartCompleted(store, studentId, part) : false
    const skipped = item.status === 'skipped'
    return {
      id: item.id,
      label: item.label,
      status: isEndOfClassOutcomeStatus(item.status) ? item.status : 'not_started',
      confirmCurriculum: false,
      alreadyConfirmed,
      curriculumEligible: part != null && !locked,
      locked,
      skipDisposition: skipped ? item.skipDisposition : undefined,
      legacySkipWithoutDisposition: skipped && !item.skipDisposition,
      carriedOver: Boolean(item.carriedFromSessionId),
      ...(item.source === 'homework_review' && item.homeworkAssignmentId
        ? { homeworkAssignmentId: item.homeworkAssignmentId }
        : {}),
    }
  })
}

/** Changing the outcome clears a skip choice. Staying on Skipped keeps the current choice. */
export function draftWithOutcomeStatus(
  draft: ClassEndReviewDraft,
  status: EndOfClassOutcomeStatus,
): ClassEndReviewDraft {
  if (draft.locked || status === draft.status) return draft
  return {
    ...draft,
    status,
    skipDisposition: undefined,
    legacySkipWithoutDisposition: false,
    homeworkCompletion: undefined,
  }
}

/** A new Skipped row needs an explicit choice. A legacy skip without one may stay unset. */
export function validateClassEndReviewDrafts(
  drafts: readonly ClassEndReviewDraft[],
): { ok: true } | { ok: false; error: string } {
  for (const draft of drafts) {
    if (draft.locked || draft.status !== 'skipped') continue
    if (draft.skipDisposition === 'permanent' || draft.skipDisposition === 'revisit_later') continue
    if (draft.legacySkipWithoutDisposition) continue
    return { ok: false, error: SKIP_CHOICE_REQUIRED_ERROR }
  }
  for (const draft of drafts) {
    if (draft.locked || !draft.homeworkAssignmentId || draft.status !== 'completed') continue
    if (draft.homeworkCompletion === 'completed' || draft.homeworkCompletion === 'not_completed') continue
    return { ok: false, error: HOMEWORK_REVIEW_RESULT_REQUIRED }
  }
  return { ok: true }
}

export function homeworkReviewsFromDrafts(
  drafts: readonly ClassEndReviewDraft[],
): Array<{ assignmentId: string; completion: 'completed' | 'not_completed' }> {
  const reviews: Array<{ assignmentId: string; completion: 'completed' | 'not_completed' }> = []
  for (const draft of drafts) {
    if (draft.locked || !draft.homeworkAssignmentId || draft.status !== 'completed') continue
    if (draft.homeworkCompletion !== 'completed' && draft.homeworkCompletion !== 'not_completed') continue
    reviews.push({ assignmentId: draft.homeworkAssignmentId, completion: draft.homeworkCompletion })
  }
  return reviews
}

/** Locked rows are omitted so a save cannot rewrite `carried_over`. */
export function reviewOutcomesFromDrafts(
  drafts: readonly ClassEndReviewDraft[],
): EndOfClassPlanOutcome[] {
  return drafts
    .filter((draft) => !draft.locked)
    .map((draft) => ({
      id: draft.id,
      status: draft.status,
      confirmCurriculum:
        draft.curriculumEligible && (draft.confirmCurriculum || draft.alreadyConfirmed),
      ...(draft.status === 'skipped' &&
      (draft.skipDisposition === 'permanent' || draft.skipDisposition === 'revisit_later')
        ? { skipDisposition: draft.skipDisposition }
        : {}),
    }))
}

export interface EndOfClassReviewDeps {
  saveOutcomes: (
    studentId: string,
    sessionId: string,
    outcomes: readonly EndOfClassPlanOutcome[],
  ) =>
    | { ok: true }
    | { ok: false; error: string }
    | Promise<{ ok: true } | { ok: false; error: string }>
  confirmProgress: (
    body: ReturnType<typeof curriculumConfirmCommand>,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  flushStudents: () => Promise<void>
}

export type EndOfClassReviewResult =
  | { ok: true; confirmedPartKeys: string[] }
  | { ok: false; error: string; confirmedPartKeys: string[] }

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim()
  return fallback
}

/**
 * Save plan outcomes, then explicit curriculum confirms.
 * Does not mark the session completed. Stops on the first failure.
 * Confirms that already succeeded stay saved.
 */
export async function persistEndOfClassReview(
  input: {
    studentId: string
    sessionId: string
    items: readonly ClassPlanItem[]
    outcomes: readonly EndOfClassPlanOutcome[]
  },
  deps: EndOfClassReviewDeps,
): Promise<EndOfClassReviewResult> {
  const preview = applyPlanItemOutcomes(input.items, input.outcomes)
  if (!preview.ok) return { ok: false, error: preview.error, confirmedPartKeys: [] }

  const built = buildCurriculumConfirmations(
    input.studentId,
    input.sessionId,
    input.items,
    input.outcomes,
  )
  if (!built.ok) return { ok: false, error: built.error, confirmedPartKeys: [] }

  const saved = await deps.saveOutcomes(input.studentId, input.sessionId, input.outcomes)
  if (!saved.ok) return { ok: false, error: saved.error, confirmedPartKeys: [] }

  try {
    await deps.flushStudents()
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, 'Could not save the class plan. Try again.'),
      confirmedPartKeys: [],
    }
  }

  const confirmedPartKeys: string[] = []
  for (const confirm of built.confirms) {
    let result: { ok: true } | { ok: false; error: string }
    try {
      result = await deps.confirmProgress(curriculumConfirmCommand(confirm))
    } catch (error) {
      return {
        ok: false,
        error: errorMessage(error, 'Could not save curriculum progress. Try again.'),
        confirmedPartKeys,
      }
    }
    if (!result.ok) return { ok: false, error: result.error, confirmedPartKeys }
    confirmedPartKeys.push(confirm.partKey)
  }

  return { ok: true, confirmedPartKeys }
}

/**
 * Mark the class finished only after the completed session is saved.
 * A failed save restores the in-progress snapshot, including plan outcomes already stored on it.
 */
export async function commitCompletedClass(deps: {
  endClass: () => { ok: true } | { ok: false; error: string }
  flushStudents: () => Promise<void>
  restoreInProgress: () => Promise<void>
}): Promise<{ ok: true } | { ok: false; error: string }> {
  let ended: { ok: true } | { ok: false; error: string }
  try {
    ended = deps.endClass()
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'Could not finish the class. Try again.') }
  }
  if (!ended.ok) return ended

  try {
    await deps.flushStudents()
  } catch (error) {
    try {
      await deps.restoreInProgress()
    } catch {
      // Restore writes the in-progress snapshot before its own save. A second failure leaves that snapshot in memory.
    }
    return { ok: false, error: errorMessage(error, 'Could not save the finished class. Try again.') }
  }

  return { ok: true }
}
