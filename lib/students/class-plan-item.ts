/**
 * Class plan items — canonical per-session teaching plan rows.
 *
 * Persistence rules (A1):
 * - `StudentClassSession.planItems` is the single source of truth once present.
 * - Legacy `prepTimeBlocks` are adapted on read and projected on write for older UI.
 * - IDs are created once (create / first persist) and never regenerated on read.
 *
 * Carry-over (A4): copy an eligible row onto the next session with the same id
 * and `carriedFromSessionId` set to the source. Do not mint a new id, and do not
 * change the source session’s outcome.
 *
 * End-of-class multi-file writes (A3): commit plan-item statuses, content-progress,
 * and homework in a retry-safe order (idempotent assignment ids; re-entry must not
 * duplicate homework or lose confirmed progress). Not implemented in A1.
 */

import type { BookLessonPartTag } from '@/lib/books/types'
import { createClassPlanItemId } from '@/lib/students/class-plan-item-id'
import {
  sanitizePrepTimeBlocks,
  type ClassPrepTimeBlock,
} from '@/lib/students/class-prep-outline'

export { createClassPlanItemId } from '@/lib/students/class-plan-item-id'

export const CLASS_PLAN_ITEM_STATUSES = [
  'not_started',
  'in_progress',
  'completed',
  'not_reached',
  'skipped',
  'carried_over',
] as const

export type ClassPlanItemStatus = (typeof CLASS_PLAN_ITEM_STATUSES)[number]

export type ClassPlanItemSkipDisposition = 'permanent' | 'revisit_later'

export type ClassPlanItemSource = 'curriculum' | 'homework_review' | 'teacher' | 'ai'

export interface ClassPlanCurriculumRef {
  bookId: string
  unitId: string
  lessonId?: string
  partId?: string
  structureTag?: BookLessonPartTag
  pdfPageStart?: number
  pdfPageEnd?: number
}

export interface ClassPlanItem {
  id: string
  label: string
  minutes?: number
  objective?: string
  activityType?: string
  source: ClassPlanItemSource
  status: ClassPlanItemStatus
  skipDisposition?: ClassPlanItemSkipDisposition
  coreOptional?: 'core' | 'optional'
  curriculumRef?: ClassPlanCurriculumRef
  homeworkAssignmentId?: string
  /** Set when the teacher adds an AI suggestion onto this class. The analysis itself is not copied. */
  homeworkAnalysisId?: string
  homeworkSuggestionId?: string
  /** Session this item was carried from; prior session keeps its own status history. */
  carriedFromSessionId?: string
  teacherMoves?: string[]
  studentOutput?: string
  checkForUnderstanding?: string
}

function isPlanItemStatus(value: unknown): value is ClassPlanItemStatus {
  return typeof value === 'string' && (CLASS_PLAN_ITEM_STATUSES as readonly string[]).includes(value)
}

function sanitizeStringArray(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const items = raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
  return items.length > 0 ? items : undefined
}

function sanitizeOptionalPage(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined
  const page = Math.floor(raw)
  return page >= 1 ? page : undefined
}

function sanitizeCurriculumRef(raw: unknown): ClassPlanCurriculumRef | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const row = raw as Record<string, unknown>
  const bookId = typeof row.bookId === 'string' ? row.bookId.trim() : ''
  const unitId = typeof row.unitId === 'string' ? row.unitId.trim() : ''
  if (!bookId || !unitId) return undefined
  const lessonId = typeof row.lessonId === 'string' && row.lessonId.trim() ? row.lessonId.trim() : undefined
  const partId = typeof row.partId === 'string' && row.partId.trim() ? row.partId.trim() : undefined
  const structureTag =
    typeof row.structureTag === 'string' && row.structureTag.trim()
      ? (row.structureTag.trim() as BookLessonPartTag)
      : undefined
  const pdfPageStart = sanitizeOptionalPage(row.pdfPageStart)
  const pdfPageEnd = sanitizeOptionalPage(row.pdfPageEnd)
  return {
    bookId,
    unitId,
    ...(lessonId ? { lessonId } : {}),
    ...(partId ? { partId } : {}),
    ...(structureTag ? { structureTag } : {}),
    ...(pdfPageStart != null ? { pdfPageStart } : {}),
    ...(pdfPageEnd != null ? { pdfPageEnd } : {}),
  }
}

function sanitizeSource(raw: unknown): ClassPlanItemSource {
  if (raw === 'curriculum' || raw === 'homework_review' || raw === 'teacher' || raw === 'ai') return raw
  return 'teacher'
}

function sanitizeSkipDisposition(raw: unknown): ClassPlanItemSkipDisposition | undefined {
  if (raw === 'permanent' || raw === 'revisit_later') return raw
  return undefined
}

