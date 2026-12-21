/**
 * Classroom Deck (WELCOME desk) — read-only view models.
 *
 * Two answers, from real recorded data:
 * - Done last time: the previous completed class's confirmed plan-item outcomes.
 *   The original plan is not used; only rows the teacher marked done / in progress.
 * - Planned for today: this class's current plan items that still need teaching.
 *
 * Nothing here reads storage or writes student data.
 */

import { resolveSessionPlanFields, type ClassPlanItem } from '@/lib/students/class-plan-item'
import { classroomHomePreviousCompletedClass } from '@/lib/students/classroom-home-continuity'
import type { StudentClassSession } from '@/lib/types'

export const DECK_ROW_CAP = 5
const DETAIL_MAX = 80
const RECAP_MAX = 140

export type DeckRowTarget =
  | { kind: 'book'; bookId: string; unitId: string; pdfPage?: number }
  | { kind: 'homework'; assignmentId: string }

export interface DeckPlannedRow {
  id: string
  label: string
  detail?: string
  minutes?: number
  carried: boolean
  /** Null when the row has nothing to open. Rows without a target are plain text. */
  target: DeckRowTarget | null
}

export interface DeckPlannedForToday {
  rows: DeckPlannedRow[]
  /** Rows beyond the cap. */
  moreCount: number
}

export interface DeckDoneItem {
  id: string
  label: string
  /** True when last class only started it. */
  partial: boolean
}

export interface DeckDoneLastTime {
  items: DeckDoneItem[]
  moreCount: number
  /** Teacher's end-of-class note. Shown only when there are no recorded outcomes. */
  recap: string | null
}

export interface ClassroomDeck {
  lastTime: DeckDoneLastTime | null
  planned: DeckPlannedForToday | null
}

/** Statuses that still need teaching today. */
const PLANNED_STATUSES: ReadonlySet<ClassPlanItem['status']> = new Set([
  'not_started',
  'in_progress',
  'carried_over',
])

function clip(value: string | undefined, max: number): string | undefined {
  const text = value?.trim()
  if (!text) return undefined
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`
}

export function deckRowTarget(item: ClassPlanItem): DeckRowTarget | null {
  if (item.source === 'homework_review') {
    const assignmentId = item.homeworkAssignmentId?.trim()
    if (assignmentId) return { kind: 'homework', assignmentId }
  }
  const ref = item.curriculumRef
  if (!ref) return null
  const bookId = ref.bookId.trim()
  const unitId = ref.unitId.trim()
  if (!bookId || !unitId) return null
  return {
    kind: 'book',
    bookId,
    unitId,
    ...(ref.pdfPageStart != null ? { pdfPage: ref.pdfPageStart } : {}),
  }
}

export function buildDeckPlannedForToday(
  items: readonly ClassPlanItem[] | null | undefined,
  cap = DECK_ROW_CAP,
): DeckPlannedForToday | null {
  const open = (items ?? []).filter((item) => PLANNED_STATUSES.has(item.status))
  if (open.length === 0) return null
  const rows = open.slice(0, cap).map((item): DeckPlannedRow => {
    const detail = clip(item.objective, DETAIL_MAX)
    return {
      id: item.id,
      label: item.label,
      ...(detail ? { detail } : {}),
      ...(item.minutes != null ? { minutes: item.minutes } : {}),
      carried: item.status === 'carried_over' || Boolean(item.carriedFromSessionId),
      target: deckRowTarget(item),
    }
  })
  return { rows, moreCount: Math.max(0, open.length - rows.length) }
}

export function buildDeckDoneLastTime(
  previous: Pick<StudentClassSession, 'planItems' | 'prepTimeBlocks' | 'classEndNote'> | null | undefined,
  cap = DECK_ROW_CAP,
): DeckDoneLastTime | null {
  if (!previous) return null
  const plan = resolveSessionPlanFields({
    planItems: previous.planItems,
    prepTimeBlocks: previous.prepTimeBlocks,
  }).planItems
  const recorded = (plan ?? []).filter((item) => item.status === 'completed' || item.status === 'in_progress')
  const recapRaw = previous.classEndNote?.trim() ?? ''
  const recap = recapRaw
    ? recapRaw.length > RECAP_MAX
      ? `${recapRaw.slice(0, RECAP_MAX - 1).trimEnd()}…`
      : recapRaw
    : null

  if (recorded.length === 0) {
    return recap ? { items: [], moreCount: 0, recap } : null
  }
  const items = recorded.slice(0, cap).map(
    (item): DeckDoneItem => ({
      id: item.id,
      label: item.label,
      partial: item.status === 'in_progress',
    }),
  )
  return { items, moreCount: Math.max(0, recorded.length - items.length), recap: null }
}

export function buildClassroomDeck(input: {
  sessions: readonly StudentClassSession[]
  current: Pick<StudentClassSession, 'id' | 'planItems' | 'prepTimeBlocks'> | null | undefined
}): ClassroomDeck | null {
  const currentPlan = input.current
    ? resolveSessionPlanFields({
        planItems: input.current.planItems,
        prepTimeBlocks: input.current.prepTimeBlocks,
      }).planItems
    : undefined
  const planned = buildDeckPlannedForToday(currentPlan)
  const previous = classroomHomePreviousCompletedClass([...input.sessions], input.current?.id ?? null)
  const lastTime = buildDeckDoneLastTime(previous)
  if (!planned && !lastTime) return null
  return { lastTime, planned }
}