/** Sanitize stored plan items. Preserves ids; drops rows without a usable id. */
export function sanitizeClassPlanItems(raw: unknown): ClassPlanItem[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const items: ClassPlanItem[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const row = entry as Record<string, unknown>
    const id = typeof row.id === 'string' ? row.id.trim() : ''
    if (!id || seen.has(id)) continue
    const label = typeof row.label === 'string' ? row.label.trim() : ''
    const objective = typeof row.objective === 'string' ? row.objective.trim() : ''
    const activityType = typeof row.activityType === 'string' ? row.activityType.trim() : ''
    if (!label && !objective && !activityType) continue
    const minutes =
      typeof row.minutes === 'number' && Number.isFinite(row.minutes)
        ? Math.max(1, Math.min(180, Math.floor(row.minutes)))
        : undefined
    const status = isPlanItemStatus(row.status) ? row.status : 'not_started'
    const skipDisposition =
      status === 'skipped' ? sanitizeSkipDisposition(row.skipDisposition) : undefined
    const coreOptional = row.coreOptional === 'core' || row.coreOptional === 'optional' ? row.coreOptional : undefined
    const homeworkAssignmentId =
      typeof row.homeworkAssignmentId === 'string' && row.homeworkAssignmentId.trim()
        ? row.homeworkAssignmentId.trim()
        : undefined
    const homeworkAnalysisId =
      typeof row.homeworkAnalysisId === 'string' && row.homeworkAnalysisId.trim()
        ? row.homeworkAnalysisId.trim()
        : undefined
    const homeworkSuggestionId =
      typeof row.homeworkSuggestionId === 'string' && row.homeworkSuggestionId.trim()
        ? row.homeworkSuggestionId.trim()
        : undefined
    const carriedFromSessionId =
      typeof row.carriedFromSessionId === 'string' && row.carriedFromSessionId.trim()
        ? row.carriedFromSessionId.trim()
        : undefined
    const studentOutput =
      typeof row.studentOutput === 'string' && row.studentOutput.trim() ? row.studentOutput.trim() : undefined
    const checkForUnderstanding =
      typeof row.checkForUnderstanding === 'string' && row.checkForUnderstanding.trim()
        ? row.checkForUnderstanding.trim()
        : undefined
    const curriculumRef = sanitizeCurriculumRef(row.curriculumRef)
    seen.add(id)
    items.push({
      id,
      label: label || 'Lesson block',
      ...(minutes != null ? { minutes } : {}),
      ...(objective ? { objective } : {}),
      activityType: activityType || 'practice',
      source: sanitizeSource(row.source),
      status,
      ...(skipDisposition ? { skipDisposition } : {}),
      ...(coreOptional ? { coreOptional } : {}),
      ...(curriculumRef ? { curriculumRef } : {}),
      ...(homeworkAssignmentId ? { homeworkAssignmentId } : {}),
      ...(homeworkAnalysisId ? { homeworkAnalysisId } : {}),
      ...(homeworkSuggestionId ? { homeworkSuggestionId } : {}),
      ...(carriedFromSessionId ? { carriedFromSessionId } : {}),
      teacherMoves: sanitizeStringArray(row.teacherMoves),
      ...(studentOutput ? { studentOutput } : {}),
      ...(checkForUnderstanding ? { checkForUnderstanding } : {}),
    })
  }
  return items.length > 0 ? items : undefined
}

/**
 * Legacy adapter: map prep outline blocks → plan items.
 * Preserves each block’s existing `id`. Does not mint new ids on read.
 */
export function adaptPrepTimeBlocksToPlanItems(
  blocks: ReadonlyArray<ClassPrepTimeBlock> | null | undefined,
): ClassPlanItem[] | undefined {
  if (!blocks?.length) return undefined
  const items: ClassPlanItem[] = []
  const seen = new Set<string>()
  for (const block of blocks) {
    const id = typeof block.id === 'string' ? block.id.trim() : ''
    if (!id || seen.has(id)) continue
    seen.add(id)
    items.push({
      id,
      label: block.label.trim() || 'Lesson block',
      minutes: Math.max(1, Math.min(180, Math.floor(block.minutes) || 10)),
      ...(block.objective?.trim() ? { objective: block.objective.trim() } : {}),
      activityType: block.activityType?.trim() || 'practice',
      source: 'teacher',
      status: 'not_started',
      ...(block.teacherMoves?.length ? { teacherMoves: [...block.teacherMoves] } : {}),
      ...(block.studentOutput?.trim() ? { studentOutput: block.studentOutput.trim() } : {}),
      ...(block.checkForUnderstanding?.trim()
        ? { checkForUnderstanding: block.checkForUnderstanding.trim() }
        : {}),
    })
  }
  return items.length > 0 ? items : undefined
}

/** Compatibility projection for prep outline UI (derived from canonical plan items). */
export function projectPlanItemsToPrepTimeBlocks(
  items: ReadonlyArray<ClassPlanItem> | null | undefined,
): ClassPrepTimeBlock[] | undefined {
  if (!items?.length) return undefined
  const blocks: ClassPrepTimeBlock[] = []
  for (const item of items) {
    const id = item.id.trim()
    if (!id) continue
    blocks.push({
      id,
      label: item.label.trim() || 'Lesson block',
      minutes: Math.max(1, Math.min(180, Math.floor(item.minutes ?? 10) || 10)),
      objective: item.objective?.trim() ?? '',
      activityType: item.activityType?.trim() || 'practice',
      ...(item.teacherMoves?.length ? { teacherMoves: [...item.teacherMoves] } : {}),
      ...(item.studentOutput ? { studentOutput: item.studentOutput } : {}),
      ...(item.checkForUnderstanding ? { checkForUnderstanding: item.checkForUnderstanding } : {}),
    })
  }
  return blocks.length > 0 ? blocks : undefined
}

/**
 * Resolve canonical plan fields for a session.
 * Prefer non-empty stored `planItems`; otherwise adapt legacy `prepTimeBlocks`
 * without minting ids.
 *
 * Empty `planItems: []` is treated like missing (sanitize → undefined) so a
 * half-migrated row cannot hide valid legacy prep. A genuinely cleared plan is
 * persisted as both fields omitted/undefined by `updateStudentClassPrep`, not as
 * an empty array beside leftover prep blocks.
 *
 * Always project `prepTimeBlocks` from the canonical list so UI and disk stay aligned.
 */
export function resolveSessionPlanFields(raw: {
  planItems?: unknown
  prepTimeBlocks?: unknown
}): {
  planItems: ClassPlanItem[] | undefined
  prepTimeBlocks: ClassPrepTimeBlock[] | undefined
} {
  const fromCanonical = sanitizeClassPlanItems(raw.planItems)
  if (fromCanonical?.length) {
    return {
      planItems: fromCanonical,
      prepTimeBlocks: projectPlanItemsToPrepTimeBlocks(fromCanonical),
    }
  }

  const legacy = sanitizePrepTimeBlocks(raw.prepTimeBlocks)
  const adapted = adaptPrepTimeBlocksToPlanItems(legacy)
  if (!adapted?.length) {
    return { planItems: undefined, prepTimeBlocks: undefined }
  }
  return {
    planItems: adapted,
    prepTimeBlocks: projectPlanItemsToPrepTimeBlocks(adapted),
  }
}

/**
 * Apply UI prep-block edits onto canonical plan items.
 * Matches by id and preserves status / curriculum / carry-over fields on rows that
 * remain. Items omitted from `blocks` are dropped from the active plan (deliberate
 * delete) — they must not reappear on the next save. Historical statuses on *other*
 * sessions are untouched; this only updates the current session’s plan list.
 * Mints an id only when a block arrives without one (should be rare).
 */
export function mergePrepBlocksIntoPlanItems(
  blocks: ReadonlyArray<ClassPrepTimeBlock>,
  previous: ReadonlyArray<ClassPlanItem> | null | undefined,
): ClassPlanItem[] {
  const prevById = new Map((previous ?? []).map((item) => [item.id, item]))
  const next: ClassPlanItem[] = []
  const seen = new Set<string>()
  for (const block of blocks) {
    let id = typeof block.id === 'string' ? block.id.trim() : ''
    if (!id) id = createClassPlanItemId()
    if (seen.has(id)) continue
    seen.add(id)
    const prev = prevById.get(id)
    next.push({
      id,
      label: block.label.trim() || 'Lesson block',
      minutes: Math.max(1, Math.min(180, Math.floor(block.minutes) || 10)),
      ...(block.objective?.trim() ? { objective: block.objective.trim() } : {}),
      activityType: block.activityType?.trim() || 'practice',
      source: prev?.source ?? 'teacher',
      status: prev?.status ?? 'not_started',
      ...(prev?.skipDisposition ? { skipDisposition: prev.skipDisposition } : {}),
      ...(prev?.coreOptional ? { coreOptional: prev.coreOptional } : {}),
      ...(prev?.curriculumRef ? { curriculumRef: prev.curriculumRef } : {}),
      ...(prev?.homeworkAssignmentId ? { homeworkAssignmentId: prev.homeworkAssignmentId } : {}),
      ...(prev?.homeworkAnalysisId ? { homeworkAnalysisId: prev.homeworkAnalysisId } : {}),
      ...(prev?.homeworkSuggestionId ? { homeworkSuggestionId: prev.homeworkSuggestionId } : {}),
      ...(prev?.carriedFromSessionId ? { carriedFromSessionId: prev.carriedFromSessionId } : {}),
      ...(block.teacherMoves?.length
        ? { teacherMoves: [...block.teacherMoves] }
        : prev?.teacherMoves?.length
          ? { teacherMoves: [...prev.teacherMoves] }
          : {}),
      ...(block.studentOutput?.trim()
        ? { studentOutput: block.studentOutput.trim() }
        : prev?.studentOutput
          ? { studentOutput: prev.studentOutput }
          : {}),
      ...(block.checkForUnderstanding?.trim()
        ? { checkForUnderstanding: block.checkForUnderstanding.trim() }
        : prev?.checkForUnderstanding
          ? { checkForUnderstanding: prev.checkForUnderstanding }
          : {}),
    })
  }
  return next
}
