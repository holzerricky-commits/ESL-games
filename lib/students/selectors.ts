import {
  flushStudentRecordsToDisk,
  getCachedStudents,
  isStudentRecordsDiskActive,
} from '@/lib/local-data/student-records-client'
import {
  flushWeeklyScheduleToDisk,
  getWeeklyScheduleDiskCache,
  isWeeklyScheduleDiskActive,
  setWeeklyScheduleConfigOnDiskCache,
  setWeeklySlotAssignmentsOnDiskCache,
  setWeeklySlotExceptionsOnDiskCache,
  WEEKLY_SCHEDULE_CONFIG_KEY,
  WEEKLY_SLOT_ASSIGNMENTS_KEY,
  WEEKLY_SLOT_EXCEPTIONS_KEY,
} from '@/lib/local-data/weekly-schedule-disk-client'
import { buildChallengeCatalogForQuizIds } from '@/lib/challenges'
import { buildPageAlignmentRuntime, resolveEffectiveAnchorToPdfPage } from '@/lib/books/page-alignment-runtime'
import { mapPdfPageToDisplayLabel, type PageNumberingMode } from '@/lib/books/page-numbering'
import { getFileAlignment } from '@/lib/books/page-range'
import { pageRangeForIndex } from '@/lib/books/toc-page-range'
import { DEFAULT_PLAY_TIER } from '@/lib/quiz-difficulty'
import {
  getKnownStudentSummaries,
  getQuizzes,
  getStudentProgressMap,
  getStudents,
  removeStudentFromBrowserStorage,
  saveStudent,
  saveStudentProgressMap,
  saveStudents,
} from '@/lib/storage'
import { createInitialProgressRecord, reconcileProgressWithCatalog } from '@/lib/students/progression'
import { generateStudentId, normalizeStudentKey } from '@/lib/students/identity'
import { sanitizePrepTimeBlocks, type ClassPrepTimeBlock } from '@/lib/students/class-prep-outline'
import { canRemoveAddedHomeworkItem } from '@/lib/students/class-card-plan'
import { buildClassNumberMap } from '@/lib/students/class-card-presentation'
import {
  createClassPlanItemId,
  mergePrepBlocksIntoPlanItems,
  projectPlanItemsToPrepTimeBlocks,
  resolveSessionPlanFields,
  sanitizeClassPlanItems,
  type ClassPlanItem,
} from '@/lib/students/class-plan-item'
import { applyPlanItemOutcomes, type EndOfClassPlanOutcome } from '@/lib/students/class-end-review'
import { getHomeworkStore } from '@/lib/local-data/homework-disk-client'
import {
  isHomeworkPolicy,
  sanitizeHomeworkOutcome,
  type HomeworkAssignment,
  type HomeworkOutcome,
  type HomeworkPolicy,
  type HomeworkReviewQueueState,
} from '@/lib/students/homework'
import {
  placeHomeworkReviewRows,
  queueAfterOutlineRemoval,
  queueAfterPlanReview,
  sanitizeHomeworkReviewQueue,
} from '@/lib/students/homework-review'
import { reclaimUnfinishedCarriedPlanItems, settlePlanCarryOver } from '@/lib/students/class-plan-carry'
import { hasPrepExtras, sanitizeClassPrepExtras, type ClassPrepExtrasPayload } from '@/lib/students/class-prep-extras'
import { sanitizeClassroomHomeGoals, type ClassroomHomeGoals } from '@/lib/students/classroom-home-goals'
import { sanitizeWelcomePrep } from '@/lib/students/learning-vault-view'
import {
  collectClassPrepSignals,
  dueReviewWordsForSession,
  sessionNoteForHistory,
  type ClassPrepContextFlags,
  type ClassPrepContextMode,
  type ClassPrepNamedIssue,
  type ClassPrepReadingPosition,
  type ClassPrepVocabSignals,
} from '@/lib/students/class-prep-signals'
import {
  buildSeedEntriesFromRows,
  buildStudentWordReviewView,
  combineAggregatedWordReviewRows,
  resolveVocabSignalsFromWordReview,
  sanitizeWordReviewEntries,
  sanitizeWordReviewHidden,
  type StudentWordReviewRow,
  type StudentWordReviewView,
} from '@/lib/students/student-word-review'
import { CLASS_GENERATION_MAX_DAYS, daysAheadToCover } from '@/lib/schedule/month-view-layout'
import { normalizeClassDurationMinutes } from '@/lib/schedule/class-duration'
import {
  formatScheduleConflictError,
  type ScheduleConflict,
} from '@/lib/schedule/schedule-conflict-messages'
import {
  evaluateTeachingAvailability,
  teachingAvailabilityFailure,
  type ScheduleWriteOptions,
  type TeachingAvailabilityBlockReason,
} from '@/lib/schedule/teaching-availability'
import {
  addDaysToDateKey,
  dayOfWeekForDateKey,
  deviceDateKey,
  deviceLocalStartForStudentSlotOnDate,
  deviceWeeklyPatternToStudentZone,
  isoFromDeviceWallClock,
  isoFromZonedWallClock,
  DEFAULT_STUDENT_TIME_ZONE,
  isValidIanaTimeZone,
  resolveStudentTimeZone,
  wallClockInZone,
  zonedDateKeyToday,
} from '@/lib/schedule/zoned-time'
import {
  sanitizeMapPathSegments,
  syncAllSegmentEndpoints,
  clampMapPathStartPoint,
  computeCanvasMetrics,
  nodeIndexToCanvasPoint,
  resolveMapPathStartSegment,
  sanitizeMapPathStartSegmentForSave,
  type MapPathPoint,
  type MapPathSegments,
} from '@/lib/students/challenge-map-layout'
import { buildSectionPathLabel, getPartPrimaryLabel } from '@/lib/books/part-section-display'
import { isBookLessonPartTag, resolvePartStructureTag } from '@/lib/books/part-structure-tag'
import type { BookLibraryPayload, BookRecord, BookUnitRecord } from '@/lib/books/types'
import { resolveMappedPageToPdfPage } from '@/lib/books/page-numbering'
import {
  getLatestSavedUnitPageForBook,
  getLatestSavedUnitPageForBooks,
  peekSavedUnitPage,
  peekSavedUnitPageEntry,
  flushPendingUnitPageSave,
} from '@/lib/books/progress'
import { getBooksLibraryCached } from '@/lib/books/fetch-books-library-cached'
import {
  inClassBookIds,
  pruneBookAssignmentStatus,
  sanitizeBookAssignmentStatus,
} from '@/lib/students/book-assignment-status'
import {
  resolveUpNextBookId,
  sanitizeStudentBookPlaces,
  type BookOpenTarget,
  type StudentBookPlaces,
} from '@/lib/students/book-places'
import type { StudentListItemView, StudentProfileTab, StudentProfileView } from '@/lib/students/types'
import type { BookContextRecord } from '@/lib/context/types'
import type {
  ChallengeDefinition,
  BookSectionType,
  ClassSessionBookmarkAtEnd,
  DifficultyTier,
  StudentBookAssignmentStatus,
  StudentBookSectionRef,
  StudentClassSession,
  StudentClassStatus,
  StudentProgressRecord,
  StudentRecord,
  StudentRosterStatus,
  StudentWordReviewStrength,
  TeacherWeeklyScheduleConfig,
  WeeklySlotAssignment,
  WeeklySlotException,
} from '@/lib/types'

import { buildStudentFinishSetupHref, buildStudentOpenPlanHref, resolveStudentSetupStatus, studentHasBookedClass } from '@/lib/students/student-setup-status'
import {
  applyPaymentAgreementPatch,
  normalizeBillingMonth,
  paymentAgreementUnchanged,
  resolveStudentPaymentAgreement,
  resolveStudentRegularClassSummary,
  type StudentPaymentAgreementPatch,
} from '@/lib/students/payment-agreement'
import {
  buildPaymentDraftView,
  endOfBillingMonthDate,
  listPaymentDraftCandidateClassIds,
  nextMonthDraftTargetKey,
  paymentDraftForSave,
  resolveStudentPaymentDraft,
  withClassWaived,
} from '@/lib/students/payment-draft'
import {
  coveredClassIdsFromInvoices,
  freezePaymentDraftToInvoice,
  markPaymentInvoicePaid,
  paymentInvoiceToView,
  resolveStudentPaymentInvoices,
  resolveStudentPaymentMarker,
  canDeletePaymentInvoice,
} from '@/lib/students/payment-invoice'
import type { StudentPaymentDraftKind, StudentPaymentInvoice } from '@/lib/types'
import type { StudentSetupStatus } from '@/lib/students/student-setup-status'
import {
  canExtendClassBy,
  isSessionDueForHardAutoEnd,
  isSessionDueForMissed,
  isSessionEligibleForSoftAutoStart,
  resolveTodayClassTeachingState,
  sanitizeExtendedMinutesTotal,
  type TodayClassTeachingState,
} from '@/lib/students/class-schedule-lifecycle'

const NEXT_CLASS_LIST_PLACEHOLDER = 'No class scheduled.'
export const STUDENT_LOCAL_DATA_CHANGED_EVENT = 'esl-student-data-changed'

export function notifyStudentLocalDataChanged(studentId?: string): void {
  if (typeof window === 'undefined') return
  if (typeof window.dispatchEvent !== 'function') return
  window.dispatchEvent(new CustomEvent(STUDENT_LOCAL_DATA_CHANGED_EVENT, { detail: { studentId } }))
}

/** Missing / unknown rosterStatus counts as active (legacy records). */
export function resolveStudentRosterStatus(student: Pick<StudentRecord, 'rosterStatus'>): StudentRosterStatus {
  if (student.rosterStatus === 'on_break') return 'on_break'
  if (student.rosterStatus === 'former') return 'former'
  return 'active'
}

export function isStudentOnBreak(student: Pick<StudentRecord, 'rosterStatus'>): boolean {
  return resolveStudentRosterStatus(student) === 'on_break'
}

export function isStudentFormer(student: Pick<StudentRecord, 'rosterStatus'>): boolean {
  return resolveStudentRosterStatus(student) === 'former'
}

export function isStudentActive(student: Pick<StudentRecord, 'rosterStatus'>): boolean {
  return resolveStudentRosterStatus(student) === 'active'
}

/** Active students only — used for schedule conflicts, calendar, and the main roster. */
export function getActiveStudents(): StudentRecord[] {
  return getStudents().filter((row) => isStudentActive(row))
}

function activeStudentIds(): Set<string> {
  return new Set(getActiveStudents().map((row) => row.id))
}

/**
 * Drop weekly slots (and their date exceptions) for students who no longer exist
 * or are on break. Returns how many slots were removed.
 */
export function pruneOrphanWeeklySlots(): number {
  if (typeof window === 'undefined') return 0
  // Weekly times often load before the roster. An empty student list then means
  // "not loaded yet"; pruning would delete every saved weekly time.
  if (isWeeklyScheduleDiskActive() && !isStudentRecordsDiskActive()) return 0
  if (isStudentRecordsDiskActive() && getCachedStudents() === null) return 0
  const keepIds = activeStudentIds()
  const assignments = getWeeklySlotAssignments()
  const next = assignments.filter((slot) => keepIds.has(slot.studentId))
  const removedCount = assignments.length - next.length
  if (removedCount === 0) return 0

  const keptSlotIds = new Set(next.map((slot) => slot.id))
  const exceptions = getWeeklySlotExceptions()
  const nextExceptions = exceptions.filter((row) => keptSlotIds.has(row.slotId))
  if (nextExceptions.length !== exceptions.length) {
    saveWeeklySlotExceptions(nextExceptions)
  }
  saveWeeklySlotAssignments(next)
  return removedCount
}

const SLOT_MINUTES = 30 as const

const PROFILE_TABS: StudentProfileTab[] = ['challenges', 'curriculum', 'classes', 'map', 'avatar', 'words', 'info']
export type StudentMapNodeLayout = Record<string, { xPct: number; yPct: number }>
export type StudentMapPathSegments = MapPathSegments
export interface StudentCurriculumSessionInput {
  bookId: string
  unitId: string
  page: number
  openedAt?: string
  closedAt?: string
}

export interface StudentClassSessionInput {
  title: string
  scheduledFor: string
  durationMin: number
  status?: StudentClassStatus
  goals?: string[]
  activities?: string[]
  plannedVocabulary?: string[]
  /** Per-class USD cents. `0` = gift. Omitted = normal rate. */
  chargeUsdCents?: number
  /** Trial / demo class. */
  demo?: boolean
}

export interface StudentClassOutcomeInput {
  introducedWords?: string[]
  practicedWords?: string[]
  reviewedWords?: string[]
  learnedWords?: string[]
  teacherNotes?: string
}

export interface StudentClassPrepContext {
  studentName: string
  classTitle: string
  scheduledFor: string
  classDurationMin: number
  plannedVocabulary: string[]
  goals: string[]
  activities: string[]
  selectedSection?: StudentBookSectionRef
  sectionContext?: {
    title: string
    type: BookSectionType
    pathLabel: string
    startPageHint?: number
    endPageHint?: number
    sectionVocabulary: string[]
    checkpointIdeas: string[]
    contentSummary: string
  }
  bookContext?: {
    summary: string
    goals: string[]
    pacing: string[]
    instructionalPriorities: string[]
    focusAreas: string[]
    materials: Array<{
      type: BookContextRecord['materials'][number]['type']
      title: string
      url: string
      notes: string
      confidence: BookContextRecord['materials'][number]['confidence']
    }>
  }
  studentSnapshot: {
    levelLabel: string
    motivation: 'low' | 'medium' | 'high'
    firstOrEarlyClasses: boolean
  }
  recentHistory: Array<{
    title: string
    status: StudentClassStatus
    scheduledFor: string
    selectedSectionTitle?: string
    introducedWords: string[]
    practicedWords: string[]
    reviewedWords: string[]
    learnedWords: string[]
    notes?: string
    sessionNote?: string
    dueReviewWords: string[]
  }>
  readingPosition?: ClassPrepReadingPosition
  vocabSignals: ClassPrepVocabSignals
  namedRecurringIssues: ClassPrepNamedIssue[]
  prepContextMode: ClassPrepContextMode
  prepContextFlags: ClassPrepContextFlags
}

export interface BuildStudentClassPrepContextOptions {
  savedWordEntries?: unknown[]
  /** Part interactive vocabulary from context store — overrides token heuristic when present. */
  partSectionVocabulary?: string[]
}

export interface WeeklySlotAssignmentInput {
  dayOfWeek: number
  startMinute: number
  durationMinutes: number
  studentId: string
  /** Allow this write outside working days / teaching hours. */
  allowOutsideTeachingAvailability?: boolean
}

export interface StudentSectionOption extends StudentBookSectionRef {
  pathLabel: string
  startPageHint?: number
  endPageHint?: number
}

function challengeIdToQuizId(challengeId: string): string {
  return challengeId.startsWith('challenge-') ? challengeId.slice('challenge-'.length) : challengeId
}

/** Persist explicit `assignedQuizIds` for registry rows that predate the field. */
export function ensureStudentAssignmentsMigrated(): void {
  if (typeof window === 'undefined') return
  const students = getStudents()
  const progressMap = getStudentProgressMap()
  let changed = false
  const next = students.map((s) => {
    if (Array.isArray(s.assignedQuizIds)) return s
    changed = true
    const key = normalizeStudentKey(s.name)
    const progress = progressMap[key]
    const ids =
      progress?.challenges?.length &&
      progress.challenges.every((c) => c.challengeId.startsWith('challenge-'))
        ? progress.challenges.map((c) => challengeIdToQuizId(c.challengeId))
        : []
    return { ...s, assignedQuizIds: ids, updatedAt: new Date().toISOString() }
  })
  // Avoid persisting a snapshot taken from stale localStorage before disk hydration
  // (would overwrite on-disk fields such as avatarUrl).
  if (!changed) return
  if (typeof window !== 'undefined' && !isStudentRecordsDiskActive() && getCachedStudents() === null) {
    return
  }
  saveStudents(next)
}

function catalogForStudentRecord(record: StudentRecord | undefined, quizzes: ReturnType<typeof getQuizzes>) {
  const ids = Array.isArray(record?.assignedQuizIds) ? record!.assignedQuizIds! : []
  return buildChallengeCatalogForQuizIds(ids, quizzes)
}

function progressMatchesCatalog(progress: StudentProgressRecord, catalog: ChallengeDefinition[]): boolean {
  if (catalog.length !== progress.challenges.length) return false
  const expected = new Set(catalog.map((c) => c.id))
  return progress.challenges.every((row) => expected.has(row.challengeId))
}

function estimateLevel(totalAttempts: number): string {
  if (totalAttempts >= 20) return 'Level 4'
  if (totalAttempts >= 10) return 'Level 3'
  if (totalAttempts >= 5) return 'Level 2'
  return 'Level 1'
}

function estimateProgress(totalAttempts: number): string {
  const pct = Math.min(100, totalAttempts * 8)
  return `${pct}% progress`
}

function formatLastActive(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'No recent activity'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function dedupeTrimmed(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of values) {
    const v = raw.trim()
    if (!v) continue
    const key = v.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(v)
  }
  return out
}

function sanitizeVocabularyFeedback(raw: unknown): StudentClassSession['vocabularyFeedback'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const src = raw as Partial<NonNullable<StudentClassSession['vocabularyFeedback']>>
  return {
    tooEasy: Number.isFinite(Number(src.tooEasy)) ? Math.max(0, Math.floor(Number(src.tooEasy))) : 0,
    offTheme: Number.isFinite(Number(src.offTheme)) ? Math.max(0, Math.floor(Number(src.offTheme))) : 0,
    wrongSkillSupport: Number.isFinite(Number(src.wrongSkillSupport))
      ? Math.max(0, Math.floor(Number(src.wrongSkillSupport)))
      : 0,
    editedMeaning: Number.isFinite(Number(src.editedMeaning)) ? Math.max(0, Math.floor(Number(src.editedMeaning))) : 0,
    removedWords: dedupeTrimmed(Array.isArray(src.removedWords) ? src.removedWords.map(String) : []).slice(0, 20),
  }
}

function sanitizeVocabularyReviewPlan(raw: unknown): NonNullable<StudentClassSession['vocabularyReviewPlan']> {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: NonNullable<StudentClassSession['vocabularyReviewPlan']> = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const src = row as Partial<NonNullable<StudentClassSession['vocabularyReviewPlan']>[number]>
    const word = typeof src.word === 'string' ? src.word.trim() : ''
    if (!word) continue
    const key = word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const lastSeenAt = typeof src.lastSeenAt === 'string' && src.lastSeenAt.trim() ? src.lastSeenAt : new Date().toISOString()
    const intervalDays = Number.isFinite(Number(src.intervalDays)) ? Math.max(1, Math.min(30, Math.floor(Number(src.intervalDays)))) : 3
    const nextReviewAt =
      typeof src.nextReviewAt === 'string' && src.nextReviewAt.trim()
        ? src.nextReviewAt
        : new Date(new Date(lastSeenAt).getTime() + intervalDays * 24 * 60 * 60 * 1000).toISOString()
    out.push({ word, lastSeenAt, intervalDays, nextReviewAt })
  }
  return out
}

function sanitizePracticeItems(raw: unknown): NonNullable<StudentClassSession['practiceItems']> {
  if (!Array.isArray(raw)) return []
  const out: NonNullable<StudentClassSession['practiceItems']> = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const src = row as Partial<NonNullable<StudentClassSession['practiceItems']>[number]>
    const id = typeof src.id === 'string' ? src.id.trim() : ''
    const word = typeof src.word === 'string' ? src.word.trim() : ''
    const prompt = typeof src.prompt === 'string' ? src.prompt.trim() : ''
    const choices = Array.isArray(src.choices) ? src.choices.map(String).map((v) => v.trim()).filter(Boolean).slice(0, 4) : []
    const correctChoiceIndex = Number.isFinite(Number(src.correctChoiceIndex)) ? Number(src.correctChoiceIndex) : -1
    if (!id || !word || !prompt || choices.length < 2 || correctChoiceIndex < 0 || correctChoiceIndex >= choices.length) continue
    out.push({
      id,
      type: 'meaning_match',
      word,
      prompt,
      choices,
      correctChoiceIndex,
      createdAt: typeof src.createdAt === 'string' && src.createdAt.trim() ? src.createdAt : new Date().toISOString(),
    })
    if (out.length >= 24) break
  }
  return out
}

function sanitizeLessonRangeOverrides(raw: unknown): NonNullable<StudentRecord['lessonRangeOverrides']> {
  if (!raw || typeof raw !== 'object') return {}
  const out: NonNullable<StudentRecord['lessonRangeOverrides']> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key !== 'string' || !value || typeof value !== 'object') continue
    const src = value as { startPage?: unknown; endPage?: unknown; updatedAt?: unknown }
    const start = Number(src.startPage)
    const end = Number(src.endPage)
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    const startPage = Math.max(1, Math.floor(start))
    const endPage = Math.max(startPage, Math.floor(end))
    out[key] = {
      startPage,
      endPage,
      updatedAt: typeof src.updatedAt === 'string' && src.updatedAt.trim() ? src.updatedAt : new Date().toISOString(),
    }
  }
  return out
}

function intervalForWord(
  word: string,
  outcome: StudentClassOutcomeInput,
  existingIntervalDays?: number,
): number {
  const lower = word.toLowerCase()
  const inList = (list?: string[]) => (list ?? []).some((item) => item.trim().toLowerCase() === lower)
  const learned = inList(outcome.learnedWords)
  const reviewed = inList(outcome.reviewedWords)
  const practiced = inList(outcome.practicedWords)
  let base = learned ? 14 : reviewed ? 7 : practiced ? 3 : 2
  if (typeof existingIntervalDays === 'number' && Number.isFinite(existingIntervalDays)) {
    base = Math.max(base, Math.min(30, existingIntervalDays + (learned ? 4 : reviewed ? 2 : 0)))
  }
  return base
}

function buildUpdatedReviewPlan(
  previous: NonNullable<StudentClassSession['vocabularyReviewPlan']>,
  outcome: StudentClassOutcomeInput,
  sessionIso: string,
): NonNullable<StudentClassSession['vocabularyReviewPlan']> {
  const map = new Map(previous.map((item) => [item.word.toLowerCase(), item]))
  const touched = dedupeTrimmed([
    ...(outcome.introducedWords ?? []),
    ...(outcome.practicedWords ?? []),
    ...(outcome.reviewedWords ?? []),
    ...(outcome.learnedWords ?? []),
  ])
  for (const word of touched) {
    const key = word.toLowerCase()
    const prior = map.get(key)
    const intervalDays = intervalForWord(word, outcome, prior?.intervalDays)
    const lastSeenAt = sessionIso
    const nextReviewAt = new Date(new Date(lastSeenAt).getTime() + intervalDays * 24 * 60 * 60 * 1000).toISOString()
    map.set(key, { word, intervalDays, lastSeenAt, nextReviewAt })
  }
  return Array.from(map.values()).sort((a, b) => new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime())
}

function normalizeClassStatus(status: unknown): StudentClassStatus {
  if (
    status === 'prepared' ||
    status === 'completed' ||
    status === 'cancelled' ||
    status === 'in_progress' ||
    status === 'missed'
  ) {
    return status
  }
  return 'planned'
}

/** Whole USD cents for a class override. `0` is a gift. Invalid → undefined. */
function sanitizeClassChargeUsdCents(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) return undefined
  return raw
}

/** Finished / inactive for “next class” and start flows (not live, not upcoming). */
export function isClosedClassSessionStatus(status: string): boolean {
  return status === 'completed' || status === 'cancelled' || status === 'missed'
}

function optionalIsoString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const t = raw.trim()
  if (!t) return undefined
  return Number.isFinite(Date.parse(t)) ? t : undefined
}

function sanitizeClassEndNote(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const t = raw.trim()
  if (!t) return undefined
  return t.length > 8000 ? t.slice(0, 8000) : t
}

/** Session log (longer than recap); same trim rules, slightly higher cap. */
function sanitizeSessionNote(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const t = raw.trim()
  if (!t) return undefined
  return t.length > 12000 ? t.slice(0, 12000) : t
}

function sanitizeReadingCheckWrapLine(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const t = raw.trim()
  if (!t) return undefined
  return t.length > 240 ? t.slice(0, 240) : t
}

function sanitizeBookmarkAtEnd(raw: unknown): ClassSessionBookmarkAtEnd | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const bookId = typeof o.bookId === 'string' ? o.bookId.trim() : ''
  const n = Number(o.pdfPage)
  if (!bookId || !Number.isFinite(n)) return undefined
  const pdfPage = Math.max(1, Math.floor(n))
  const unitId = typeof o.unitId === 'string' && o.unitId.trim() ? o.unitId.trim() : undefined
  return { bookId, pdfPage, unitId }
}

export type StudentCurriculumBookStart = NonNullable<StudentRecord['curriculumBookStarts']>[string]

function sanitizeCurriculumBookStarts(raw: unknown): Record<string, StudentCurriculumBookStart> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, StudentCurriculumBookStart> = {}
  for (const [bookIdRaw, entryRaw] of Object.entries(raw as Record<string, unknown>)) {
    const bookId = bookIdRaw.trim()
    if (!bookId || !entryRaw || typeof entryRaw !== 'object') continue
    const entry = entryRaw as Record<string, unknown>
    const sectionId = typeof entry.sectionId === 'string' ? entry.sectionId.trim() : ''
    const unitId = typeof entry.unitId === 'string' ? entry.unitId.trim() : ''
    const mapped = Number(entry.mappedPage)
    if (!sectionId || !unitId || !Number.isFinite(mapped) || mapped < 1) continue
    const updatedAt =
      typeof entry.updatedAt === 'string' && entry.updatedAt.trim()
        ? entry.updatedAt.trim()
        : new Date(0).toISOString()
    out[bookId] = {
      sectionId,
      unitId,
      mappedPage: Math.max(1, Math.floor(mapped)),
      updatedAt,
    }
  }
  return out
}

/** Merge stored per-book starts with legacy single anchor (display / open helpers). */
export function resolveCurriculumBookStarts(
  record: Pick<StudentRecord, 'curriculumBookStarts' | 'curriculumAnchorSectionId' | 'updatedAt'> | null | undefined,
  library: BookLibraryPayload | null,
  sectionOptions?: StudentSectionOption[],
): Record<string, StudentCurriculumBookStart> {
  const starts = sanitizeCurriculumBookStarts(record?.curriculumBookStarts)
  if (Object.keys(starts).length > 0) return starts
  const legacyId = record?.curriculumAnchorSectionId?.trim()
  if (!legacyId || !library?.books?.length) return starts
  const options = sectionOptions ?? []
  const hit = options.find((o) => o.id === legacyId)
  if (!hit) return starts
  return {
    [hit.bookId]: {
      sectionId: hit.id,
      unitId: hit.unitId,
      mappedPage: typeof hit.startPageHint === 'number' && hit.startPageHint >= 1 ? Math.floor(hit.startPageHint) : 1,
      updatedAt: record?.updatedAt?.trim() || new Date(0).toISOString(),
    },
  }
}

function mostRecentCurriculumBookStart(
  starts: Record<string, StudentCurriculumBookStart>,
  options: StudentSectionOption[],
): StudentSectionOption | null {
  const ranked = Object.values(starts).sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || b.sectionId.localeCompare(a.sectionId),
  )
  for (const start of ranked) {
    const hit = options.find((o) => o.id === start.sectionId)
    if (hit) return hit
  }
  return null
}

function sanitizeSelectedSection(raw: unknown): StudentBookSectionRef | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const source = raw as Partial<StudentBookSectionRef>
  const id = typeof source.id === 'string' ? source.id.trim() : ''
  const title = typeof source.title === 'string' ? source.title.trim() : ''
  const bookId = typeof source.bookId === 'string' ? source.bookId.trim() : ''
  const bookTitle = typeof source.bookTitle === 'string' ? source.bookTitle.trim() : ''
  const unitId = typeof source.unitId === 'string' ? source.unitId.trim() : ''
  const unitTitle = typeof source.unitTitle === 'string' ? source.unitTitle.trim() : ''
  const type: BookSectionType =
    source.type === 'part' || source.type === 'lesson' || source.type === 'unit' ? source.type : 'unit'
  if (!id || !title || !bookId || !bookTitle || !unitId || !unitTitle) return undefined
  const partStructureTag = isBookLessonPartTag(source.partStructureTag) ? source.partStructureTag : undefined
  return {
    id,
    type,
    bookId,
    bookTitle,
    unitId,
    unitTitle,
    lessonId: typeof source.lessonId === 'string' && source.lessonId.trim() ? source.lessonId.trim() : undefined,
    lessonTitle:
      typeof source.lessonTitle === 'string' && source.lessonTitle.trim() ? source.lessonTitle.trim() : undefined,
    partId: typeof source.partId === 'string' && source.partId.trim() ? source.partId.trim() : undefined,
    partTitle: typeof source.partTitle === 'string' && source.partTitle.trim() ? source.partTitle.trim() : undefined,
    title,
    startPageHint:
      typeof source.startPageHint === 'number' && Number.isFinite(source.startPageHint) && source.startPageHint >= 1
        ? Math.floor(source.startPageHint)
        : undefined,
    endPageHint:
      typeof source.endPageHint === 'number' && Number.isFinite(source.endPageHint) && source.endPageHint >= 1
        ? Math.floor(source.endPageHint)
        : undefined,
    ...(partStructureTag ? { partStructureTag } : {}),
  }
}

export function buildSpreadPageSpanKey(startPage: number, endPage?: number | null): string {
  const start = Number.isFinite(Number(startPage)) ? Math.max(1, Math.floor(Number(startPage))) : 1
  const rawEnd = Number.isFinite(Number(endPage)) ? Math.max(start, Math.floor(Number(endPage))) : start
  return rawEnd > start ? `p${start}-${rawEnd}` : `p${start}`
}

function flattenUnitSections(book: BookRecord, unit: BookUnitRecord): StudentSectionOption[] {
  const out: StudentSectionOption[] = []
  const unitBase = {
    bookId: book.id,
    bookTitle: book.title,
    unitId: unit.id,
    unitTitle: unit.title,
  }
  const lessons = unit.lessons ?? []
  if (!lessons.length) {
    out.push({
      id: `unit:${book.id}:${unit.id}`,
      type: 'unit',
      ...unitBase,
      title: unit.title,
      pathLabel: `${book.title} / ${unit.title}`,
      startPageHint: unit.startPageHint,
      endPageHint: unit.endPageHint,
    })
    return out
  }
  for (let li = 0; li < lessons.length; li++) {
    const lesson = lessons[li]!
    const lessonRange = pageRangeForIndex(lessons, li)
    if (lesson.parts?.length) {
      const parts = lesson.parts
      for (let pi = 0; pi < parts.length; pi++) {
        const part = parts[pi]!
        const tag = resolvePartStructureTag(part, pi)
        const displayTitle = getPartPrimaryLabel(tag, part.title)
        const partRange = pageRangeForIndex(parts, pi, lessonRange.start, lessonRange.end)
        out.push({
          id: `part:${book.id}:${unit.id}:${lesson.id}:${part.id}`,
          type: 'part',
          ...unitBase,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          partId: part.id,
          partTitle: displayTitle,
          title: displayTitle,
          partStructureTag: tag,
          pathLabel: buildSectionPathLabel(book.title, unit.title, lesson.title, displayTitle),
          startPageHint: part.startPageHint ?? lesson.startPageHint ?? unit.startPageHint,
          endPageHint:
            part.endPageHint ??
            lesson.endPageHint ??
            unit.endPageHint ??
            (partRange.end ?? undefined),
        })
      }
      continue
    }
    out.push({
      id: `lesson:${book.id}:${unit.id}:${lesson.id}`,
      type: 'lesson',
      ...unitBase,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      title: lesson.title,
      pathLabel: `${book.title} / ${unit.title} / ${lesson.title}`,
      startPageHint: lesson.startPageHint ?? unit.startPageHint,
      endPageHint: lesson.endPageHint ?? unit.endPageHint ?? (lessonRange.end ?? undefined),
    })
  }
  return out
}

function sanitizeClassSession(raw: Partial<StudentClassSession> | null | undefined): StudentClassSession | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string' || typeof raw.scheduledFor !== 'string')
    return null
  const id = raw.id.trim()
  const title = raw.title.trim()
  const scheduledFor = raw.scheduledFor.trim()
  if (!id || !title || !scheduledFor) return null
  const now = new Date().toISOString()
  return {
    id,
    sourceSlotId: typeof raw.sourceSlotId === 'string' && raw.sourceSlotId.trim() ? raw.sourceSlotId.trim() : undefined,
    title,
    scheduledFor,
    durationMin:
      typeof raw.durationMin === 'number' && Number.isFinite(raw.durationMin)
        ? Math.max(15, Math.min(240, Math.floor(raw.durationMin)))
        : 45,
    status: normalizeClassStatus(raw.status),
    chargeUsdCents: sanitizeClassChargeUsdCents(raw.chargeUsdCents),
    demo: raw.demo === true ? true : undefined,
    goals: dedupeTrimmed(Array.isArray(raw.goals) ? raw.goals : []),
    activities: dedupeTrimmed(Array.isArray(raw.activities) ? raw.activities : []),
    plannedVocabulary: dedupeTrimmed(Array.isArray(raw.plannedVocabulary) ? raw.plannedVocabulary : []),
    vocabularySetId:
      typeof raw.vocabularySetId === 'string' && raw.vocabularySetId.trim() ? raw.vocabularySetId.trim() : undefined,
    vocabularySetStatus:
      raw.vocabularySetStatus === 'draft' || raw.vocabularySetStatus === 'approved' || raw.vocabularySetStatus === 'published'
        ? raw.vocabularySetStatus
        : undefined,
    unitContextId:
      typeof raw.unitContextId === 'string' && raw.unitContextId.trim() ? raw.unitContextId.trim() : undefined,
    lessonContextId:
      typeof raw.lessonContextId === 'string' && raw.lessonContextId.trim() ? raw.lessonContextId.trim() : undefined,
    selectedSection: sanitizeSelectedSection(raw.selectedSection),
    introducedWords: dedupeTrimmed(Array.isArray(raw.introducedWords) ? raw.introducedWords : []),
    practicedWords: dedupeTrimmed(Array.isArray(raw.practicedWords) ? raw.practicedWords : []),
    reviewedWords: dedupeTrimmed(Array.isArray(raw.reviewedWords) ? raw.reviewedWords : []),
    learnedWords: dedupeTrimmed(Array.isArray(raw.learnedWords) ? raw.learnedWords : []),
    vocabularyFeedback: sanitizeVocabularyFeedback(raw.vocabularyFeedback),
    vocabularyReviewPlan: sanitizeVocabularyReviewPlan(raw.vocabularyReviewPlan),
    practiceItems: sanitizePracticeItems(raw.practiceItems),
    teacherNotes: typeof raw.teacherNotes === 'string' && raw.teacherNotes.trim() ? raw.teacherNotes.trim() : undefined,
    ...(() => {
      const plan = resolveSessionPlanFields({
        planItems: raw.planItems,
        prepTimeBlocks: raw.prepTimeBlocks,
      })
      return {
        planItems: plan.planItems,
        prepTimeBlocks: plan.prepTimeBlocks,
      }
    })(),
    prepOutlineSummary:
      typeof raw.prepOutlineSummary === 'string' && raw.prepOutlineSummary.trim()
        ? raw.prepOutlineSummary.trim()
        : undefined,
    prepNotes: typeof raw.prepNotes === 'string' && raw.prepNotes.trim() ? raw.prepNotes.trim() : undefined,
    prepSkippedPartIds: (() => {
      const ids = dedupeTrimmed(Array.isArray(raw.prepSkippedPartIds) ? raw.prepSkippedPartIds : []).slice(0, 40)
      return ids.length ? ids : undefined
    })(),
    ...sanitizeClassPrepExtras({
      prepPriorities: raw.prepPriorities,
      prepSuggestedActivities: raw.prepSuggestedActivities,
      prepCheckpointMoments: raw.prepCheckpointMoments,
      prepWordsToRevisit: raw.prepWordsToRevisit,
      prepDifferentiationTips: raw.prepDifferentiationTips,
      prepCarryOver: raw.prepCarryOver,
    }),
    classroomHomeGoals: sanitizeClassroomHomeGoals(raw.classroomHomeGoals),
    welcomePrep: sanitizeWelcomePrep(raw.welcomePrep),
    aiPrepSummary:
      typeof raw.aiPrepSummary === 'string' && raw.aiPrepSummary.trim() ? raw.aiPrepSummary.trim() : undefined,
    classStartedAt: optionalIsoString(raw.classStartedAt),
    extendedMinutesTotal: sanitizeExtendedMinutesTotal(raw.extendedMinutesTotal),
    classEndedAt: optionalIsoString(raw.classEndedAt),
    planReviewCompletedAt: optionalIsoString(raw.planReviewCompletedAt),
    homeworkOutcome: sanitizeHomeworkOutcome(raw.homeworkOutcome),
    classEndNote: sanitizeClassEndNote(raw.classEndNote),
    sessionNote: sanitizeSessionNote(raw.sessionNote),
    postClassRecapPromptDismissed: raw.postClassRecapPromptDismissed === true ? true : undefined,
    readingCheckWrapLine: sanitizeReadingCheckWrapLine(raw.readingCheckWrapLine),
    bookmarkAtEnd: sanitizeBookmarkAtEnd(raw.bookmarkAtEnd),
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt.trim() ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt.trim() ? raw.updatedAt : now,
  }
}

function sanitizeWeeklyScheduleConfig(
  raw: Partial<TeacherWeeklyScheduleConfig> | null | undefined,
): TeacherWeeklyScheduleConfig {
  const rawDays = Array.isArray(raw?.workingDays) ? raw.workingDays : [1, 2, 3, 4, 5]
  const workingDays = Array.from(
    new Set(
      rawDays
        .map((day) => Number(day))
        .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6),
    ),
  ).sort((a, b) => a - b)
  const startMinute = Number.isFinite(raw?.startMinute) ? Number(raw?.startMinute) : 9 * 60
  const endMinute = Number.isFinite(raw?.endMinute) ? Number(raw?.endMinute) : 17 * 60
  const normalizedStart = Math.max(0, Math.min(23 * 60 + 30, Math.floor(startMinute / SLOT_MINUTES) * SLOT_MINUTES))
  const normalizedEnd = Math.max(
    normalizedStart + SLOT_MINUTES,
    Math.min(24 * 60, Math.floor(endMinute / SLOT_MINUTES) * SLOT_MINUTES),
  )
  return {
    workingDays: workingDays.length > 0 ? workingDays : [1, 2, 3, 4, 5],
    startMinute: normalizedStart,
    endMinute: normalizedEnd,
    slotMinutes: SLOT_MINUTES,
    ...(raw?.slotTimesAnchoredToStudentTz === true ? { slotTimesAnchoredToStudentTz: true } : {}),
  }
}

function sanitizeWeeklySlotAssignment(raw: Partial<WeeklySlotAssignment> | null | undefined): WeeklySlotAssignment | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.studentId !== 'string') return null
  const id = raw.id.trim()
  const studentId = raw.studentId.trim()
  if (!id || !studentId) return null
  const dayOfWeek = Number(raw.dayOfWeek)
  const startMinute = Number(raw.startMinute)
  const durationMinutes = normalizeClassDurationMinutes(raw.durationMinutes, 30)
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) return null
  if (!Number.isFinite(startMinute)) return null
  const nowIso = new Date().toISOString()
  return {
    id,
    dayOfWeek,
    startMinute: Math.max(0, Math.min(23 * 60 + 30, Math.floor(startMinute / SLOT_MINUTES) * SLOT_MINUTES)),
    durationMinutes,
    studentId,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt.trim() ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt.trim() ? raw.updatedAt : nowIso,
  }
}

function overlapsSlot(a: WeeklySlotAssignment, b: WeeklySlotAssignment): boolean {
  // Absolute overlap across a short device-local horizon (handles different student zones).
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  for (let i = 0; i < 14; i += 1) {
    const day = new Date(today)
    day.setDate(today.getDate() + i)
    const aStart = deviceLocalStartMinuteForSlot(a, day)
    const bStart = deviceLocalStartMinuteForSlot(b, day)
    if (aStart == null || bStart == null) continue
    if (sessionMinutesOverlap(aStart, a.durationMinutes, bStart, b.durationMinutes)) return true
  }
  return false
}

function sessionMinutesOverlap(aStart: number, aDur: number, bStart: number, bDur: number): boolean {
  return aStart < bStart + bDur && bStart < aStart + aDur
}

export function localDateKey(day: Date): string {
  return deviceDateKey(day)
}

function sanitizeWeeklySlotException(
  raw: Partial<WeeklySlotException> | null | undefined,
): WeeklySlotException | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.slotId !== 'string') return null
  const id = raw.id.trim()
  const slotId = raw.slotId.trim()
  const localDate = typeof raw.localDate === 'string' ? raw.localDate.trim() : ''
  if (!id || !slotId || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) return null
  const type = raw.type === 'cancelled' ? 'cancelled' : raw.type === 'rescheduled' ? 'rescheduled' : null
  if (!type) return null
  const nowIso = new Date().toISOString()
  return {
    id,
    slotId,
    localDate,
    type,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt.trim() ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt.trim() ? raw.updatedAt : nowIso,
  }
}

/** Device-local wall clock → UTC ISO (one-off picks, conflict math on the teacher grid). */
function isoForSlotDate(date: Date, startMinute: number): string {
  return isoFromDeviceWallClock(date, startMinute)
}

function studentTimeZoneForId(studentId: string): string {
  const student = getStudents().find((row) => row.id === studentId)
  return resolveStudentTimeZone(student)
}

function deviceLocalStartMinuteForSlot(slot: WeeklySlotAssignment, targetDay: Date): number | null {
  return deviceLocalStartForStudentSlotOnDate({
    slotDayOfWeek: slot.dayOfWeek,
    slotStartMinute: slot.startMinute,
    studentTimeZone: studentTimeZoneForId(slot.studentId),
    targetDay,
  })
}

function occurrenceDateKeyForSession(
  session: Pick<StudentClassSession, 'scheduledFor'>,
  studentId: string,
): string | null {
  const wall = wallClockInZone(session.scheduledFor, studentTimeZoneForId(studentId))
  return wall?.dateKey ?? null
}

/**
 * One-time: rewrite weekly slot day/minute into each student’s timezone and
 * rewrite exception date keys to match. Existing session instants stay.
 */
function persistWeeklyScheduleConfig(next: TeacherWeeklyScheduleConfig): void {
  if (typeof window === 'undefined') return
  if (isWeeklyScheduleDiskActive()) {
    setWeeklyScheduleConfigOnDiskCache(next as unknown as Record<string, unknown>)
    flushWeeklyScheduleToDisk()
  } else {
    try {
      localStorage.setItem(WEEKLY_SCHEDULE_CONFIG_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }
}

export function ensureWeeklySlotsAnchoredToStudentTz(): void {
  if (typeof window === 'undefined') return
  const config = getTeacherWeeklyScheduleConfig()
  if (config.slotTimesAnchoredToStudentTz) return

  const assignments = getWeeklySlotAssignments()
  const studentsById = new Map(getStudents().map((row) => [row.id, row]))
  const nowMs = Date.now()

  const nextAssignments = assignments.map((slot) => {
    const student = studentsById.get(slot.studentId)
    const studentTz = resolveStudentTimeZone(student)
    const futureSessions = (student?.scheduledClasses ?? [])
      .filter((session) => {
        if (session.sourceSlotId !== slot.id) return false
        if (session.status === 'cancelled') return false
        const t = new Date(session.scheduledFor).getTime()
        return Number.isFinite(t) && t >= nowMs - 24 * 60 * 60 * 1000
      })
      .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())

    const fromSession = futureSessions[0]
    if (fromSession) {
      const wall = wallClockInZone(fromSession.scheduledFor, studentTz)
      if (wall) {
        return {
          ...slot,
          dayOfWeek: wall.dayOfWeek,
          startMinute: Math.floor(wall.startMinute / SLOT_MINUTES) * SLOT_MINUTES,
          updatedAt: new Date().toISOString(),
        }
      }
    }

    const converted = deviceWeeklyPatternToStudentZone({
      dayOfWeek: slot.dayOfWeek,
      startMinute: slot.startMinute,
      studentTimeZone: studentTz,
    })
    if (!converted) return slot
    return {
      ...slot,
      dayOfWeek: converted.dayOfWeek,
      startMinute: Math.floor(converted.startMinute / SLOT_MINUTES) * SLOT_MINUTES,
      updatedAt: new Date().toISOString(),
    }
  })

  const oldById = new Map(assignments.map((row) => [row.id, row]))
  const nextExceptions = getWeeklySlotExceptions().map((exception) => {
    const oldSlot = oldById.get(exception.slotId)
    if (!oldSlot) return exception
    const studentTz = resolveStudentTimeZone(studentsById.get(oldSlot.studentId))
    const student = studentsById.get(oldSlot.studentId)
    const matchingSession = (student?.scheduledClasses ?? []).find((session) => {
      if (session.sourceSlotId !== exception.slotId) return false
      return localDateKey(new Date(session.scheduledFor)) === exception.localDate
    })
    if (matchingSession) {
      const wall = wallClockInZone(matchingSession.scheduledFor, studentTz)
      if (wall) return { ...exception, localDate: wall.dateKey, updatedAt: new Date().toISOString() }
    }
    const parts = exception.localDate.split('-').map(Number)
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return exception
    const deviceDay = new Date(parts[0]!, parts[1]! - 1, parts[2]!)
    const iso = isoFromDeviceWallClock(deviceDay, oldSlot.startMinute)
    const wall = wallClockInZone(iso, studentTz)
    if (!wall) return exception
    return { ...exception, localDate: wall.dateKey, updatedAt: new Date().toISOString() }
  })

  if (assignments.length > 0) {
    saveWeeklySlotAssignments(nextAssignments)
    saveWeeklySlotExceptions(nextExceptions)
  }
  persistWeeklyScheduleConfig(
    sanitizeWeeklyScheduleConfig({
      ...config,
      slotTimesAnchoredToStudentTz: true,
    }),
  )
}

function sortClassesByDate(sessions: StudentClassSession[]): StudentClassSession[] {
  return [...sessions].sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())
}

function computeNextClass(sessions: StudentClassSession[]): StudentClassSession | null {
  const now = Date.now()
  const upcoming = sessions
    .filter((session) => {
      if (isClosedClassSessionStatus(session.status) || session.status === 'in_progress') return false
      const ms = new Date(session.scheduledFor).getTime()
      return Number.isFinite(ms) && ms >= now
    })
    .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())
  return upcoming[0] ?? null
}

function formatNextClassLabel(nextClass: StudentClassSession | null): string {
  if (!nextClass) return NEXT_CLASS_LIST_PLACEHOLDER
  const date = new Date(nextClass.scheduledFor)
  if (Number.isNaN(date.getTime())) return nextClass.title
  return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${nextClass.title}`
}

export function getStudentsListView(
  library?: BookLibraryPayload | null,
  options?: { includeOnBreak?: boolean; includeFormer?: boolean },
): StudentListItemView[] {
  ensureStudentAssignmentsMigrated()
  generateScheduledClassesWindow(30)
  const knownStudents = getKnownStudentSummaries()
  const storedStudents = getStudents()
  const studentsByKey = new Map(storedStudents.map((student) => [normalizeStudentKey(student.name), student]))
  const quizzes = getQuizzes()
  const progressMap = getStudentProgressMap()
  let dirty = false

  for (const known of knownStudents) {
    const key = normalizeStudentKey(known.name)
    if (studentsByKey.has(key)) continue
    const now = new Date().toISOString()
    const created: StudentRecord = {
      id: generateStudentId(),
      name: known.name,
      createdAt: now,
      updatedAt: now,
      assignedQuizIds: [],
      rosterStatus: 'active',
      timeZone: DEFAULT_STUDENT_TIME_ZONE,
    }
    saveStudent(created)
    studentsByKey.set(key, created)
  }

  const knownByKey = new Map(knownStudents.map((student) => [normalizeStudentKey(student.name), student]))
  const includeOnBreak = options?.includeOnBreak === true
  const includeFormer = options?.includeFormer === true
  const allStudents = [...studentsByKey.values()]
    .filter((student) => {
      const status = resolveStudentRosterStatus(student)
      if (status === 'active') return true
      if (status === 'on_break') return includeOnBreak
      if (status === 'former') return includeFormer
      return false
    })
    .sort((a, b) => a.name.localeCompare(b.name))
  const allWeeklySlots = getWeeklySlotAssignments()
  const weeklySlotStudentIds = new Set(
    allWeeklySlots
      .map((slot) => slot.studentId)
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
  )

  const students = allStudents.map((student) => {
    const studentKey = normalizeStudentKey(student.name)
    const known = knownByKey.get(studentKey)
    const catalog = catalogForStudentRecord(student, quizzes)
    let progress = progressMap[studentKey]
    if (!progress) {
      progress = createInitialProgressRecord(studentKey, catalog)
      progressMap[studentKey] = progress
      dirty = true
    } else if (!progressMatchesCatalog(progress, catalog)) {
      progress = reconcileProgressWithCatalog(progress, catalog)
      progressMap[studentKey] = progress
      dirty = true
    }

    const completedCount = progress.challenges.filter((challenge) => challenge.status === 'completed').length
    const unlockedChallenge = progress.challenges.find((challenge) => challenge.status === 'unlocked')
    const unlockedOrder = unlockedChallenge
      ? (catalog.find((challenge) => challenge.id === unlockedChallenge.challengeId)?.order ?? 0)
      : 0
    const currentChallengeLabel =
      catalog.length === 0
        ? 'No challenges assigned yet'
        : unlockedOrder > 0
          ? `Current challenge: ${unlockedOrder}`
          : completedCount >= catalog.length && catalog.length > 0
            ? 'All assigned challenges completed'
            : 'No challenges assigned yet'

    const progressLabel =
      catalog.length > 0
        ? `${Math.round((completedCount / catalog.length) * 100)}% progress`
        : estimateProgress(known?.totalQuizzes ?? 0)

    const curriculum = resolveCurriculumForStudentCard(student, library)
    const scheduledClasses = sortClassesByDate(
      (student.scheduledClasses ?? [])
        .map((session) => sanitizeClassSession(session))
        .filter((session): session is StudentClassSession => !!session),
    )
    const nextClass = computeNextClass(scheduledClasses)
    const setup = resolveStudentSetupStatus({
      studentId: student.id,
      assignedBookIds: student.assignedBookIds,
      nextClass,
      weeklySlotStudentIds,
      weeklySlots: allWeeklySlots,
      nextClassLabel: formatNextClassLabel(nextClass),
      hasBookedClass: studentHasBookedClass(scheduledClasses),
    })
    const onBreak = isStudentOnBreak(student)
    const former = isStudentFormer(student)
    const offActiveRoster = onBreak || former
    const paymentAgreement = resolveStudentPaymentAgreement(student.paymentAgreement)
    const paymentInvoices = resolveStudentPaymentInvoices(student.paymentInvoices)
    const paymentDraft = paymentAgreement.onParentInvoices
      ? resolveStudentPaymentDraft(student.paymentDraft)
      : null

    return {
      id: student.id,
      studentKey,
      name: student.name,
      avatarUrl: student.avatarUrl,
      coverPhotoUrl: student.coverPhotoUrl?.trim() || undefined,
      levelLabel: estimateLevel(known?.totalQuizzes ?? 0),
      progressLabel,
      coinsLabel: `Coins: ${progress.totalCoins}`,
      currentChallengeLabel,
      totalAttempts: known?.totalQuizzes ?? 0,
      lastActiveLabel: known ? formatLastActive(known.lastDate) : 'No activity yet',
      nextClassLabel: former ? 'Former' : onBreak ? 'On break' : formatNextClassLabel(nextClass),
      nextClassAt: offActiveRoster || !nextClass ? null : nextClass.scheduledFor,
      nextClassId: offActiveRoster || !nextClass ? null : nextClass.id,
      curriculumBookLabel: curriculum.book,
      curriculumUnitLabel: curriculum.unit,
      curriculumPageLabel: curriculum.page,
      curriculumThumbFilePath: curriculum.thumbFilePath,
      curriculumThumbUnitId: curriculum.thumbUnitId,
      curriculumThumbPage: curriculum.thumbPage,
      createdAt: student.createdAt,
      needsSetup: offActiveRoster ? false : setup.needsSetup,
      setupHint: former
        ? 'Former — kept for history'
        : onBreak
          ? 'On break — not on the active roster'
          : setup.setupHint,
      finishSetupHref: buildStudentFinishSetupHref(student.id, setup),
      openPlanHref: buildStudentOpenPlanHref(student.id),
      isOnBreak: onBreak,
      onBreakAt: typeof student.onBreakAt === 'string' ? student.onBreakAt : undefined,
      isFormer: former,
      formerAt: typeof student.formerAt === 'string' ? student.formerAt : undefined,
      timeZone: resolveStudentTimeZone(student),
      paymentMarker: resolveStudentPaymentMarker({
        onParentInvoices: paymentAgreement.onParentInvoices,
        hasDraft: Boolean(paymentDraft),
        invoices: paymentInvoices,
      }),
    }
  })

  if (dirty) saveStudentProgressMap(progressMap)
  return students
}

export function getStudentSetupStatus(studentId: string): StudentSetupStatus {
  ensureStudentAssignmentsMigrated()
  generateScheduledClassesWindow(30)
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) {
    return {
      needsSetup: false,
      setupHint: '',
      hasBook: true,
      hasWeeklySlot: true,
      hasUpcomingClass: true,
      weeklySlotSummary: '',
      nextClassLabel: '',
    }
  }
  // Off-roster students keep history readable; do not force the setup checklist.
  if (!isStudentActive(student)) {
    const hint = isStudentFormer(student)
      ? 'Former — kept for history'
      : 'On break — not on the active roster'
    return {
      needsSetup: false,
      setupHint: hint,
      hasBook: true,
      hasWeeklySlot: true,
      hasUpcomingClass: true,
      weeklySlotSummary: '',
      nextClassLabel: '',
    }
  }
  const allWeeklySlots = getWeeklySlotAssignments()
  const weeklySlotStudentIds = new Set(
    allWeeklySlots
      .map((slot) => slot.studentId)
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
  )
  const scheduledClasses = sortClassesByDate(
    (student.scheduledClasses ?? [])
      .map((session) => sanitizeClassSession(session))
      .filter((session): session is StudentClassSession => !!session),
  )
  const nextClass = computeNextClass(scheduledClasses)
  return resolveStudentSetupStatus({
    studentId: student.id,
    assignedBookIds: student.assignedBookIds,
    nextClass,
    weeklySlotStudentIds,
    weeklySlots: allWeeklySlots,
    nextClassLabel: formatNextClassLabel(nextClass),
    hasBookedClass: studentHasBookedClass(scheduledClasses),
  })
}

export function getStudentProfileView(
  studentId: string,
  library?: BookLibraryPayload | null,
): StudentProfileView | null {
  generateScheduledClassesWindow(30)
  const students = getStudentsListView(library, { includeOnBreak: true, includeFormer: true })
  const student =
    students.find((item) => item.id === studentId) ??
    students.find((item) =>
      item.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') === studentId,
    )
  if (!student) return null
  const registryRecord = getStudents().find((s) => s.id === student.id)
  const scheduledClasses = sortClassesByDate(
    (registryRecord?.scheduledClasses ?? [])
      .map((session) => sanitizeClassSession(session))
      .filter((session): session is StudentClassSession => !!session),
  )
  const progress = getStudentProgressMap()[student.studentKey]
  const challengeItems = getChallengeItemsForStudent(student.studentKey)
  const challengeTitleById = new Map(challengeItems.map((item) => [item.id, item.title]))
  const rawTxs = [...(progress?.coinTransactions ?? [])]
  const chronological = [...rawTxs].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  )
  let running = 0
  const balanceAfterById = new Map<string, number>()
  for (const tx of chronological) {
    running += tx.amount
    balanceAfterById.set(tx.id, running)
  }
  const coinTransactions = [...rawTxs]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((tx) => ({
      id: tx.id,
      amount: tx.amount,
      createdAt: tx.createdAt,
      reasonLabel: 'Challenge completion',
      challengeTitle: challengeTitleById.get(tx.challengeId),
      balanceAfter: balanceAfterById.get(tx.id) ?? 0,
    }))

  return {
    ...student,
    completedChallengesLabel: `${student.progressLabel.replace(' progress', '')} complete`,
    nextChallengeLabel: student.currentChallengeLabel,
    recentActivity: [
      `Last active ${student.lastActiveLabel}`,
      `${student.totalAttempts} total attempts recorded`,
      student.currentChallengeLabel,
    ],
    practiceSummary: 'Practice assignments will appear here.',
    challengeSummary:
      'Assign quizzes below in order; the student unlocks the path one step at a time. Empty until you assign.',
    totalCoins: progress?.totalCoins ?? 0,
    coinTransactions,
    challengeItems,
    avatarSummary: 'Avatar unlocks and cosmetics will plug in here.',
    infoSummary: 'Your teacher manages your path and settings from the plan screen.',
    coverPhotoUrl: registryRecord?.coverPhotoUrl?.trim() || undefined,
    defaultDifficultyTier: registryRecord?.defaultDifficultyTier ?? DEFAULT_PLAY_TIER,
    assignedBookIds: dedupeStrings(registryRecord?.assignedBookIds ?? []),
    bookAssignmentStatus: (() => {
      const status = sanitizeBookAssignmentStatus(registryRecord?.bookAssignmentStatus)
      return Object.keys(status).length > 0 ? status : undefined
    })(),
    assignedUnitRefs: dedupeUnitRefs(registryRecord?.assignedUnitRefs ?? []),
    curriculumAnchorSectionId: registryRecord?.curriculumAnchorSectionId?.trim() || undefined,
    curriculumBookStarts: sanitizeCurriculumBookStarts(registryRecord?.curriculumBookStarts),
    curriculumHistory: [...(registryRecord?.curriculumHistory ?? [])].sort(
      (a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime(),
    ),
    scheduledClasses,
    showFirstClassWelcome: studentShowsFirstClassWelcome(registryRecord),
    timeZone: resolveStudentTimeZone(registryRecord),
    paymentAgreement: (() => {
      const regular = resolveStudentRegularClassSummary({
        weeklySlots: getWeeklySlotAssignments()
          .filter((slot) => slot.studentId === student.id)
          .map((slot) => ({
            dayOfWeek: slot.dayOfWeek,
            startMinute: slot.startMinute,
            durationMinutes: slot.durationMinutes,
          })),
        classDurations: scheduledClasses.map((session) => session.durationMin),
      })
      return resolveStudentPaymentAgreement(registryRecord?.paymentAgreement, regular)
    })(),
    paymentDraft: (() => {
      const agreement = resolveStudentPaymentAgreement(registryRecord?.paymentAgreement)
      if (!agreement.onParentInvoices) return null
      return resolveStudentPaymentDraft(registryRecord?.paymentDraft)
    })(),
    paymentInvoices: (() => {
      const agreement = resolveStudentPaymentAgreement(registryRecord?.paymentAgreement)
      if (!agreement.onParentInvoices) return []
      return resolveStudentPaymentInvoices(registryRecord?.paymentInvoices)
        .map(paymentInvoiceToView)
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    })(),
  }
}

function getChallengeItemsForStudent(studentKey: string) {
  ensureStudentAssignmentsMigrated()
  const quizzes = getQuizzes()
  const record = getStudents().find((s) => normalizeStudentKey(s.name) === studentKey)
  const catalog = catalogForStudentRecord(record, quizzes)
  const map = getStudentProgressMap()
  const progress = map[studentKey] ?? createInitialProgressRecord(studentKey, catalog)
  const byId = new Map(progress.challenges.map((challenge) => [challenge.challengeId, challenge]))
  return catalog.map((challenge) => {
    const saved = byId.get(challenge.id)
    return {
      id: challenge.id,
      quizId: challenge.quizId,
      title: challenge.title,
      description: challenge.description,
      status: saved?.status ?? 'locked',
      bestScorePct: saved?.bestScorePct ?? 0,
      attemptCount: saved?.attemptCount ?? 0,
      coinReward: challenge.coinReward,
    }
  })
}

export function isValidStudentProfileTab(tab: string | null | undefined): tab is StudentProfileTab {
  return !!tab && PROFILE_TABS.includes(tab as StudentProfileTab)
}

function dedupeQuizIds(ids: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of ids) {
    if (seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

function dedupeStrings(ids: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of ids) {
    const trimmed = id.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
  }
  return out
}

function dedupeUnitRefs(
  refs: Array<{ bookId: string; unitId: string }>,
): Array<{ bookId: string; unitId: string }> {
  const seen = new Set<string>()
  const out: Array<{ bookId: string; unitId: string }> = []
  for (const ref of refs) {
    const bookId = ref.bookId.trim()
    const unitId = ref.unitId.trim()
    if (!bookId || !unitId) continue
    const key = `${bookId}::${unitId}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ bookId, unitId })
  }
  return out
}

function resolveCurriculumForStudentCard(
  record: StudentRecord,
  library: BookLibraryPayload | null | undefined,
  numberingMode: PageNumberingMode = 'mapped',
): {
  book: string
  unit: string
  page: string
  thumbFilePath: string | null
  thumbUnitId: string | null
  thumbPage: number | null
} {
  const books = library?.books ?? []
  const bookMap = new Map(books.map((b) => [b.id, b]))
  const resolveBook = (bookId: string) => {
    const t = bookMap.get(bookId)?.title?.trim()
    return t || bookId || '—'
  }
  const resolveUnit = (bookId: string, unitId: string) => {
    const unit = bookMap.get(bookId)?.units.find((u) => u.id === unitId)
    const t = unit?.title?.trim()
    return t || unitId || '—'
  }
  const unitFilePath = (bookId: string, unitId: string): string | null => {
    const fp = bookMap.get(bookId)?.units.find((u) => u.id === unitId)?.filePath?.trim()
    return fp || null
  }

  const assignedIds = dedupeStrings(record.assignedBookIds ?? [])
  const classIds = new Set(inClassBookIds(assignedIds, record.bookAssignmentStatus))
  const onDesk = (bookId: string) => {
    const id = bookId.trim()
    if (!id) return false
    if (assignedIds.length === 0) return true
    return classIds.has(id)
  }

  const history = [...(record.curriculumHistory ?? [])]
    .filter((entry) => onDesk(entry.bookId))
    .sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime())
  if (history.length > 0) {
    const h = history[0]
    const pageNum = Number.isFinite(h.page) ? Math.max(1, Math.floor(h.page)) : 1
    const histBook = bookMap.get(h.bookId)
    const histUnit = histBook?.units.find((u) => u.id === h.unitId)
    const displayPage = mapPdfPageToDisplayLabel(pageNum, histBook, histUnit, null, numberingMode)
    const fp = unitFilePath(h.bookId, h.unitId)
    return {
      book: resolveBook(h.bookId),
      unit: resolveUnit(h.bookId, h.unitId),
      page: displayPage,
      thumbFilePath: fp,
      thumbUnitId: fp ? h.unitId : null,
      thumbPage: fp ? pageNum : null,
    }
  }

  const bookStarts = sanitizeCurriculumBookStarts(record.curriculumBookStarts)
  const startEntries = Object.entries(bookStarts)
    .filter(([bookId]) => onDesk(bookId))
    .sort((a, b) => new Date(b[1].updatedAt).getTime() - new Date(a[1].updatedAt).getTime())
  if (startEntries.length > 0) {
    const [bookId, start] = startEntries[0]!
    const pageNum =
      typeof start.mappedPage === 'number' && Number.isFinite(start.mappedPage) && start.mappedPage >= 1
        ? Math.floor(start.mappedPage)
        : 1
    const startBook = bookMap.get(bookId)
    const startUnit = startBook?.units.find((u) => u.id === start.unitId)
    const displayPage = mapPdfPageToDisplayLabel(pageNum, startBook, startUnit, null, numberingMode)
    const fp = unitFilePath(bookId, start.unitId)
    return {
      book: resolveBook(bookId),
      unit: resolveUnit(bookId, start.unitId),
      page: displayPage,
      thumbFilePath: fp,
      thumbUnitId: fp ? start.unitId : null,
      thumbPage: fp ? pageNum : null,
    }
  }

  const refs = dedupeUnitRefs(record.assignedUnitRefs ?? []).filter((ref) => onDesk(ref.bookId))
  if (refs.length > 0) {
    const r = refs[0]
    const fp = unitFilePath(r.bookId, r.unitId)
    return {
      book: resolveBook(r.bookId),
      unit: resolveUnit(r.bookId, r.unitId),
      page: '—',
      thumbFilePath: fp,
      thumbUnitId: fp ? r.unitId : null,
      thumbPage: fp ? 1 : null,
    }
  }

  const bookIds = assignedIds.length > 0 ? [...classIds] : []
  if (bookIds.length > 0) {
    const bid = bookIds[0]
    return {
      book: resolveBook(bid),
      unit: '—',
      page: '—',
      thumbFilePath: null,
      thumbUnitId: null,
      thumbPage: null,
    }
  }

  return {
    book: 'Not assigned',
    unit: '—',
    page: '—',
    thumbFilePath: null,
    thumbUnitId: null,
    thumbPage: null,
  }
}

/** Ordered challenge path for a student; used by the teacher Challenges tab. */
export function getStudentAssignedQuizIds(studentId: string): string[] | null {
  ensureStudentAssignmentsMigrated()
  const student = getStudents().find((s) => s.id === studentId)
  if (!student) return null
  return Array.isArray(student.assignedQuizIds) ? [...student.assignedQuizIds] : []
}

export function getTeacherWeeklyScheduleConfig(): TeacherWeeklyScheduleConfig {
  if (typeof window === 'undefined') return sanitizeWeeklyScheduleConfig(null)
  if (isWeeklyScheduleDiskActive()) {
    const disk = getWeeklyScheduleDiskCache()
    return sanitizeWeeklyScheduleConfig(
      (disk?.config ?? null) as Partial<TeacherWeeklyScheduleConfig> | null,
    )
  }
  try {
    const raw = localStorage.getItem(WEEKLY_SCHEDULE_CONFIG_KEY)
    const parsed = raw ? (JSON.parse(raw) as Partial<TeacherWeeklyScheduleConfig>) : null
    return sanitizeWeeklyScheduleConfig(parsed)
  } catch {
    return sanitizeWeeklyScheduleConfig(null)
  }
}

export function saveTeacherWeeklyScheduleConfig(input: Partial<TeacherWeeklyScheduleConfig>): { ok: true } {
  if (typeof window !== 'undefined') {
    const previous = getTeacherWeeklyScheduleConfig()
    const next = sanitizeWeeklyScheduleConfig({
      ...previous,
      ...input,
      slotTimesAnchoredToStudentTz:
        input.slotTimesAnchoredToStudentTz === true || previous.slotTimesAnchoredToStudentTz === true
          ? true
          : input.slotTimesAnchoredToStudentTz,
    })
    persistWeeklyScheduleConfig(next)
  }
  generateScheduledClassesWindow(30)
  return { ok: true }
}

export function getWeeklySlotAssignments(): WeeklySlotAssignment[] {
  if (typeof window === 'undefined') return []
  try {
    let parsed: Array<Partial<WeeklySlotAssignment>> = []
    if (isWeeklyScheduleDiskActive()) {
      const disk = getWeeklyScheduleDiskCache()
      parsed = Array.isArray(disk?.assignments)
        ? (disk.assignments as Array<Partial<WeeklySlotAssignment>>)
        : []
    } else {
      const raw = localStorage.getItem(WEEKLY_SLOT_ASSIGNMENTS_KEY)
      parsed = raw ? (JSON.parse(raw) as Array<Partial<WeeklySlotAssignment>>) : []
    }
    return parsed
      .map((item) => sanitizeWeeklySlotAssignment(item))
      .filter((item): item is WeeklySlotAssignment => !!item)
      .sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || (a.startMinute - b.startMinute))
  } catch {
    return []
  }
}

function isBrowserStorageQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const name = 'name' in err && typeof (err as { name?: unknown }).name === 'string' ? (err as { name: string }).name : ''
  const message =
    'message' in err && typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message
      : ''
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    /exceeded the quota|quotaexceeded/i.test(message)
  )
}

const BROWSER_STORAGE_FULL_MESSAGE =
  'Browser storage is full. Download a backup in Settings, free some space, then try again.'

/** Drop schedule exceptions older than keepDays (local calendar days). */
function pruneStaleWeeklySlotExceptions(
  rows: WeeklySlotException[],
  keepDays: number = 45,
): WeeklySlotException[] {
  const cutoff = new Date()
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - Math.max(1, Math.floor(keepDays)))
  const cutoffKey = localDateKey(cutoff)
  return rows.filter((row) => row.localDate >= cutoffKey)
}

function saveWeeklySlotAssignments(next: WeeklySlotAssignment[]): void {
  if (typeof window === 'undefined') return
  if (isWeeklyScheduleDiskActive()) {
    setWeeklySlotAssignmentsOnDiskCache(next)
    flushWeeklyScheduleToDisk()
    return
  }
  try {
    localStorage.setItem(WEEKLY_SLOT_ASSIGNMENTS_KEY, JSON.stringify(next))
  } catch (err) {
    if (isBrowserStorageQuotaError(err)) {
      throw new Error(BROWSER_STORAGE_FULL_MESSAGE)
    }
    throw err
  }
}

export function getWeeklySlotExceptions(): WeeklySlotException[] {
  if (typeof window === 'undefined') return []
  try {
    let parsed: Array<Partial<WeeklySlotException>> = []
    if (isWeeklyScheduleDiskActive()) {
      const disk = getWeeklyScheduleDiskCache()
      parsed = Array.isArray(disk?.exceptions)
        ? (disk.exceptions as Array<Partial<WeeklySlotException>>)
        : []
    } else {
      const raw = localStorage.getItem(WEEKLY_SLOT_EXCEPTIONS_KEY)
      parsed = raw ? (JSON.parse(raw) as Array<Partial<WeeklySlotException>>) : []
    }
    return parsed
      .map((item) => sanitizeWeeklySlotException(item))
      .filter((item): item is WeeklySlotException => !!item)
  } catch {
    return []
  }
}

function saveWeeklySlotExceptions(next: WeeklySlotException[]): void {
  if (typeof window === 'undefined') return
  const pruned = pruneStaleWeeklySlotExceptions(next, 45)
  if (isWeeklyScheduleDiskActive()) {
    setWeeklySlotExceptionsOnDiskCache(pruned)
    flushWeeklyScheduleToDisk()
    return
  }
  const write = (rows: WeeklySlotException[]) => {
    localStorage.setItem(WEEKLY_SLOT_EXCEPTIONS_KEY, JSON.stringify(rows))
  }
  try {
    write(pruned)
  } catch (err) {
    if (!isBrowserStorageQuotaError(err)) throw err
    const tighter = pruneStaleWeeklySlotExceptions(pruned, 14)
    try {
      write(tighter)
    } catch (retryErr) {
      if (isBrowserStorageQuotaError(retryErr)) {
        throw new Error(BROWSER_STORAGE_FULL_MESSAGE)
      }
      throw retryErr
    }
  }
}

function upsertWeeklySlotException(input: {
  slotId: string
  localDate: string
  type: WeeklySlotException['type']
}): WeeklySlotException {
  const nowIso = new Date().toISOString()
  const existing = getWeeklySlotExceptions()
  const found = existing.find(
    (row) => row.slotId === input.slotId && row.localDate === input.localDate,
  )
  if (found) {
    const next = existing.map((row) =>
      row.id === found.id
        ? { ...row, type: input.type, updatedAt: nowIso }
        : row,
    )
    saveWeeklySlotExceptions(next)
    return { ...found, type: input.type, updatedAt: nowIso }
  }
  const created: WeeklySlotException = {
    id: `slot-ex-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    slotId: input.slotId,
    localDate: input.localDate,
    type: input.type,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  saveWeeklySlotExceptions([...existing, created])
  return created
}

function removeWeeklySlotExceptionsForSlot(slotId: string): void {
  const next = getWeeklySlotExceptions().filter((row) => row.slotId !== slotId)
  saveWeeklySlotExceptions(next)
}

function studentNameForId(studentId: string): string {
  return getStudents().find((row) => row.id === studentId)?.name.trim() || 'Student'
}

function isSchedulableStudent(student: StudentRecord | undefined): student is StudentRecord {
  return !!student && isStudentActive(student)
}

function inactiveRosterScheduleError(student: Pick<StudentRecord, 'rosterStatus'>): string {
  if (isStudentFormer(student)) {
    return 'This student is former. Restore them before scheduling a class.'
  }
  return 'This student is on break. Restore them before scheduling a class.'
}

function inactiveRosterWeeklyError(student: Pick<StudentRecord, 'rosterStatus'>): string {
  if (isStudentFormer(student)) {
    return 'This student is former. Restore them before setting a weekly time.'
  }
  return 'This student is on break. Restore them before setting a weekly time.'
}

function weeklySlotConflictMessage(collision: WeeklySlotAssignment): string {
  // Conflict copy is for the teacher calendar — show device-local day/time.
  let dayOfWeek = collision.dayOfWeek
  let startMinute = collision.startMinute
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  for (let i = 0; i < 14; i += 1) {
    const day = new Date(today)
    day.setDate(today.getDate() + i)
    const localStart = deviceLocalStartMinuteForSlot(collision, day)
    if (localStart != null) {
      dayOfWeek = day.getDay()
      startMinute = localStart
      break
    }
  }
  return formatScheduleConflictError({
    kind: 'weekly_slot',
    studentName: studentNameForId(collision.studentId),
    dayOfWeek,
    startMinute,
    durationMinutes: collision.durationMinutes,
  })
}

function slotHasExceptionOnDate(slotId: string, occurrenceDateKey: string): boolean {
  return getWeeklySlotExceptions().some(
    (row) => row.slotId === slotId && row.localDate === occurrenceDateKey,
  )
}

function slotWouldBlockTimeOnDate(
  slot: WeeklySlotAssignment,
  targetDay: Date,
  snappedStart: number,
  durationMinutes: number,
): boolean {
  const deviceStart = deviceLocalStartMinuteForSlot(slot, targetDay)
  if (deviceStart == null) return false

  const student = getStudents().find((row) => row.id === slot.studentId)
  if (!isSchedulableStudent(student)) return false

  const occurrenceIso = isoForSlotDate(targetDay, deviceStart)
  const occurrenceDate = occurrenceDateKeyForSession({ scheduledFor: occurrenceIso }, slot.studentId)
  if (occurrenceDate && slotHasExceptionOnDate(slot.id, occurrenceDate)) return false

  const deviceDayKey = localDateKey(targetDay)
  const sessionsOnDate = (student.scheduledClasses ?? []).filter((session) => {
    if (session.sourceSlotId !== slot.id) return false
    const when = new Date(session.scheduledFor)
    return Number.isFinite(when.getTime()) && localDateKey(when) === deviceDayKey
  })

  if (
    sessionsOnDate.some(
      (session) => session.status !== 'cancelled' && session.status !== 'completed',
    )
  ) {
    return false
  }

  if (sessionsOnDate.length > 0) {
    return false
  }

  return sessionMinutesOverlap(snappedStart, durationMinutes, deviceStart, slot.durationMinutes)
}

export function findScheduleConflictOnDate(
  excludeSessionId: string | null,
  targetDay: Date,
  startMinute: number,
  durationMinutes: number,
  options?: { excludeSlotId?: string },
): ScheduleConflict | null {
  const snappedStart = Math.floor(startMinute / SLOT_MINUTES) * SLOT_MINUTES
  const excludeSlotId = options?.excludeSlotId?.trim() || null
  const targetStartMs = new Date(
    targetDay.getFullYear(),
    targetDay.getMonth(),
    targetDay.getDate(),
    0,
    0,
    0,
    0,
  ).getTime()
  const targetEndMs = targetStartMs + 24 * 60 * 60 * 1000

  for (const student of getActiveStudents()) {
    for (const session of student.scheduledClasses ?? []) {
      if (excludeSessionId && session.id === excludeSessionId) continue
      if (excludeSlotId && session.sourceSlotId?.trim() === excludeSlotId) continue
      // Every visible calendar status blocks the slot — no double booking.
      const when = new Date(session.scheduledFor)
      const t = when.getTime()
      if (!Number.isFinite(t) || t < targetStartMs || t >= targetEndMs) continue
      const otherStart = when.getHours() * 60 + when.getMinutes()
      const otherDur = session.durationMin
      if (sessionMinutesOverlap(snappedStart, durationMinutes, otherStart, otherDur)) {
        return {
          kind: 'session',
          studentName: student.name.trim() || 'Student',
          scheduledFor: session.scheduledFor,
          durationMin: otherDur,
        }
      }
    }
  }

  for (const slot of getWeeklySlotAssignments()) {
    if (excludeSlotId && slot.id === excludeSlotId) continue
    if (!slotWouldBlockTimeOnDate(slot, targetDay, snappedStart, durationMinutes)) continue
    return {
      kind: 'weekly_slot',
      studentName: studentNameForId(slot.studentId),
      dayOfWeek: slot.dayOfWeek,
      startMinute: slot.startMinute,
      durationMinutes: slot.durationMinutes,
      onDate: localDateKey(targetDay),
    }
  }

  return null
}

/** True when a weekly pattern would collide with sessions/slots over the next N days. */
function findWeeklyPatternHorizonConflict(
  assignment: WeeklySlotAssignment,
  excludeSlotId?: string,
  daysAhead: number = 30,
): ScheduleConflict | null {
  const windowDays = Math.max(1, Math.min(CLASS_GENERATION_MAX_DAYS, Math.floor(daysAhead)))
  generateScheduledClassesWindow(windowDays)

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const horizon = new Date(today)
  horizon.setDate(horizon.getDate() + windowDays)
  const cursor = new Date(today)

  while (cursor < horizon) {
    const deviceStart = deviceLocalStartMinuteForSlot(assignment, cursor)
    if (deviceStart != null) {
      const occurrenceIso = isoForSlotDate(cursor, deviceStart)
      const occurrenceDate = occurrenceDateKeyForSession(
        { scheduledFor: occurrenceIso },
        assignment.studentId,
      )
      if (excludeSlotId && occurrenceDate) {
        const exception = getWeeklySlotExceptions().find(
          (row) => row.slotId === excludeSlotId && row.localDate === occurrenceDate,
        )
        if (exception) {
          cursor.setDate(cursor.getDate() + 1)
          continue
        }
      }
      const conflict = findScheduleConflictOnDate(
        null,
        cursor,
        deviceStart,
        assignment.durationMinutes,
        { excludeSlotId },
      )
      if (conflict) return conflict
    }
    cursor.setDate(cursor.getDate() + 1)
  }

  return null
}

export type ScheduleMutationResult<T extends object = object> =
  | ({ ok: true } & T)
  | {
      ok: false
      error: string
      canOverride?: boolean
      blockReason?: TeachingAvailabilityBlockReason
    }

export function validateSingleOccurrenceReschedule(
  studentId: string,
  sessionId: string | null,
  targetDay: Date,
  startMinute: number,
  durationMinutes: number,
  options?: ScheduleWriteOptions,
): ScheduleMutationResult {
  const config = getTeacherWeeklyScheduleConfig()
  const availability = evaluateTeachingAvailability({
    dayOfWeek: targetDay.getDay(),
    startMinute,
    durationMinutes,
    workingDays: config.workingDays,
    rangeStartMinute: config.startMinute,
    rangeEndMinute: config.endMinute,
    hoursError: 'Time is outside your configured teaching hours.',
  })
  if (!availability.ok && options?.allowOutsideTeachingAvailability !== true) {
    return teachingAvailabilityFailure(availability)
  }

  generateScheduledClassesWindow(daysAheadToCover(targetDay))

  const conflict = findScheduleConflictOnDate(sessionId, targetDay, startMinute, durationMinutes)
  if (conflict) {
    return { ok: false, error: formatScheduleConflictError(conflict) }
  }

  return { ok: true }
}

export function rescheduleSingleClassOccurrence(
  studentId: string,
  sessionId: string,
  targetDay: Date,
  startMinute: number,
  durationMinutes: number,
  options?: ScheduleWriteOptions,
): ScheduleMutationResult {
  const validated = validateSingleOccurrenceReschedule(
    studentId,
    sessionId,
    targetDay,
    startMinute,
    durationMinutes,
    options,
  )
  if (!validated.ok) return validated

  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const session = (student.scheduledClasses ?? []).find((row) => row.id === sessionId)
  if (!session) return { ok: false, error: 'Class session not found.' }
  const slotId = session.sourceSlotId?.trim()
  if (!slotId) return { ok: false, error: 'This class is not tied to a weekly slot.' }

  const originalDate = new Date(session.scheduledFor)
  if (!Number.isFinite(originalDate.getTime())) {
    return { ok: false, error: 'Invalid class date.' }
  }
  const originalLocalDate = occurrenceDateKeyForSession(session, studentId)
  if (!originalLocalDate) {
    return { ok: false, error: 'Invalid class date.' }
  }

  const snappedStart = Math.floor(startMinute / SLOT_MINUTES) * SLOT_MINUTES
  const scheduledFor = isoForSlotDate(
    new Date(targetDay.getFullYear(), targetDay.getMonth(), targetDay.getDate()),
    snappedStart,
  )
  const nowIso = new Date().toISOString()

  upsertWeeklySlotException({
    slotId,
    localDate: originalLocalDate,
    type: 'rescheduled',
  })

  const nextSessions = sortClassesByDate(
    (student.scheduledClasses ?? [])
      .map((row) => {
        if (row.id !== sessionId) return row
        return {
          ...row,
          scheduledFor,
          durationMin: durationMinutes,
          updatedAt: nowIso,
        }
      })
      .map((row) => sanitizeClassSession(row))
      .filter((row): row is StudentClassSession => !!row),
  )
  const placed = placedHomeworkReviews(student.id, nextSessions, student.pendingPlanCarryOver, student.homeworkReviewQueue)
  const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)

  saveStudent({
    ...queued,
    scheduledClasses: placed.sessions,
    ...(placed.pending ? { pendingPlanCarryOver: placed.pending } : {}),
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

export type CreateOneOffClassOptions = ScheduleWriteOptions & {
  /** Per-class USD cents. `0` = gift. Omitted = normal rate. */
  chargeUsdCents?: number
  /** Trial / demo class. */
  demo?: boolean
}

export function createOneOffClassSession(
  studentId: string,
  targetDay: Date,
  startMinute: number,
  durationMinutes: number,
  options?: CreateOneOffClassOptions,
): ScheduleMutationResult<{ session: StudentClassSession }> {
  const studentCheck = getStudents().find((row) => row.id === studentId)
  if (!studentCheck) return { ok: false, error: 'Student not found.' }
  if (!isStudentActive(studentCheck)) {
    return { ok: false, error: inactiveRosterScheduleError(studentCheck) }
  }

  const validated = validateSingleOccurrenceReschedule(
    studentId,
    null,
    targetDay,
    startMinute,
    durationMinutes,
    options,
  )
  if (!validated.ok) return validated

  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }

  const chargeCheck = validateClassChargeAgainstAgreement(
    options?.chargeUsdCents,
    resolveStudentPaymentAgreement(student.paymentAgreement).rateUsdCents,
  )
  if (!chargeCheck.ok) return chargeCheck

  const snappedStart = Math.floor(startMinute / SLOT_MINUTES) * SLOT_MINUTES
  const scheduledFor = isoForSlotDate(
    new Date(targetDay.getFullYear(), targetDay.getMonth(), targetDay.getDate()),
    snappedStart,
  )

  return upsertStudentClassSession(studentId, {
    title: `${student.name.trim() || 'Student'} class`,
    scheduledFor,
    durationMin: durationMinutes,
    status: 'planned',
    chargeUsdCents: chargeCheck.chargeUsdCents,
    demo: options?.demo === true ? true : undefined,
  })
}

/**
 * Validate a per-class charge override.
 * `undefined` / omitted clears to normal rate (returned as undefined).
 * `0` is a gift. A positive amount must be below the standing rate when one exists.
 */
export function validateClassChargeAgainstAgreement(
  chargeUsdCents: number | null | undefined,
  rateUsdCents: number | null,
): { ok: true; chargeUsdCents: number | undefined } | { ok: false; error: string } {
  if (chargeUsdCents === null || chargeUsdCents === undefined) {
    return { ok: true, chargeUsdCents: undefined }
  }
  if (!Number.isInteger(chargeUsdCents) || chargeUsdCents < 0) {
    return { ok: false, error: 'Enter a valid dollar amount.' }
  }
  if (chargeUsdCents === 0) {
    return { ok: true, chargeUsdCents: 0 }
  }
  if (typeof rateUsdCents === 'number' && rateUsdCents > 0 && chargeUsdCents >= rateUsdCents) {
    return { ok: false, error: 'A discount must be less than the normal rate.' }
  }
  return { ok: true, chargeUsdCents }
}

/**
 * Set or clear a per-class price. `null` restores the normal rate.
 * Refuses when the class is already on a sent or paid invoice.
 */
export function setStudentClassCharge(
  studentId: string,
  sessionId: string,
  chargeUsdCents: number | null,
): { ok: true } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const sessions = student.scheduledClasses ?? []
  const session = sessions.find((row) => row.id === sessionId)
  if (!session) return { ok: false, error: 'Class session not found.' }

  const covered = coveredClassIdsFromInvoices(resolveStudentPaymentInvoices(student.paymentInvoices))
  if (covered.has(sessionId)) {
    return { ok: false, error: 'This class is already on an invoice.' }
  }

  const agreement = resolveStudentPaymentAgreement(student.paymentAgreement)
  const chargeCheck = validateClassChargeAgainstAgreement(chargeUsdCents, agreement.rateUsdCents)
  if (!chargeCheck.ok) return chargeCheck

  const nowIso = new Date().toISOString()
  const nextSessions = sortClassesByDate(
    sessions
      .map((row) => {
        if (row.id !== sessionId) return row
        const next: StudentClassSession = {
          ...row,
          updatedAt: nowIso,
        }
        if (chargeCheck.chargeUsdCents === undefined) {
          delete next.chargeUsdCents
        } else {
          next.chargeUsdCents = chargeCheck.chargeUsdCents
        }
        return next
      })
      .map((row) => sanitizeClassSession(row))
      .filter((row): row is StudentClassSession => !!row),
  )

  saveStudent({ ...student, scheduledClasses: nextSessions, updatedAt: nowIso })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

export function updateOneOffClassSession(
  studentId: string,
  sessionId: string,
  targetDay: Date,
  startMinute: number,
  durationMinutes: number,
  options?: ScheduleWriteOptions,
): ScheduleMutationResult {
  const validated = validateSingleOccurrenceReschedule(
    studentId,
    sessionId,
    targetDay,
    startMinute,
    durationMinutes,
    options,
  )
  if (!validated.ok) return validated

  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const session = (student.scheduledClasses ?? []).find((row) => row.id === sessionId)
  if (!session) return { ok: false, error: 'Class session not found.' }
  if (session.sourceSlotId?.trim()) {
    return { ok: false, error: 'This class is tied to a weekly slot. Use the recurring edit flow.' }
  }

  const snappedStart = Math.floor(startMinute / SLOT_MINUTES) * SLOT_MINUTES
  const scheduledFor = isoForSlotDate(
    new Date(targetDay.getFullYear(), targetDay.getMonth(), targetDay.getDate()),
    snappedStart,
  )
  const nowIso = new Date().toISOString()

  const nextSessions = sortClassesByDate(
    (student.scheduledClasses ?? [])
      .map((row) => {
        if (row.id !== sessionId) return row
        return {
          ...row,
          scheduledFor,
          durationMin: durationMinutes,
          updatedAt: nowIso,
        }
      })
      .map((row) => sanitizeClassSession(row))
      .filter((row): row is StudentClassSession => !!row),
  )
  const placed = placedHomeworkReviews(student.id, nextSessions, student.pendingPlanCarryOver, student.homeworkReviewQueue)
  const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)

  saveStudent({
    ...queued,
    scheduledClasses: placed.sessions,
    ...(placed.pending ? { pendingPlanCarryOver: placed.pending } : {}),
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/** Restore planned vs prepared after leaving live without completing. */
function statusAfterLeavingLive(session: StudentClassSession): 'planned' | 'prepared' {
  const hasOutline = Boolean(session.planItems?.length || session.prepTimeBlocks?.length)
  const hasPrepContent =
    hasOutline || Boolean(session.prepNotes?.trim()) || hasPrepExtras(session) || Boolean(session.prepOutlineSummary?.trim())
  return hasPrepContent ? 'prepared' : 'planned'
}

/**
 * Leave a live session without completing: clear live start, no bookmark, no completed.
 * Idempotent when the class is already planned/prepared.
 */
export function leaveLiveClassSessionWithoutCompleting(
  studentId: string,
  sessionId: string,
): { ok: true; status: 'planned' | 'prepared' } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const session = (student.scheduledClasses ?? []).find((row) => row.id === sessionId)
  if (!session) return { ok: false, error: 'Class session not found.' }

  if (session.status === 'planned' || session.status === 'prepared') {
    return { ok: true, status: session.status }
  }
  if (session.status === 'completed' || session.status === 'cancelled') {
    return { ok: false, error: 'This class is already finished.' }
  }
  if (session.status !== 'in_progress') {
    return { ok: false, error: 'This class cannot leave live.' }
  }

  const nowIso = new Date().toISOString()
  const nextStatus = statusAfterLeavingLive(session)
  const nextSessions = sortClassesByDate(
    (student.scheduledClasses ?? [])
      .map((row) => {
        if (row.id !== sessionId) return row
        return {
          ...row,
          status: nextStatus,
          classStartedAt: undefined,
          classEndedAt: undefined,
          extendedMinutesTotal: undefined,
          updatedAt: nowIso,
        }
      })
      .map((row) => sanitizeClassSession(row))
      .filter((row): row is StudentClassSession => !!row),
  )

  saveStudent({ ...student, scheduledClasses: nextSessions, updatedAt: nowIso })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, status: nextStatus }
}

/**
 * Move this class occurrence only (weekly pattern unchanged).
 * Supports planned/prepared, live (R2), missed/cancelled.
 * Missed/cancelled reopen as planned/prepared only when the new slot is still teachable;
 * moving within the past keeps missed/cancelled (no fake upcoming).
 * Completed classes cannot be moved — they stay taught history.
 */
export function moveClassOccurrence(
  studentId: string,
  sessionId: string,
  targetDay: Date,
  startMinute: number,
  durationMinutes: number,
  options?: ScheduleWriteOptions,
): ScheduleMutationResult<{ scheduledFor: string }> {
  try {
    const students = getStudents()
    const student = students.find((row) => row.id === studentId)
    if (!student) return { ok: false, error: 'Student not found.' }
    const session = (student.scheduledClasses ?? []).find((row) => row.id === sessionId)
    if (!session) return { ok: false, error: 'Class session not found.' }

    if (session.status === 'completed') {
      return { ok: false, error: 'Completed classes can’t be moved. Leave them as taught history.' }
    }

    if (
      session.status !== 'planned' &&
      session.status !== 'prepared' &&
      session.status !== 'in_progress' &&
      session.status !== 'missed' &&
      session.status !== 'cancelled'
    ) {
      return { ok: false, error: 'This class cannot be moved.' }
    }

    const previousStatus = session.status
    const maybeReopenAsUpcoming =
      previousStatus === 'missed' || previousStatus === 'cancelled'

    if (session.status === 'in_progress') {
      const left = leaveLiveClassSessionWithoutCompleting(studentId, sessionId)
      if (!left.ok) return left
    }

    const refreshed = getStudentScheduledClasses(studentId).find((row) => row.id === sessionId)
    if (!refreshed) return { ok: false, error: 'Class session not found.' }

    const isOneOff = !refreshed.sourceSlotId?.trim()
    const result = isOneOff
      ? updateOneOffClassSession(studentId, sessionId, targetDay, startMinute, durationMinutes, options)
      : rescheduleSingleClassOccurrence(
          studentId,
          sessionId,
          targetDay,
          startMinute,
          durationMinutes,
          options,
        )

    if (!result.ok) return result

    // Missed/cancelled only become planned/prepared when the new slot is still teachable.
    // Moving within the past must not create a fake “upcoming” class.
    if (maybeReopenAsUpcoming) {
      const afterMove = getStudents().find((row) => row.id === studentId)
      const row = (afterMove?.scheduledClasses ?? []).find((s) => s.id === sessionId)
      if (afterMove && row) {
        const reopenStatus = statusAfterLeavingLive(row)
        const stillPastGrace = isSessionDueForMissed(
          { ...row, status: reopenStatus },
          Date.now(),
        )
        if (!stillPastGrace) {
          const nowIso = new Date().toISOString()
          const nextSessions = sortClassesByDate(
            (afterMove.scheduledClasses ?? [])
              .map((s) =>
                s.id === sessionId
                  ? {
                      ...s,
                      status: reopenStatus,
                      classStartedAt: undefined,
                      classEndedAt: undefined,
                      updatedAt: nowIso,
                    }
                  : s,
              )
              .map((s) => sanitizeClassSession(s))
              .filter((s): s is StudentClassSession => !!s),
          )
          saveStudent({ ...afterMove, scheduledClasses: nextSessions, updatedAt: nowIso })
          notifyStudentLocalDataChanged(studentId)
        }
      }
    }

    const updated = getStudentScheduledClasses(studentId).find((row) => row.id === sessionId)
    if (!updated) return { ok: false, error: 'Class moved but could not reload the new time.' }
    return { ok: true, scheduledFor: updated.scheduledFor }
  } catch (err) {
    if (isBrowserStorageQuotaError(err)) {
      return { ok: false, error: BROWSER_STORAGE_FULL_MESSAGE }
    }
    const msg = err instanceof Error ? err.message : 'Could not move class.'
    if (/storage is full/i.test(msg)) return { ok: false, error: msg }
    return { ok: false, error: msg }
  }
}

export function cancelClassSession(
  studentId: string,
  sessionId: string,
): { ok: true } | { ok: false; error: string } {
  return transitionStudentClassStatus(studentId, sessionId, 'cancelled')
}

/**
 * Cancel this class occurrence. For weekly-linked sessions, also writes a
 * `cancelled` slot exception so the generator does not recreate that day.
 * Live sessions leave without bookmark / completed — clear live clock fields.
 */
export function cancelClassOccurrence(
  studentId: string,
  sessionId: string,
): { ok: true } | { ok: false; error: string } {
  try {
    const students = getStudents()
    const idx = students.findIndex((row) => row.id === studentId)
    if (idx < 0) return { ok: false, error: 'Student not found.' }
    const student = students[idx]
    const session = (student.scheduledClasses ?? []).find((row) => row.id === sessionId)
    if (!session) return { ok: false, error: 'Class session not found.' }
    if (session.status === 'completed' || session.status === 'cancelled') {
      return { ok: false, error: 'This class is already finished.' }
    }

    const slotId = session.sourceSlotId?.trim()
    const occurrenceDate = occurrenceDateKeyForSession(session, studentId)
    const wasLive = session.status === 'in_progress'
    const nowIso = new Date().toISOString()
    const reclaimed = reclaimUnfinishedCarriedPlanItems({
      session,
      sessions: student.scheduledClasses ?? [],
      pending: student.pendingPlanCarryOver,
    })

    const nextSessions = sortClassesByDate(
      (student.scheduledClasses ?? [])
        .map((row) => {
          if (row.id !== sessionId) return row
          return {
            ...reclaimed.session,
            status: 'cancelled' as const,
            ...(wasLive
              ? {
                  classStartedAt: undefined,
                  classEndedAt: undefined,
                  extendedMinutesTotal: undefined,
                }
              : {}),
            updatedAt: nowIso,
          }
        })
        .map((row) => sanitizeClassSession(row))
        .filter((row): row is StudentClassSession => !!row),
    )
    const placed = placedHomeworkReviews(student.id, nextSessions, reclaimed.pending, student.homeworkReviewQueue)
    const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)

    saveStudent({
      ...queued,
      scheduledClasses: placed.sessions,
      pendingPlanCarryOver: placed.pending,
      updatedAt: nowIso,
    })

    if (slotId && occurrenceDate) {
      upsertWeeklySlotException({
        slotId,
        localDate: occurrenceDate,
        type: 'cancelled',
      })
    }

    notifyStudentLocalDataChanged(studentId)
    return { ok: true }
  } catch (err) {
    if (isBrowserStorageQuotaError(err)) {
      return { ok: false, error: BROWSER_STORAGE_FULL_MESSAGE }
    }
    const msg = err instanceof Error ? err.message : 'Could not cancel class.'
    if (/storage is full/i.test(msg)) return { ok: false, error: msg }
    return { ok: false, error: msg }
  }
}

/**
 * Permanently delete this class occurrence (past or future, any status).
 * For weekly-linked sessions, writes a `cancelled` slot exception so the
 * generator does not recreate that day — the exception is a skip marker,
 * not a visible cancelled class row.
 * Live sessions leave without bookmark / completed before the row is removed.
 */
export function eraseClassOccurrence(
  studentId: string,
  sessionId: string,
): { ok: true } | { ok: false; error: string } {
  try {
    const students = getStudents()
    const idx = students.findIndex((row) => row.id === studentId)
    if (idx < 0) return { ok: false, error: 'Student not found.' }
    const student = students[idx]
    const session = (student.scheduledClasses ?? []).find((row) => row.id === sessionId)
    if (!session) return { ok: false, error: 'Class session not found.' }

    const slotId = session.sourceSlotId?.trim()
    const occurrenceDate = occurrenceDateKeyForSession(session, studentId)
    const nowIso = new Date().toISOString()
    const reclaimed = reclaimUnfinishedCarriedPlanItems({
      session,
      sessions: student.scheduledClasses ?? [],
      pending: student.pendingPlanCarryOver,
    })

    const nextSessions = sortClassesByDate(
      (student.scheduledClasses ?? [])
        .filter((row) => row.id !== sessionId)
        .map((row) => sanitizeClassSession(row))
        .filter((row): row is StudentClassSession => !!row),
    )
    const placed = placedHomeworkReviews(student.id, nextSessions, reclaimed.pending, student.homeworkReviewQueue)
    const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)

    saveStudent({
      ...queued,
      scheduledClasses: placed.sessions,
      pendingPlanCarryOver: placed.pending,
      updatedAt: nowIso,
    })

    if (slotId && occurrenceDate) {
      upsertWeeklySlotException({
        slotId,
        localDate: occurrenceDate,
        type: 'cancelled',
      })
    }

    notifyStudentLocalDataChanged(studentId)
    return { ok: true }
  } catch (err) {
    if (isBrowserStorageQuotaError(err)) {
      return { ok: false, error: BROWSER_STORAGE_FULL_MESSAGE }
    }
    const msg = err instanceof Error ? err.message : 'Could not erase class.'
    if (/storage is full/i.test(msg)) return { ok: false, error: msg }
    return { ok: false, error: msg }
  }
}

/**
 * Cancel all planned/prepared classes in [rangeStart, rangeEnd] (inclusive local days).
 * Weekly slot assignments are kept; cancelled exceptions prevent regeneration.
 */
export function clearScheduledClassesInDateRange(
  rangeStart: Date,
  rangeEnd: Date,
): { ok: true; cancelledCount: number } {
  const start = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), rangeStart.getDate())
  const end = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate())
  const rows = getClassSessionsForDateRange(start, end, {
    daysAhead: daysAheadToCover(end),
  })

  let cancelledCount = 0
  const touchedStudents = new Set<string>()
  for (const row of rows) {
    if (row.session.status !== 'planned' && row.session.status !== 'prepared') continue
    const result = cancelClassOccurrence(row.studentId, row.session.id)
    if (result.ok) {
      cancelledCount += 1
      touchedStudents.add(row.studentId)
    }
  }

  for (const studentId of touchedStudents) {
    notifyStudentLocalDataChanged(studentId)
  }

  return { ok: true, cancelledCount }
}

/**
 * Cancel one student's planned/prepared classes in [rangeStart, rangeEnd].
 * Weekly slot assignments stay; cancelled exceptions prevent regeneration.
 */
export function clearStudentClassesInDateRange(
  studentId: string,
  rangeStart: Date,
  rangeEnd: Date,
): { ok: true; cancelledCount: number } | { ok: false; error: string } {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }

  const start = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), rangeStart.getDate())
  const end = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate())
  const startMs = start.getTime()
  const endMs = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1).getTime()

  generateScheduledClassesWindow(daysAheadToCover(end))

  let cancelledCount = 0
  const sessions = [...(student.scheduledClasses ?? [])]
  for (const session of sessions) {
    if (session.status !== 'planned' && session.status !== 'prepared') continue
    const t = new Date(session.scheduledFor).getTime()
    if (!Number.isFinite(t) || t < startMs || t >= endMs) continue
    const result = cancelClassOccurrence(studentId, session.id)
    if (result.ok) cancelledCount += 1
  }

  if (cancelledCount > 0) notifyStudentLocalDataChanged(studentId)
  return { ok: true, cancelledCount }
}

/**
 * Remove this student from the teaching calendar: drop all their weekly times and
 * cancel planned / prepared / live classes. Completed history stays. Other students untouched.
 */
export function removeStudentFromCalendar(studentId: string): {
  ok: true
  removedSlots: number
  cancelledSessions: number
} | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }

  const removedSlots = removeWeeklySlotsForStudent(studentId)

  const nowIso = new Date().toISOString()
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }

  let cancelledSessions = 0
  const closingIds = new Set(
    (student.scheduledClasses ?? [])
      .filter(
        (session) =>
          session.status === 'planned' || session.status === 'prepared' || session.status === 'in_progress',
      )
      .map((session) => session.id),
  )
  let pendingPlanCarryOver = student.pendingPlanCarryOver
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (!closingIds.has(session.id)) return session
    cancelledSessions += 1
    const reclaimed = reclaimUnfinishedCarriedPlanItems({
      session,
      sessions: student.scheduledClasses ?? [],
      pending: pendingPlanCarryOver,
      closingSessionIds: closingIds,
    })
    pendingPlanCarryOver = reclaimed.pending
    return {
      ...reclaimed.session,
      status: 'cancelled' as const,
      updatedAt: nowIso,
      classStartedAt: undefined,
      classEndedAt: undefined,
    }
  })

  if (cancelledSessions > 0) {
    const sanitized = sortClassesByDate(
      nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
    )
    const placed = placedHomeworkReviews(student.id, sanitized, pendingPlanCarryOver, student.homeworkReviewQueue)
    const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)
    saveStudent({
      ...queued,
      scheduledClasses: placed.sessions,
      pendingPlanCarryOver: placed.pending,
      updatedAt: nowIso,
    })
  }

  notifyStudentLocalDataChanged(studentId)
  flushWeeklyScheduleToDisk()
  return { ok: true, removedSlots, cancelledSessions }
}

/**
 * Wipe the teaching calendar: remove all weekly times + exceptions, and cancel
 * every planned / prepared / live class. Students and completed class history stay.
 */
export function resetTeacherCalendar(): {
  ok: true
  removedSlots: number
  cancelledSessions: number
} {
  if (typeof window === 'undefined') {
    return { ok: true, removedSlots: 0, cancelledSessions: 0 }
  }

  const assignments = getWeeklySlotAssignments()
  const removedSlots = assignments.length
  saveWeeklySlotAssignments([])
  saveWeeklySlotExceptions([])

  const nowIso = new Date().toISOString()
  let cancelledSessions = 0
  const students = getStudents()
  for (const student of students) {
    const closingIds = new Set(
      (student.scheduledClasses ?? [])
        .filter(
          (session) =>
            session.status === 'planned' || session.status === 'prepared' || session.status === 'in_progress',
        )
        .map((session) => session.id),
    )
    if (closingIds.size === 0) continue
    cancelledSessions += closingIds.size
    let pendingPlanCarryOver = student.pendingPlanCarryOver
    const nextSessions = (student.scheduledClasses ?? []).map((session) => {
      if (!closingIds.has(session.id)) return session
      const reclaimed = reclaimUnfinishedCarriedPlanItems({
        session,
        sessions: student.scheduledClasses ?? [],
        pending: pendingPlanCarryOver,
        closingSessionIds: closingIds,
      })
      pendingPlanCarryOver = reclaimed.pending
      return {
        ...reclaimed.session,
        status: 'cancelled' as const,
        updatedAt: nowIso,
        // Clear live markers so nothing looks mid-class after reset
        classStartedAt: undefined,
        classEndedAt: undefined,
      }
    })
    const sanitized = sortClassesByDate(
      nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
    )
    const placed = placedHomeworkReviews(student.id, sanitized, pendingPlanCarryOver, student.homeworkReviewQueue)
    const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)
    saveStudent({
      ...queued,
      scheduledClasses: placed.sessions,
      pendingPlanCarryOver: placed.pending,
      updatedAt: nowIso,
    })
    notifyStudentLocalDataChanged(student.id)
  }

  flushWeeklyScheduleToDisk()
  return { ok: true, removedSlots, cancelledSessions }
}

function buildWeeklySlotFromInput(
  input: WeeklySlotAssignmentInput,
  existing?: WeeklySlotAssignment,
): ScheduleMutationResult<{ assignment: WeeklySlotAssignment }> {
  const student = getStudents().find((row) => row.id === input.studentId)
  if (!student) {
    return { ok: false, error: 'Student not found.' }
  }
  if (!isStudentActive(student)) {
    return { ok: false, error: inactiveRosterWeeklyError(student) }
  }
  // Input from the calendar UI is always in the teacher’s device zone.
  const deviceDayOfWeek = Number(input.dayOfWeek)
  const deviceStartMinute = Number(input.startMinute)
  const durationMinutes = normalizeClassDurationMinutes(input.durationMinutes, 30)
  if (!Number.isInteger(deviceDayOfWeek) || deviceDayOfWeek < 0 || deviceDayOfWeek > 6) {
    return { ok: false, error: 'Invalid day of week.' }
  }
  if (!Number.isFinite(deviceStartMinute) || deviceStartMinute < 0 || deviceStartMinute > 23 * 60 + 30) {
    return { ok: false, error: 'Invalid start time.' }
  }
  const snappedDeviceStart = Math.floor(deviceStartMinute / SLOT_MINUTES) * SLOT_MINUTES
  const config = getTeacherWeeklyScheduleConfig()
  const availability = evaluateTeachingAvailability({
    dayOfWeek: deviceDayOfWeek,
    startMinute: snappedDeviceStart,
    durationMinutes,
    workingDays: config.workingDays,
    rangeStartMinute: config.startMinute,
    rangeEndMinute: config.endMinute,
    hoursError: 'Slot is outside your configured teaching time range.',
  })
  if (!availability.ok && input.allowOutsideTeachingAvailability !== true) {
    return teachingAvailabilityFailure(availability)
  }

  const studentTz = resolveStudentTimeZone(student)
  const converted = deviceWeeklyPatternToStudentZone({
    dayOfWeek: deviceDayOfWeek,
    startMinute: snappedDeviceStart,
    studentTimeZone: studentTz,
  })
  if (!converted) {
    return { ok: false, error: 'That local time does not exist in the student’s timezone (DST gap).' }
  }

  const nowIso = new Date().toISOString()
  const assignment: WeeklySlotAssignment = {
    id: existing?.id ?? `slot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    dayOfWeek: converted.dayOfWeek,
    startMinute: Math.floor(converted.startMinute / SLOT_MINUTES) * SLOT_MINUTES,
    durationMinutes,
    studentId: input.studentId,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  }
  return { ok: true, assignment }
}

/**
 * Archive future planned/prepared sessions for a weekly slot before regenerating
 * or removing the pattern. Keeps cancelled rows for past history (calendar range
 * fetch already skips cancelled). Not the same as a one-click occurrence cancel.
 */
function removeFutureOpenSessionsForSlot(slotId: string): void {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayMs = today.getTime()
  const nowIso = new Date().toISOString()
  for (const student of getStudents()) {
    const sessions = student.scheduledClasses ?? []
    let changed = false
    const nextSessions = sessions.map((session) => {
      if (session.sourceSlotId !== slotId) return session
      if (session.status !== 'planned' && session.status !== 'prepared') return session
      const t = new Date(session.scheduledFor).getTime()
      if (!Number.isFinite(t) || t < todayMs) return session
      changed = true
      return { ...session, status: 'cancelled' as const, updatedAt: nowIso }
    })
    if (!changed) continue
    saveStudent({
      ...student,
      scheduledClasses: sortClassesByDate(
        nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
      ),
      updatedAt: nowIso,
    })
  }
}

function findActiveWeeklySlotCollision(
  assignment: WeeklySlotAssignment,
  excludeSlotId?: string,
): WeeklySlotAssignment | undefined {
  const keepIds = activeStudentIds()
  return getWeeklySlotAssignments().find(
    (row) =>
      row.id !== excludeSlotId &&
      keepIds.has(row.studentId) &&
      overlapsSlot(row, assignment),
  )
}

export function upsertWeeklySlotAssignment(
  input: WeeklySlotAssignmentInput,
): ScheduleMutationResult<{ assignment: WeeklySlotAssignment }> {
  pruneOrphanWeeklySlots()
  ensureWeeklySlotsAnchoredToStudentTz()
  const built = buildWeeklySlotFromInput(input)
  if (!built.ok) return built
  const assignment = built.assignment
  const collision = findActiveWeeklySlotCollision(assignment)
  if (collision) {
    return { ok: false, error: weeklySlotConflictMessage(collision) }
  }
  const horizonConflict = findWeeklyPatternHorizonConflict(assignment)
  if (horizonConflict) {
    return { ok: false, error: formatScheduleConflictError(horizonConflict) }
  }
  const next = [...getWeeklySlotAssignments(), assignment].sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute,
  )
  saveWeeklySlotAssignments(next)
  generateScheduledClassesWindow(30)
  notifyStudentLocalDataChanged(input.studentId)
  return { ok: true, assignment }
}

export function validateWeeklySlotUpdate(
  slotId: string,
  input: WeeklySlotAssignmentInput,
): ScheduleMutationResult<{ assignment: WeeklySlotAssignment }> {
  pruneOrphanWeeklySlots()
  ensureWeeklySlotsAnchoredToStudentTz()
  const assignments = getWeeklySlotAssignments()
  const existing = assignments.find((assignment) => assignment.id === slotId)
  if (!existing) return { ok: false, error: 'Slot assignment not found.' }
  const built = buildWeeklySlotFromInput(input, existing)
  if (!built.ok) return built
  const assignment = built.assignment
  const collision = findActiveWeeklySlotCollision(assignment, slotId)
  if (collision) {
    return { ok: false, error: weeklySlotConflictMessage(collision) }
  }
  const horizonConflict = findWeeklyPatternHorizonConflict(assignment, slotId)
  if (horizonConflict) {
    return { ok: false, error: formatScheduleConflictError(horizonConflict) }
  }
  return { ok: true, assignment }
}

export function updateWeeklySlotAssignment(
  slotId: string,
  input: WeeklySlotAssignmentInput,
): ScheduleMutationResult<{ assignment: WeeklySlotAssignment }> {
  const validated = validateWeeklySlotUpdate(slotId, input)
  if (!validated.ok) return validated
  const assignment = validated.assignment
  const assignments = getWeeklySlotAssignments()
  const next = assignments
    .map((row) => (row.id === slotId ? assignment : row))
    .sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || (a.startMinute - b.startMinute))
  saveWeeklySlotAssignments(next)
  removeFutureOpenSessionsForSlot(slotId)
  generateScheduledClassesWindow(30)
  notifyStudentLocalDataChanged(input.studentId)
  return { ok: true, assignment }
}

export function removeWeeklySlotAssignment(slotId: string): { ok: true } | { ok: false; error: string } {
  const assignments = getWeeklySlotAssignments()
  const next = assignments.filter((assignment) => assignment.id !== slotId)
  if (next.length === assignments.length) return { ok: false, error: 'Slot assignment not found.' }
  removeFutureOpenSessionsForSlot(slotId)
  removeWeeklySlotExceptionsForSlot(slotId)
  saveWeeklySlotAssignments(next)
  generateScheduledClassesWindow(30)
  return { ok: true }
}

/** Drop all weekly teaching slots for a student (e.g. when removing or putting on break). */
export function removeWeeklySlotsForStudent(studentId: string): number {
  const assignments = getWeeklySlotAssignments()
  const removedSlots = assignments.filter((assignment) => assignment.studentId === studentId)
  if (removedSlots.length === 0) return 0
  for (const slot of removedSlots) {
    removeFutureOpenSessionsForSlot(slot.id)
    removeWeeklySlotExceptionsForSlot(slot.id)
  }
  const next = assignments.filter((assignment) => assignment.studentId !== studentId)
  saveWeeklySlotAssignments(next)
  flushWeeklyScheduleToDisk()
  return removedSlots.length
}

/** Cancel upcoming planned/prepared classes and free weekly times for a student leaving the active roster. */
function clearUpcomingScheduleForInactiveStudent(
  student: StudentRecord,
  nowIso: string,
): StudentClassSession[] {
  removeWeeklySlotsForStudent(student.id)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayMs = today.getTime()
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.status !== 'planned' && session.status !== 'prepared') return session
    const t = new Date(session.scheduledFor).getTime()
    if (!Number.isFinite(t) || t < todayMs) return session
    return { ...session, status: 'cancelled' as const, updatedAt: nowIso }
  })
  return sortClassesByDate(
    nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
  )
}

/** Put a student on break: hide from main roster, free weekly times, cancel future planned classes. */
export function putStudentOnBreak(studentId: string): { ok: true } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  if (isStudentOnBreak(student)) return { ok: true }
  if (isStudentFormer(student)) {
    return { ok: false, error: 'This student is former. Restore them before putting them on break.' }
  }

  const nowIso = new Date().toISOString()
  const { formerAt: _clearedFormer, ...rest } = student
  saveStudent({
    ...rest,
    rosterStatus: 'on_break',
    onBreakAt: nowIso,
    scheduledClasses: clearUpcomingScheduleForInactiveStudent(student, nowIso),
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/**
 * Move a student to former: off schedule + everyday lists, history kept.
 * Works from active or on break.
 */
export function markStudentFormer(studentId: string): { ok: true } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  if (isStudentFormer(student)) return { ok: true }

  const nowIso = new Date().toISOString()
  const alreadyInactive = isStudentOnBreak(student)
  const { onBreakAt: _clearedBreak, ...rest } = student
  saveStudent({
    ...rest,
    rosterStatus: 'former',
    formerAt: nowIso,
    scheduledClasses: alreadyInactive
      ? sortClassesByDate(
          (student.scheduledClasses ?? [])
            .map((s) => sanitizeClassSession(s))
            .filter((s): s is StudentClassSession => !!s),
        )
      : clearUpcomingScheduleForInactiveStudent(student, nowIso),
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/** Restore a student from on break or former to the active roster. */
export function restoreStudentFromBreak(studentId: string): { ok: true } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  if (isStudentActive(student)) return { ok: true }

  const { onBreakAt: _clearedBreak, formerAt: _clearedFormer, ...rest } = student
  saveStudent({
    ...rest,
    rosterStatus: 'active',
    updatedAt: new Date().toISOString(),
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/** Set the student’s IANA timezone (secondary clock + weekly slot anchor). */
export function updateStudentTimeZone(
  studentId: string,
  timeZone: string,
): { ok: true; timeZone: string } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const trimmed = timeZone.trim()
  if (!isValidIanaTimeZone(trimmed)) {
    return { ok: false, error: 'Choose a valid timezone.' }
  }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const previous = resolveStudentTimeZone(student)
  saveStudent({
    ...student,
    timeZone: trimmed,
    updatedAt: new Date().toISOString(),
  })
  // Re-express weekly slots in the new zone from existing absolute session times when possible.
  if (previous !== trimmed) {
    const config = getTeacherWeeklyScheduleConfig()
    if (config.slotTimesAnchoredToStudentTz) {
      const assignments = getWeeklySlotAssignments()
      const nowMs = Date.now()
      let changed = false
      const next = assignments.map((slot) => {
        if (slot.studentId !== studentId) return slot
        const future = (student.scheduledClasses ?? [])
          .filter((session) => {
            if (session.sourceSlotId !== slot.id) return false
            if (session.status === 'cancelled') return false
            const t = new Date(session.scheduledFor).getTime()
            return Number.isFinite(t) && t >= nowMs - 24 * 60 * 60 * 1000
          })
          .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())
        const wall = future[0] ? wallClockInZone(future[0].scheduledFor, trimmed) : null
        if (!wall) return slot
        changed = true
        return {
          ...slot,
          dayOfWeek: wall.dayOfWeek,
          startMinute: Math.floor(wall.startMinute / SLOT_MINUTES) * SLOT_MINUTES,
          updatedAt: new Date().toISOString(),
        }
      })
      if (changed) saveWeeklySlotAssignments(next)
    }
    generateScheduledClassesWindow(30)
  }
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, timeZone: trimmed }
}

/** Save how this student pays. Does not create an invoice. */
export function updateStudentPaymentAgreement(
  studentId: string,
  patch: StudentPaymentAgreementPatch,
): { ok: true; changed: boolean } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const applied = applyPaymentAgreementPatch(student.paymentAgreement, patch)
  if (!applied.ok) return applied
  if (paymentAgreementUnchanged(student.paymentAgreement, applied.agreement)) {
    return { ok: true, changed: false }
  }
  saveStudent({
    ...student,
    paymentAgreement: applied.agreement,
    updatedAt: new Date().toISOString(),
  })
  flushStudentRecordsToDisk()
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, changed: true }
}

export type StartStudentPaymentDraftInput = { kind: 'month'; monthKey: string }

/**
 * Start or replace one open month draft. Private students only.
 * Does not freeze a rate or mark classes covered. Refuses an empty class set.
 */
export function startStudentPaymentDraft(
  studentId: string,
  input: StartStudentPaymentDraftInput,
): { ok: true; changed: boolean } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const agreement = resolveStudentPaymentAgreement(student.paymentAgreement)
  if (!agreement.onParentInvoices) {
    return { ok: false, error: 'School students are not on parent invoices.' }
  }

  const kind: StudentPaymentDraftKind = 'month'
  const monthKey = normalizeBillingMonth(input.monthKey)
  if (!monthKey) {
    return { ok: false, error: 'Use a month like 2026-12.' }
  }

  const end = endOfBillingMonthDate(monthKey)
  if (end) generateScheduledClassesWindow(daysAheadToCover(end))

  const refreshed = getStudents().find((row) => row.id === studentId)
  if (!refreshed) return { ok: false, error: 'Student not found.' }

  const coveredClassIds = coveredClassIdsFromInvoices(
    resolveStudentPaymentInvoices(refreshed.paymentInvoices),
  )
  const candidateIds = listPaymentDraftCandidateClassIds({
    kind,
    monthKey,
    onParentInvoices: true,
    timeZone: resolveStudentTimeZone(refreshed),
    classes: refreshed.scheduledClasses ?? [],
    coveredClassIds,
  })
  if (candidateIds.length === 0) {
    return {
      ok: false,
      error: 'No classes on that month to draft.',
    }
  }

  const previous = resolveStudentPaymentDraft(refreshed.paymentDraft)
  const nextView = {
    kind,
    monthKey,
    waivedClassIds: [] as string[],
    updatedAt: new Date().toISOString(),
  }
  const next = paymentDraftForSave(nextView)
  const same =
    previous &&
    previous.kind === nextView.kind &&
    previous.monthKey === nextView.monthKey &&
    previous.waivedClassIds.length === 0
  if (same) return { ok: true, changed: false }

  saveStudent({
    ...refreshed,
    paymentDraft: next,
    updatedAt: new Date().toISOString(),
  })
  flushStudentRecordsToDisk()
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, changed: true }
}

/**
 * Lazy advance draft: when Payments opens inside the look-ahead window and there
 * is no draft yet, start next month (or current month if a few days late).
 * Quiet no-op when outside the window, school, or no classes that month.
 */
export function ensureNextMonthPaymentDraft(
  studentId: string,
  now: Date = new Date(),
): { ok: true; changed: boolean } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const student = students.find((row) => row.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }
  const agreement = resolveStudentPaymentAgreement(student.paymentAgreement)
  if (!agreement.onParentInvoices) return { ok: true, changed: false }
  if (resolveStudentPaymentDraft(student.paymentDraft)) return { ok: true, changed: false }

  const monthKey = nextMonthDraftTargetKey(resolveStudentTimeZone(student), now)
  if (!monthKey) return { ok: true, changed: false }

  const started = startStudentPaymentDraft(studentId, { kind: 'month', monthKey })
  if (!started.ok) {
    // Empty month / break — not an error for auto-ensure.
    if (started.error === 'No classes on that month to draft.') {
      return { ok: true, changed: false }
    }
    return started
  }
  return started
}

/** Take a class off the open draft, or put it back. Does not settle the class. */
export function setStudentPaymentDraftClassWaived(
  studentId: string,
  classId: string,
  waived: boolean,
): { ok: true; changed: boolean } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const id = typeof classId === 'string' ? classId.trim() : ''
  if (!id) return { ok: false, error: 'Class not found.' }

  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const agreement = resolveStudentPaymentAgreement(student.paymentAgreement)
  if (!agreement.onParentInvoices) {
    return { ok: false, error: 'School students are not on parent invoices.' }
  }
  const current = resolveStudentPaymentDraft(student.paymentDraft)
  if (!current) return { ok: false, error: 'No draft to edit.' }

  const nextView = withClassWaived(current, id, waived)
  if (
    nextView.waivedClassIds.length === current.waivedClassIds.length &&
    nextView.waivedClassIds.every((row, i) => row === current.waivedClassIds[i])
  ) {
    return { ok: true, changed: false }
  }

  saveStudent({
    ...student,
    paymentDraft: paymentDraftForSave(nextView),
    updatedAt: new Date().toISOString(),
  })
  flushStudentRecordsToDisk()
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, changed: true }
}

/** Remove the open draft. Does not change settlement or class status. */
export function discardStudentPaymentDraft(
  studentId: string,
): { ok: true; changed: boolean } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  if (!student.paymentDraft) return { ok: true, changed: false }

  const { paymentDraft: _removed, ...rest } = student
  saveStudent({
    ...rest,
    updatedAt: new Date().toISOString(),
  })
  flushStudentRecordsToDisk()
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, changed: true }
}

export type SendStudentPaymentInvoiceInput = {
  number: string
  teacherName: string
  teacherEmail: string
  fxRate: number
  fxRateDate: string
  signatureAssetPath?: string | null
  alipayQrAssetPath?: string | null
  sentAt?: string
}

/**
 * Freeze the open draft into a sent invoice. Clears the draft.
 * Caller must allocate the number and fetch FX before calling — a failed FX must not reach here.
 */
export function sendStudentPaymentInvoice(
  studentId: string,
  input: SendStudentPaymentInvoiceInput,
): { ok: true; invoice: StudentPaymentInvoice } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const agreement = resolveStudentPaymentAgreement(student.paymentAgreement)
  if (!agreement.onParentInvoices) {
    return { ok: false, error: 'School students are not on parent invoices.' }
  }
  const draftRecord = resolveStudentPaymentDraft(student.paymentDraft)
  if (!draftRecord) return { ok: false, error: 'No draft to send.' }

  const invoices = resolveStudentPaymentInvoices(student.paymentInvoices)
  const coveredClassIds = coveredClassIdsFromInvoices(invoices)
  const draftBuilt = buildPaymentDraftView({
    onParentInvoices: true,
    draft: draftRecord,
    rateUsdCents: agreement.rateUsdCents,
    timeZone: resolveStudentTimeZone(student),
    classes: student.scheduledClasses ?? [],
    coveredClassIds,
  })
  if (!draftBuilt) return { ok: false, error: 'No draft to send.' }
  if (draftBuilt.totalUsdCents === null) {
    return { ok: false, error: 'Set a USD rate before issuing.' }
  }

  const frozen = freezePaymentDraftToInvoice({
    draft: draftBuilt,
    number: input.number,
    studentName: student.name,
    teacherName: input.teacherName,
    teacherEmail: input.teacherEmail,
    payCurrency: agreement.payCurrency,
    fxRate: input.fxRate,
    fxRateDate: input.fxRateDate,
    sentAt: input.sentAt,
    signatureAssetPath: input.signatureAssetPath,
    alipayQrAssetPath: input.alipayQrAssetPath,
  })
  if (!frozen.ok) return frozen

  const { paymentDraft: _removed, ...rest } = student
  saveStudent({
    ...rest,
    paymentInvoices: [...invoices, frozen.invoice],
    updatedAt: new Date().toISOString(),
  })
  flushStudentRecordsToDisk()
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, invoice: frozen.invoice }
}

export function markStudentPaymentInvoicePaid(
  studentId: string,
  invoiceNumber: string,
  input: { paidAt: string; amountReceivedMinor: number },
): { ok: true; changed: boolean } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const number = invoiceNumber.trim()
  if (!number) return { ok: false, error: 'Invoice not found.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const invoices = resolveStudentPaymentInvoices(student.paymentInvoices)
  const targetIdx = invoices.findIndex((row) => row.number === number)
  if (targetIdx < 0) return { ok: false, error: 'Invoice not found.' }
  const marked = markPaymentInvoicePaid(invoices[targetIdx]!, input)
  if (!marked.ok) return marked
  const next = [...invoices]
  next[targetIdx] = marked.invoice
  saveStudent({
    ...student,
    paymentInvoices: next,
    updatedAt: new Date().toISOString(),
  })
  flushStudentRecordsToDisk()
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, changed: true }
}

/** Remove an unpaid invoice. Number is not reused; classes become billable again. */
export function deleteStudentPaymentInvoice(
  studentId: string,
  invoiceNumber: string,
): { ok: true; changed: boolean } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const number = invoiceNumber.trim()
  if (!number) return { ok: false, error: 'Invoice not found.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const invoices = resolveStudentPaymentInvoices(student.paymentInvoices)
  const targetIdx = invoices.findIndex((row) => row.number === number)
  if (targetIdx < 0) return { ok: false, error: 'Invoice not found.' }
  const allowed = canDeletePaymentInvoice(invoices[targetIdx]!)
  if (!allowed.ok) return allowed
  const next = invoices.filter((_, i) => i !== targetIdx)
  if (next.length === invoices.length) return { ok: true, changed: false }
  saveStudent({
    ...student,
    paymentInvoices: next,
    updatedAt: new Date().toISOString(),
  })
  flushStudentRecordsToDisk()
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, changed: true }
}

export function getStudentScheduledClasses(studentId: string): StudentClassSession[] {
  generateScheduledClassesWindow(30)
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return []
  return sortClassesByDate(
    (student.scheduledClasses ?? [])
      .map((session) => sanitizeClassSession(session))
      .filter((session): session is StudentClassSession => !!session),
  )
}

export interface TodaysClassSessionRow {
  studentId: string
  studentName: string
  session: StudentClassSession
  /** IANA zone for dual-time secondary labels (defaults resolved at read time). */
  studentTimeZone?: string
}

/** Day timeline row — every status, with avatar for the dashboard clock. */
export interface DashboardDaySessionRow extends TodaysClassSessionRow {
  avatarUrl?: string
}

export type DashboardOffDayLeftoverKind = 'missed'

export interface DashboardOffDayLeftover extends DashboardDaySessionRow {
  kind: DashboardOffDayLeftoverKind
}

/** Local calendar day bounds for the given date (default: today in the browser when called client-side). */
export function getLocalDayBoundsMs(day: Date = new Date()): { startMs: number; endMs: number } {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0)
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 0, 0, 0, 0)
  return { startMs: start.getTime(), endMs: end.getTime() }
}

/** All students’ class sessions scheduled for today (local), not completed/cancelled. */
export function getTodaysClassSessionsForTeacher(day: Date = new Date()): TodaysClassSessionRow[] {
  const { startMs, endMs } = getLocalDayBoundsMs(day)
  const rangeStart = new Date(startMs)
  const rangeEnd = new Date(endMs - 1)
  return getClassSessionsForDateRange(rangeStart, rangeEnd)
}

/**
 * Dashboard day clock: every non-break student’s class whose scheduled start falls on
 * this local day — including completed, missed, and cancelled.
 */
export function getDashboardDaySessions(day: Date = new Date()): DashboardDaySessionRow[] {
  generateScheduledClassesWindow(daysAheadToCover(day))
  const { startMs, endMs } = getLocalDayBoundsMs(day)
  const out: DashboardDaySessionRow[] = []
  for (const row of getActiveStudents()) {
    const studentName = row.name.trim() || 'Student'
    const sessions = sortClassesByDate(
      (row.scheduledClasses ?? [])
        .map((session) => sanitizeClassSession(session))
        .filter((session): session is StudentClassSession => !!session),
    )
    for (const session of sessions) {
      const t = new Date(session.scheduledFor).getTime()
      if (!Number.isFinite(t) || t < startMs || t >= endMs) continue
      out.push({
        studentId: row.id,
        studentName,
        session,
        avatarUrl: row.avatarUrl,
        studentTimeZone: resolveStudentTimeZone(row),
      })
    }
  }
  out.sort((a, b) => new Date(a.session.scheduledFor).getTime() - new Date(b.session.scheduledFor).getTime())
  // Guard against duplicate session ids from overlapping generation / edits.
  const seen = new Set<string>()
  return out.filter((row) => {
    if (seen.has(row.session.id)) return false
    seen.add(row.session.id)
    return true
  })
}

/** Class sessions in a local date range (inclusive), excluding completed/cancelled. */
export function getClassSessionsForDateRange(
  start: Date,
  end: Date,
  options?: { daysAhead?: number; includeClosedStatuses?: boolean },
): TodaysClassSessionRow[] {
  generateScheduledClassesWindow(options?.daysAhead ?? daysAheadToCover(end))
  const includeClosed = options?.includeClosedStatuses === true
  const startMs = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0).getTime()
  const endMs = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1, 0, 0, 0, 0).getTime()
  const out: TodaysClassSessionRow[] = []
  for (const row of getActiveStudents()) {
    const sessions = sortClassesByDate(
      (row.scheduledClasses ?? [])
        .map((session) => sanitizeClassSession(session))
        .filter((session): session is StudentClassSession => !!session),
    )
    for (const session of sessions) {
      if (
        !includeClosed &&
        (session.status === 'completed' || session.status === 'cancelled')
      ) {
        continue
      }
      const t = new Date(session.scheduledFor).getTime()
      if (!Number.isFinite(t) || t < startMs || t >= endMs) continue
      out.push({
        studentId: row.id,
        studentName: row.name.trim() || 'Student',
        session,
        studentTimeZone: resolveStudentTimeZone(row),
      })
    }
  }
  out.sort((a, b) => new Date(a.session.scheduledFor).getTime() - new Date(b.session.scheduledFor).getTime())
  return out
}

/** Prefer end time for “which day did this class land on”; else scheduled start. */
function classDayAnchorMs(session: StudentClassSession): number | null {
  const ended = session.classEndedAt ? new Date(session.classEndedAt).getTime() : NaN
  if (Number.isFinite(ended)) return ended
  const scheduled = new Date(session.scheduledFor).getTime()
  return Number.isFinite(scheduled) ? scheduled : null
}

/** Completed classes that belong to this local calendar day (for Dashboard “Done”). */
export function getTodaysCompletedClassSessionsForTeacher(day: Date = new Date()): TodaysClassSessionRow[] {
  generateScheduledClassesWindow(30)
  const { startMs, endMs } = getLocalDayBoundsMs(day)
  const out: TodaysClassSessionRow[] = []
  for (const row of getActiveStudents()) {
    const sessions = (row.scheduledClasses ?? [])
      .map((session) => sanitizeClassSession(session))
      .filter((session): session is StudentClassSession => !!session)
    for (const session of sessions) {
      if (session.status !== 'completed') continue
      const anchor = classDayAnchorMs(session)
      if (anchor == null || anchor < startMs || anchor >= endMs) continue
      out.push({
        studentId: row.id,
        studentName: row.name.trim() || 'Student',
        session,
        studentTimeZone: resolveStudentTimeZone(row),
      })
    }
  }
  out.sort((a, b) => {
    const aMs = classDayAnchorMs(a.session) ?? 0
    const bMs = classDayAnchorMs(b.session) ?? 0
    return aMs - bMs
  })
  return out
}

export type DashboardStillOpenKind = 'needs_recap' | 'missed' | 'needs_prep'

export interface DashboardStillOpenItem extends TodaysClassSessionRow {
  kind: DashboardStillOpenKind
}

/** Soft after-class recap still waiting (same rule as Past classes). */
export function sessionNeedsPostClassRecap(session: StudentClassSession): boolean {
  return (
    session.status === 'completed' &&
    !session.classEndNote?.trim() &&
    session.postClassRecapPromptDismissed !== true
  )
}

const DASHBOARD_RECAP_LOOKBACK_DAYS = 7

/**
 * Cross-student leftovers for the Dashboard Still open band.
 * Recaps: last 7 local days. Prep: planned on today or tomorrow. Missed: any open missed.
 */
export function getDashboardStillOpenItems(nowMs: number = Date.now()): DashboardStillOpenItem[] {
  generateScheduledClassesWindow(30)
  const now = new Date(nowMs)
  const todayBounds = getLocalDayBoundsMs(now)
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const tomorrowBounds = getLocalDayBoundsMs(tomorrow)
  const prepEndMs = tomorrowBounds.endMs
  const recapStartMs = getLocalDayBoundsMs(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DASHBOARD_RECAP_LOOKBACK_DAYS - 1)),
  ).startMs

  const out: DashboardStillOpenItem[] = []
  for (const row of getActiveStudents()) {
    const studentName = row.name.trim() || 'Student'
    const sessions = (row.scheduledClasses ?? [])
      .map((session) => sanitizeClassSession(session))
      .filter((session): session is StudentClassSession => !!session)
    for (const session of sessions) {
      if (session.status === 'missed') {
        out.push({ kind: 'missed', studentId: row.id, studentName, session })
        continue
      }
      if (session.status === 'planned') {
        const t = new Date(session.scheduledFor).getTime()
        if (Number.isFinite(t) && t >= todayBounds.startMs && t < prepEndMs) {
          out.push({ kind: 'needs_prep', studentId: row.id, studentName, session })
        }
        continue
      }
      if (sessionNeedsPostClassRecap(session)) {
        const anchor = classDayAnchorMs(session)
        if (anchor != null && anchor >= recapStartMs && anchor < todayBounds.endMs) {
          out.push({ kind: 'needs_recap', studentId: row.id, studentName, session })
        }
      }
    }
  }

  const kindRank: Record<DashboardStillOpenKind, number> = {
    missed: 0,
    needs_recap: 1,
    needs_prep: 2,
  }
  out.sort((a, b) => {
    const kr = kindRank[a.kind] - kindRank[b.kind]
    if (kr !== 0) return kr
    const aMs = classDayAnchorMs(a.session) ?? new Date(a.session.scheduledFor).getTime()
    const bMs = classDayAnchorMs(b.session) ?? new Date(b.session.scheduledFor).getTime()
    return aMs - bMs
  })
  return out
}

/** How far back off-day missed classes appear on the dashboard strip. */
const DASHBOARD_MISSED_LOOKBACK_DAYS = 14

/**
 * Leftovers that are not on the selected day’s clock: recent missed starts elsewhere.
 * Post-class note nags are intentionally omitted from the dashboard for now.
 */
export function getDashboardOffDayLeftovers(
  selectedDay: Date,
  nowMs: number = Date.now(),
): DashboardOffDayLeftover[] {
  generateScheduledClassesWindow(30)
  const selectedBounds = getLocalDayBoundsMs(selectedDay)
  const now = new Date(nowMs)
  const todayBounds = getLocalDayBoundsMs(now)
  const missedStartMs = getLocalDayBoundsMs(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DASHBOARD_MISSED_LOOKBACK_DAYS - 1)),
  ).startMs

  const out: DashboardOffDayLeftover[] = []
  for (const row of getActiveStudents()) {
    const studentName = row.name.trim() || 'Student'
    const sessions = (row.scheduledClasses ?? [])
      .map((session) => sanitizeClassSession(session))
      .filter((session): session is StudentClassSession => !!session)
    for (const session of sessions) {
      if (session.status !== 'missed') continue
      const t = new Date(session.scheduledFor).getTime()
      if (!Number.isFinite(t)) continue
      if (t >= selectedBounds.startMs && t < selectedBounds.endMs) continue
      if (t < missedStartMs || t >= todayBounds.endMs) continue
      out.push({
        kind: 'missed',
        studentId: row.id,
        studentName,
        session,
        avatarUrl: row.avatarUrl,
      })
    }
  }

  out.sort((a, b) => {
    const aMs = classDayAnchorMs(a.session) ?? new Date(a.session.scheduledFor).getTime()
    const bMs = classDayAnchorMs(b.session) ?? new Date(b.session.scheduledFor).getTime()
    return aMs - bMs
  })
  const seen = new Set<string>()
  return out.filter((item) => {
    const key = `${item.kind}:${item.session.id}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

const NOW_LIVE_STATES: TodayClassTeachingState[] = ['ending', 'grace', 'live', 'starting']

/** One class in focus for the Dashboard Now band (live/starting first, else soonest upcoming today). */
export function pickDashboardNowRow(
  todaysOpenRows: TodaysClassSessionRow[],
  nowMs: number = Date.now(),
): TodaysClassSessionRow | null {
  if (todaysOpenRows.length === 0) return null

  const withState = todaysOpenRows.map((row) => ({
    row,
    state: resolveTodayClassTeachingState(row.session, nowMs),
  }))

  for (const state of NOW_LIVE_STATES) {
    const matches = withState
      .filter((item) => item.state === state)
      .sort(
        (a, b) =>
          new Date(a.row.session.scheduledFor).getTime() - new Date(b.row.session.scheduledFor).getTime(),
      )
    if (matches[0]) return matches[0].row
  }

  const upcoming = withState
    .filter((item) => item.state === 'upcoming')
    .sort(
      (a, b) =>
        new Date(a.row.session.scheduledFor).getTime() - new Date(b.row.session.scheduledFor).getTime(),
    )
  return upcoming[0]?.row ?? null
}

export function updateStudentClassEndNote(
  studentId: string,
  classId: string,
  note: string,
): { ok: true } | { ok: false; error: string } {
  const trimmed = sanitizeClassEndNote(note)
  if (!trimmed) return { ok: false, error: 'Add a short note or use “Not now” to skip.' }
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    if (session.status !== 'completed') return session
    found = true
    return {
      ...session,
      classEndNote: trimmed,
      postClassRecapPromptDismissed: true,
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Completed class not found.' }
  const sanitized = sortClassesByDate(
    nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
  )
  saveStudent({ ...student, scheduledClasses: sanitized, updatedAt: nowIso })
  return { ok: true }
}

/** Save or clear the longer session log on a completed class (`note` empty clears). */
export function updateStudentClassSessionNote(
  studentId: string,
  classId: string,
  note: string,
): { ok: true } | { ok: false; error: string } {
  const trimmed = sanitizeSessionNote(note)
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    if (session.status !== 'completed') return session
    found = true
    return {
      ...session,
      sessionNote: trimmed,
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Completed class not found.' }
  const sanitized = sortClassesByDate(
    nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
  )
  saveStudent({ ...student, scheduledClasses: sanitized, updatedAt: nowIso })
  return { ok: true }
}

export function dismissPostClassRecapPrompt(
  studentId: string,
  classId: string,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    if (session.status !== 'completed') return session
    found = true
    return {
      ...session,
      postClassRecapPromptDismissed: true,
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Completed class not found.' }
  const sanitized = sortClassesByDate(
    nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
  )
  saveStudent({ ...student, scheduledClasses: sanitized, updatedAt: nowIso })
  return { ok: true }
}

export function getLessonRangeOverride(
  studentId: string,
  key: string,
): { startPage: number; endPage: number; updatedAt: string } | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return null
  const overrides = sanitizeLessonRangeOverrides(student.lessonRangeOverrides)
  return overrides[key] ?? null
}

export function upsertLessonRangeOverride(
  studentId: string,
  key: string,
  range: { startPage: number; endPage: number },
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nextStart = Math.max(1, Math.floor(range.startPage))
  const nextEnd = Math.max(nextStart, Math.floor(range.endPage))
  const next = sanitizeLessonRangeOverrides(student.lessonRangeOverrides)
  next[key] = {
    startPage: nextStart,
    endPage: nextEnd,
    updatedAt: new Date().toISOString(),
  }
  saveStudent({
    ...student,
    lessonRangeOverrides: next,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

export function clearLessonRangeOverride(studentId: string, key: string): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const next = sanitizeLessonRangeOverrides(student.lessonRangeOverrides)
  delete next[key]
  saveStudent({
    ...student,
    lessonRangeOverrides: next,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

/** Section options for a student row as if it were saved (used before persist when validating anchors). */
function getStudentSectionOptionsForRecord(
  student: StudentRecord,
  library: BookLibraryPayload | null,
): StudentSectionOption[] {
  if (!library?.books?.length) return []
  const assignedBookIds = dedupeStrings(student.assignedBookIds ?? [])
  const assignedUnitRefs = dedupeUnitRefs(student.assignedUnitRefs ?? [])
  const out: StudentSectionOption[] = []
  const pushUnitSections = (bookId: string, unitId: string) => {
    const book = library.books.find((item) => item.id === bookId)
    const unit = book?.units.find((item) => item.id === unitId)
    if (!book || !unit) return
    out.push(...flattenUnitSections(book, unit))
  }
  if (assignedBookIds.length) {
    for (const bookId of assignedBookIds) {
      const book = library.books.find((item) => item.id === bookId)
      if (!book) continue
      for (const unit of book.units) out.push(...flattenUnitSections(book, unit))
    }
  } else {
    for (const ref of assignedUnitRefs) pushUnitSections(ref.bookId, ref.unitId)
  }
  return out
}

export function getStudentSectionOptions(studentId: string, library: BookLibraryPayload | null): StudentSectionOption[] {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return []
  return getStudentSectionOptionsForRecord(student, library)
}

export function resolveNextSectionForClass(
  studentId: string,
  classId: string,
  library: BookLibraryPayload | null,
): StudentSectionOption | null {
  const options = getStudentSectionOptions(studentId, library)
  if (!options.length) return null
  const sessions = getStudentScheduledClasses(studentId)
  const current = sessions.find((session) => session.id === classId)
  if (!current) return options[0] ?? null

  const upNext = resolveUpNextSectionForStudent(studentId, library)
  if (upNext) return upNext

  const lastView = getStudentLastViewedAcrossAssignedBooks(studentId, library)
  if (lastView) {
    const fromView = sectionOptionForLastViewedPlace(studentId, library, lastView)
    if (fromView) return fromView
  }

  const completed = sessions
    .filter(
      (session) =>
        session.id !== classId &&
        session.status === 'completed' &&
        !!session.selectedSection &&
        new Date(session.scheduledFor).getTime() <= new Date(current.scheduledFor).getTime(),
    )
    .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime())
  const lastCompletedId = completed[0]?.selectedSection?.id
  if (!lastCompletedId) {
    const studentRec = getStudents().find((s) => s.id === studentId)
    const bookStarts = resolveCurriculumBookStarts(studentRec, library, options)
    const fromBookStart = mostRecentCurriculumBookStart(bookStarts, options)
    if (fromBookStart) return fromBookStart
    const anchorId = studentRec?.curriculumAnchorSectionId?.trim()
    if (anchorId) {
      const anchorHit = options.find((o) => o.id === anchorId)
      if (anchorHit) return anchorHit
    }
    return options[0] ?? null
  }
  const index = options.findIndex((option) => option.id === lastCompletedId)
  if (index < 0) return options[0] ?? null
  return options[index] ?? options[0] ?? null
}

function pageInSectionOptionRange(
  option: StudentSectionOption,
  pdfPage: number,
  book: BookRecord | null | undefined,
  unit: BookUnitRecord | null | undefined,
  totalPdfPages: number | null,
): boolean {
  const start = option.startPageHint ?? 1
  const endHint = option.endPageHint ?? option.startPageHint
  const end = endHint != null && Number.isFinite(endHint) ? Math.max(start, Math.floor(endHint)) : null

  const useAlignment =
    book &&
    unit &&
    (typeof option.startPageHint === 'number' || typeof option.endPageHint === 'number')
  if (useAlignment) {
    const { notCountedPdfPages, hiddenPdfPages } = getFileAlignment(book, unit.filePath)
    const runtime = buildPageAlignmentRuntime(totalPdfPages, hiddenPdfPages, notCountedPdfPages)
    const toPdf = (n: number) => resolveEffectiveAnchorToPdfPage(Math.round(n), runtime) ?? n
    const loPdf = toPdf(start)
    const hiPdf = end != null ? toPdf(end) : loPdf
    const lo = Math.min(loPdf, hiPdf)
    const hi = Math.max(loPdf, hiPdf)
    return pdfPage >= lo && pdfPage <= hi
  }

  if (end == null || !Number.isFinite(end)) return pdfPage >= start
  return pdfPage >= start && pdfPage <= end
}

/**
 * Find the curriculum section (lesson/part) that contains a PDF page for a book+unit.
 * Walks options newest-to-oldest so nested parts resolve to the most specific match.
 */
export function resolveStudentSectionAtPdfPage(
  studentId: string,
  library: BookLibraryPayload | null,
  bookId: string,
  unitId: string,
  pdfPage: number,
  totalPdfPages: number | null = null,
): StudentSectionOption | null {
  if (!library?.books?.length) return null
  const page = Math.floor(pdfPage)
  if (!Number.isFinite(page) || page < 1) return null
  const bid = bookId.trim()
  const uid = unitId.trim()
  if (!bid || !uid) return null
  const book = library.books.find((b) => b.id === bid)
  const unit = book?.units.find((u) => u.id === uid)
  if (!book || !unit) return null

  const options = getStudentSectionOptions(studentId, library)
  for (let i = options.length - 1; i >= 0; i--) {
    const o = options[i]!
    if (o.bookId !== bid || o.unitId !== uid) continue
    if (pageInSectionOptionRange(o, page, book, unit, totalPdfPages)) return o
  }
  return null
}

/**
 * Find the curriculum section for a **book / mapped page** (printed page from TOC).
 * Converts to PDF index using page alignment, then delegates to resolveStudentSectionAtPdfPage.
 */
export function resolveStudentSectionAtMappedPage(
  studentId: string,
  library: BookLibraryPayload | null,
  bookId: string,
  unitId: string,
  mappedPage: number,
  totalPdfPages: number | null,
): StudentSectionOption | null {
  if (!library?.books?.length) return null
  const page = Math.floor(mappedPage)
  if (!Number.isFinite(page) || page < 1) return null
  const bid = bookId.trim()
  const uid = unitId.trim()
  const book = library.books.find((b) => b.id === bid)
  const unit = book?.units.find((u) => u.id === uid)
  const pdf =
    resolveMappedPageToPdfPage(page, book, unit, totalPdfPages) ??
    page
  return resolveStudentSectionAtPdfPage(studentId, library, bid, uid, pdf, totalPdfPages)
}

/** Whether a printed / mapped book page falls inside a section's TOC page hints. */
export function mappedPageInSectionOptionRange(
  option: StudentSectionOption,
  mappedPage: number,
): boolean {
  const page = Math.floor(mappedPage)
  if (!Number.isFinite(page) || page < 1) return false
  const start = option.startPageHint ?? 1
  const endHint = option.endPageHint ?? option.startPageHint
  const end = endHint != null && Number.isFinite(endHint) ? Math.max(start, Math.floor(endHint)) : null
  if (end == null || !Number.isFinite(end)) return page >= start
  return page >= start && page <= end
}

/**
 * Find the curriculum section for a **book-wide mapped page** (printed page from TOC).
 * Searches all units in the book; walks options newest-to-oldest for specificity.
 */
export function resolveStudentSectionAtMappedBookPage(
  studentId: string,
  library: BookLibraryPayload | null,
  bookId: string,
  mappedPage: number,
): StudentSectionOption | null {
  if (!library?.books?.length) return null
  const page = Math.floor(mappedPage)
  if (!Number.isFinite(page) || page < 1) return null
  const bid = bookId.trim()
  if (!bid) return null

  const options = getStudentSectionOptions(studentId, library)
  for (let i = options.length - 1; i >= 0; i--) {
    const o = options[i]!
    if (o.bookId !== bid) continue
    if (mappedPageInSectionOptionRange(o, page)) return o
  }
  return null
}

function displaySectionTitleForHeadline(option: StudentSectionOption): string {
  const raw = (option.partTitle ?? option.lessonTitle ?? option.title ?? '').trim()
  return raw || 'this section'
}

function looksLikeVocabularySection(option: StudentSectionOption): boolean {
  if (option.partStructureTag === 'vocabulary_in_context' || option.partStructureTag === 'vocabulary_background') {
    return true
  }
  const blob = [option.partTitle, option.lessonTitle, option.title, option.pathLabel].filter(Boolean).join(' ')
  return /vocab|vocabulary|word study|words to know/i.test(blob)
}

/**
 * Friendly line for the Next/Live class card when the last finished class left a bookmark
 * still inside a book piece’s page range (optional vocabulary-style title stub).
 */
export function getNextClassResumeHeadline(
  studentId: string,
  spotlightClassId: string,
  library: BookLibraryPayload | null,
): { headline: string } | null {
  if (!library) return null
  const sessions = getStudentScheduledClasses(studentId)
  const spotlight = sessions.find((s) => s.id === spotlightClassId)
  if (!spotlight) return null
  const spotlightMs = new Date(spotlight.scheduledFor).getTime()
  if (!Number.isFinite(spotlightMs)) return null

  const prior = sessions
    .filter(
      (s) =>
        s.status === 'completed' &&
        s.id !== spotlightClassId &&
        Number.isFinite(new Date(s.scheduledFor).getTime()) &&
        new Date(s.scheduledFor).getTime() < spotlightMs,
    )
    .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime())[0]

  const lastView = getStudentLastViewedAcrossAssignedBooks(studentId, library)
  const bookmark = lastView
    ? { bookId: lastView.bookId, pdfPage: lastView.pdfPage, unitId: lastView.unitId }
    : prior?.bookmarkAtEnd
  if (!bookmark?.bookId?.trim()) return null
  const page = bookmark.pdfPage
  if (!Number.isFinite(page) || page < 1) return null

  const options = getStudentSectionOptions(studentId, library)
  if (!options.length) return null

  const bookId = bookmark.bookId.trim()
  const unitFilter = bookmark.unitId?.trim()

  let chosen: StudentSectionOption | null = null
  for (let i = options.length - 1; i >= 0; i--) {
    const o = options[i]
    if (o.bookId !== bookId) continue
    if (unitFilter && o.unitId !== unitFilter) continue
    const book = library.books.find((b) => b.id === o.bookId)
    const unit = book?.units.find((u) => u.id === o.unitId)
    if (pageInSectionOptionRange(o, page, book, unit, null)) {
      chosen = o
      break
    }
  }
  if (!chosen) return null

  if (looksLikeVocabularySection(chosen)) {
    return { headline: 'Next class: Vocabulary check' }
  }
  return { headline: `Keep reading: ${displaySectionTitleForHeadline(chosen)}` }
}

/**
 * Best PDF page to open for this student on this book+unit: most recent signal wins
 * (end-of-class bookmark vs reader session history). Returns null to fall back to generic saved page.
 *
 * Prefer {@link getStudentTeachingOpenPdfPageForBookUnit} when opening the teaching reader —
 * that ladder puts the teacher plan pin above casual browse history.
 */
export function getStudentResumePdfPageForBookUnit(studentId: string, bookId: string, unitId: string): number | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student || !bookId.trim() || !unitId.trim()) return null
  const bid = bookId.trim()
  const uid = unitId.trim()
  let bestPage: number | null = null
  let bestTime = Number.NEGATIVE_INFINITY
  const consider = (page: number, timeIso: string | undefined) => {
    if (!Number.isFinite(page) || page < 1) return
    const t = timeIso?.trim() ? Date.parse(timeIso) : NaN
    if (!Number.isFinite(t)) return
    const p = Math.max(1, Math.floor(page))
    if (bestPage === null || t >= bestTime) {
      bestPage = p
      bestTime = t
    }
  }
  for (const s of student.scheduledClasses ?? []) {
    if (s.status !== 'completed') continue
    const bm = s.bookmarkAtEnd
    if (!bm?.bookId?.trim() || bm.bookId.trim() !== bid) continue
    const u = bm.unitId?.trim()
    if (u && u !== uid) continue
    consider(bm.pdfPage, s.classEndedAt ?? s.updatedAt ?? s.scheduledFor)
  }
  for (const h of student.curriculumHistory ?? []) {
    if (h.bookId !== bid || h.unitId !== uid) continue
    consider(h.page, h.closedAt ?? h.openedAt)
  }
  return bestPage
}

/** End-of-class bookmark for this book+unit (newest completed class), with timestamp. */
export function getStudentLastClassBookmarkForBookUnit(
  studentId: string,
  bookId: string,
  unitId: string,
): { pdfPage: number; atMs: number } | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student || !bookId.trim() || !unitId.trim()) return null
  const bid = bookId.trim()
  const uid = unitId.trim()
  let best: { pdfPage: number; atMs: number } | null = null
  for (const s of student.scheduledClasses ?? []) {
    if (s.status !== 'completed') continue
    const bm = s.bookmarkAtEnd
    if (!bm?.bookId?.trim() || bm.bookId.trim() !== bid) continue
    const u = bm.unitId?.trim()
    if (u && u !== uid) continue
    const page = bm.pdfPage
    if (!Number.isFinite(page) || page < 1) continue
    const t = Date.parse(s.classEndedAt ?? s.updatedAt ?? s.scheduledFor)
    if (!Number.isFinite(t)) continue
    if (!best || t >= best.atMs) {
      best = { pdfPage: Math.max(1, Math.floor(page)), atMs: t }
    }
  }
  return best
}

/** Newest end-of-class bookmark for this book (any unit), with timestamp. */
export function getStudentLastClassBookmarkForBook(
  studentId: string,
  bookId: string,
): { pdfPage: number; unitId?: string; atMs: number } | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student || !bookId.trim()) return null
  const bid = bookId.trim()
  let best: { pdfPage: number; unitId?: string; atMs: number } | null = null
  for (const s of student.scheduledClasses ?? []) {
    if (s.status !== 'completed') continue
    const bm = s.bookmarkAtEnd
    if (!bm?.bookId?.trim() || bm.bookId.trim() !== bid) continue
    const page = bm.pdfPage
    if (!Number.isFinite(page) || page < 1) continue
    const t = Date.parse(s.classEndedAt ?? s.updatedAt ?? s.scheduledFor)
    if (!Number.isFinite(t)) continue
    if (!best || t >= best.atMs) {
      best = {
        pdfPage: Math.max(1, Math.floor(page)),
        unitId: bm.unitId?.trim() || undefined,
        atMs: t,
      }
    }
  }
  return best
}

/** End-of-class bookmark PDF page for this book+unit (newest completed class). */
export function getStudentLastClassBookmarkPdfPageForBookUnit(
  studentId: string,
  bookId: string,
  unitId: string,
): number | null {
  return getStudentLastClassBookmarkForBookUnit(studentId, bookId, unitId)?.pdfPage ?? null
}

type StudentLastViewedPlace = {
  bookId: string
  unitId: string
  pdfPage: number
  atMs: number
}

function newerLastViewedPlace(
  current: StudentLastViewedPlace | null,
  next: StudentLastViewedPlace | null,
): StudentLastViewedPlace | null {
  if (!next || !Number.isFinite(next.atMs) || next.pdfPage < 1 || !next.bookId.trim() || !next.unitId.trim()) {
    return current
  }
  if (!current || next.atMs >= current.atMs) return next
  return current
}

function lastViewedPlaceFromSavedBook(bookId: string): StudentLastViewedPlace | null {
  const latest = getLatestSavedUnitPageForBook(bookId)
  if (!latest) return null
  const parsed = Date.parse(latest.updatedAt)
  return {
    bookId,
    unitId: latest.unitId,
    pdfPage: latest.page,
    atMs: Number.isFinite(parsed) ? parsed : 0,
  }
}

function lastViewedPlaceFromSavedUnit(bookId: string, unitId: string): StudentLastViewedPlace | null {
  const entry = peekSavedUnitPageEntry(bookId, unitId)
  if (!entry) return null
  return {
    bookId: entry.bookId,
    unitId: entry.unitId,
    pdfPage: entry.page,
    atMs: entry.atMs,
  }
}

/** Newest last-class bookmark or reader page for this book+unit. */
function getStudentLastViewedPageForBookUnit(
  studentId: string,
  bookId: string,
  unitId: string,
): { pdfPage: number; atMs: number } | null {
  const bid = bookId.trim()
  const uid = unitId.trim()
  if (!bid || !uid) return null
  const bookmark = getStudentLastClassBookmarkForBookUnit(studentId, bid, uid)
  const saved = lastViewedPlaceFromSavedUnit(bid, uid)
  const fromBookmark =
    bookmark != null
      ? { bookId: bid, unitId: uid, pdfPage: bookmark.pdfPage, atMs: bookmark.atMs }
      : null
  const best = newerLastViewedPlace(fromBookmark, saved)
  return best ? { pdfPage: best.pdfPage, atMs: best.atMs } : null
}

/** Newest last-class bookmark or reader page for this book (any unit). */
function getStudentLastViewedForBook(
  studentId: string,
  bookId: string,
): StudentLastViewedPlace | null {
  const bid = bookId.trim()
  if (!bid) return null
  const bookmark = getStudentLastClassBookmarkForBook(studentId, bid)
  const fromBookmark =
    bookmark?.unitId?.trim()
      ? {
          bookId: bid,
          unitId: bookmark.unitId.trim(),
          pdfPage: bookmark.pdfPage,
          atMs: bookmark.atMs,
        }
      : null
  return newerLastViewedPlace(fromBookmark, lastViewedPlaceFromSavedBook(bid))
}

/**
 * Newest last-class bookmark, reader page, or fresher plan pin among assigned books.
 * Used to pick which book to resume when a student has more than one.
 */
function getStudentLastViewedAcrossAssignedBooks(
  studentId: string,
  library: BookLibraryPayload | null = null,
): StudentLastViewedPlace | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return null
  let best: StudentLastViewedPlace | null = null
  for (const bid of inClassBookIds(student.assignedBookIds, student.bookAssignmentStatus)) {
    best = newerLastViewedPlace(best, getStudentLastViewedForBook(studentId, bid))
    if (!isStudentCurriculumBookStartFresherThanLastStop(studentId, bid, library)) continue
    const start = getStudentCurriculumBookStart(studentId, bid, library)
    if (!start) continue
    const startMs = Date.parse(start.updatedAt)
    best = newerLastViewedPlace(best, {
      bookId: bid,
      unitId: start.unitId,
      pdfPage: Math.max(1, Math.floor(start.mappedPage)),
      atMs: Number.isFinite(startMs) ? startMs : 0,
    })
  }
  return best
}

function sectionOptionForLastViewedPlace(
  studentId: string,
  library: BookLibraryPayload | null,
  view: StudentLastViewedPlace,
): StudentSectionOption | null {
  const atPage = resolveStudentSectionAtMappedBookPage(studentId, library, view.bookId, view.pdfPage)
  if (atPage) return atPage
  const options = getStudentSectionOptions(studentId, library)
  for (let i = options.length - 1; i >= 0; i--) {
    const option = options[i]
    if (option?.bookId === view.bookId && option.unitId === view.unitId) return option
  }
  return null
}

function pdfPageFromCurriculumBookStart(
  bookStart: StudentCurriculumBookStart,
  bookId: string,
  library: BookLibraryPayload | null,
  totalPdfPages: number | null,
): number | null {
  const book = library?.books.find((b) => b.id === bookId)
  const unit = book?.units.find((u) => u.id === bookStart.unitId)
  if (book && unit) {
    const pdf =
      resolveMappedPageToPdfPage(bookStart.mappedPage, book, unit, totalPdfPages) ?? bookStart.mappedPage
    if (Number.isFinite(pdf) && pdf >= 1) return Math.max(1, Math.floor(pdf))
    return null
  }
  if (Number.isFinite(bookStart.mappedPage) && bookStart.mappedPage >= 1) {
    return Math.max(1, Math.floor(bookStart.mappedPage))
  }
  return null
}

/**
 * End-class used to default missing page hints to PDF page 1. Treat that as a weak stop when a
 * real planned start exists, so reopen does not jump to the cover.
 */
function isWeakDefaultPageOneStop(
  pdfPage: number,
  bookStart: StudentCurriculumBookStart | null,
): boolean {
  return pdfPage === 1 && bookStart != null && bookStart.mappedPage > 1
}

/** True when this book’s plan pin was saved more recently than its last class stop or reader page. */
export function isStudentCurriculumBookStartFresherThanLastStop(
  studentId: string,
  bookId: string,
  library: BookLibraryPayload | null = null,
): boolean {
  const bookStart = getStudentCurriculumBookStart(studentId, bookId, library)
  if (!bookStart) return false
  const startMs = Date.parse(bookStart.updatedAt)
  if (!Number.isFinite(startMs)) return false
  const last = getStudentLastViewedForBook(studentId, bookId)
  if (!last) return true
  if (isWeakDefaultPageOneStop(last.pdfPage, bookStart)) return true
  return startMs > last.atMs
}

function libraryOrCached(library: BookLibraryPayload | null | undefined): BookLibraryPayload | null {
  if (library?.books?.length) return library
  return getBooksLibraryCached()
}

export function getStudentBookPlaces(studentId: string): StudentBookPlaces {
  const student = getStudents().find((row) => row.id === studentId)
  return sanitizeStudentBookPlaces(student?.bookPlaces)
}

/**
 * Move this student's place in a book and mark the book as taught last.
 * Called from real navigation in class and when the teacher sets a starting place.
 */
export function saveStudentBookPlace(
  studentId: string,
  input: { bookId: string; unitId: string; pdfPage: number },
): void {
  const bookId = input.bookId.trim()
  const unitId = input.unitId.trim()
  const pdfPage = Math.floor(Number(input.pdfPage))
  if (!bookId || !unitId || !Number.isFinite(pdfPage) || pdfPage < 1) return
  const students = getStudents()
  const prev = students.find((s) => s.id === studentId)
  if (!prev) return
  const places = sanitizeStudentBookPlaces(prev.bookPlaces)
  const existing = places[bookId]
  if (existing && existing.unitId === unitId && existing.pdfPage === pdfPage && prev.lastTaughtBookId === bookId) {
    return
  }
  const nowIso = new Date().toISOString()
  saveStudent({
    ...prev,
    bookPlaces: { ...places, [bookId]: { unitId, pdfPage, updatedAt: nowIso } },
    lastTaughtBookId: bookId,
    updatedAt: nowIso,
  })
}

/** Book up next for this student (null when no assigned book has a place yet). */
export function getStudentUpNextBookId(studentId: string, library: BookLibraryPayload | null = null): string | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return null
  const lib = libraryOrCached(library)
  if (!lib?.books?.length) return null
  return resolveUpNextBookId({
    assignedBookIds: inClassBookIds(student.assignedBookIds, student.bookAssignmentStatus),
    places: sanitizeStudentBookPlaces(student.bookPlaces),
    lastTaughtBookId: student.lastTaughtBookId,
    booksById: new Map(lib.books.map((b) => [b.id, b])),
  })
}

/** Where this book opens from the student's saved place (null when there is no place for it). */
export function getStudentPlaceOpenTargetForBook(
  studentId: string,
  bookId: string,
  library: BookLibraryPayload | null = null,
): BookOpenTarget | null {
  const bid = bookId.trim()
  const place = getStudentBookPlaces(studentId)[bid]
  if (!place) return null
  const lib = libraryOrCached(library)
  const book = lib?.books.find((b) => b.id === bid) ?? null
  if (book && !book.units.some((u) => u.id === place.unitId)) return null
  // Exact stored place — no lesson-end skip. Up-next book wrap still uses resolveOpenTargetForPlace.
  return { unitId: place.unitId, pdfPage: place.pdfPage }
}

/** Up-next book with its open unit + page, or null when the student has no places yet. */
export function getStudentUpNextOpenTarget(
  studentId: string,
  library: BookLibraryPayload | null = null,
): { bookId: string; unitId: string; pdfPage: number } | null {
  const bookId = getStudentUpNextBookId(studentId, library)
  if (!bookId) return null
  const target = getStudentPlaceOpenTargetForBook(studentId, bookId, library)
  return target ? { bookId, ...target } : null
}

/** Lesson piece at the up-next place (label for “today’s lesson”). */
export function resolveUpNextSectionForStudent(
  studentId: string,
  library: BookLibraryPayload | null,
): StudentSectionOption | null {
  if (!library?.books?.length) return null
  const target = getStudentUpNextOpenTarget(studentId, library)
  if (!target) return null
  const atPage = resolveStudentSectionAtPdfPage(studentId, library, target.bookId, target.unitId, target.pdfPage)
  if (atPage) return atPage
  const options = getStudentSectionOptions(studentId, library)
  return options.find((o) => o.bookId === target.bookId && o.unitId === target.unitId) ?? null
}

/**
 * PDF page for opening the teaching reader on a book+unit.
 * `bookPlaces` wins when present for this unit. Otherwise: last stop → plan pin → history.
 */
export function getStudentTeachingOpenPdfPageForBookUnit(
  studentId: string,
  bookId: string,
  unitId: string,
  library: BookLibraryPayload | null = null,
  totalPdfPages: number | null = null,
): number | null {
  const bid = bookId.trim()
  const uid = unitId.trim()
  if (!bid || !uid) return null
  const place = getStudentBookPlaces(studentId)[bid]
  if (place?.unitId === uid) return place.pdfPage
  return legacyTeachingOpenPdfPageForBookUnit(studentId, bid, uid, library, totalPdfPages)
}

function legacyTeachingOpenPdfPageForBookUnit(
  studentId: string,
  bid: string,
  uid: string,
  library: BookLibraryPayload | null,
  totalPdfPages: number | null,
): number | null {

  const bookStart = getStudentCurriculumBookStart(studentId, bid, library)
  const startMs = bookStart ? Date.parse(bookStart.updatedAt) : Number.NaN
  const startOnThisUnit = Boolean(bookStart && bookStart.unitId === uid)
  const startPdf =
    startOnThisUnit && bookStart
      ? pdfPageFromCurriculumBookStart(bookStart, bid, library, totalPdfPages)
      : null

  const lastStop = getStudentLastViewedPageForBookUnit(studentId, bid, uid)
  if (lastStop != null) {
    const startBeatsStop =
      startOnThisUnit && startPdf != null && Number.isFinite(startMs) && startMs > lastStop.atMs
    const weakPageOne = isWeakDefaultPageOneStop(lastStop.pdfPage, bookStart)
    if (!startBeatsStop && !weakPageOne) return lastStop.pdfPage
  }

  if (startPdf != null) return startPdf

  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return null
  let bestPage: number | null = null
  let bestTime = Number.NEGATIVE_INFINITY
  for (const h of student.curriculumHistory ?? []) {
    if (h.bookId !== bid || h.unitId !== uid) continue
    const page = h.page
    if (!Number.isFinite(page) || page < 1) continue
    const t = Date.parse(h.closedAt ?? h.openedAt)
    if (!Number.isFinite(t)) continue
    if (bestPage === null || t >= bestTime) {
      bestPage = Math.max(1, Math.floor(page))
      bestTime = t
    }
  }
  return bestPage
}

/**
 * Best unit + PDF page when opening a book without an explicit unit.
 * Saved place wins; otherwise last stop / plan pin / first unit.
 */
export function getStudentOpenTargetForBook(
  studentId: string,
  bookId: string,
  library: BookLibraryPayload | null = null,
  totalPdfPages: number | null = null,
): { unitId: string; pdfPage: number } | null {
  const bid = bookId.trim()
  if (!bid) return null
  const book = library?.books.find((b) => b.id === bid)
  if (!book?.units.length) return null

  const fromPlace = getStudentPlaceOpenTargetForBook(studentId, bid, library)
  if (fromPlace) return fromPlace

  const last = getStudentLastViewedForBook(studentId, bid)
  if (last) {
    const unit = book.units.find((u) => u.id === last.unitId) ?? book.units[0] ?? null
    if (unit) {
      const pdf =
        getStudentTeachingOpenPdfPageForBookUnit(studentId, bid, unit.id, library, totalPdfPages) ??
        last.pdfPage
      return { unitId: unit.id, pdfPage: pdf }
    }
  }

  const bookStart = getStudentCurriculumBookStart(studentId, bid, library)
  if (bookStart) {
    const unit = book.units.find((u) => u.id === bookStart.unitId) ?? book.units[0]
    if (unit) {
      const pdf =
        getStudentTeachingOpenPdfPageForBookUnit(studentId, bid, unit.id, library, totalPdfPages) ??
        pdfPageFromCurriculumBookStart(bookStart, bid, library, totalPdfPages) ??
        1
      return { unitId: unit.id, pdfPage: pdf }
    }
  }

  const first = book.units[0]
  if (!first) return null
  const pdf = getStudentTeachingOpenPdfPageForBookUnit(studentId, bid, first.id, library, totalPdfPages) ?? 1
  return { unitId: first.id, pdfPage: pdf }
}

/** Book + unit for a class session: saved section → last viewed place → assignment default. */
export function resolveClassTeachingBookUnit(
  studentId: string,
  classSessionId: string,
  library: BookLibraryPayload | null | undefined,
): { bookId: string; unitId: string; section: StudentSectionOption | null } | null {
  const sessions = getStudentScheduledClasses(studentId)
  const session = sessions.find((s) => s.id === classSessionId)
  if (!session) return null

  if (!isClosedClassSessionStatus(session.status)) {
    const upNext = getStudentUpNextOpenTarget(studentId, library ?? null)
    if (upNext) {
      const section = library?.books?.length
        ? resolveStudentSectionAtPdfPage(studentId, library, upNext.bookId, upNext.unitId, upNext.pdfPage)
        : null
      return { bookId: upNext.bookId, unitId: upNext.unitId, section }
    }
  }

  const options = library?.books?.length ? getStudentSectionOptions(studentId, library) : []
  const savedId = session.selectedSection?.id?.trim()
  const fromSaved = savedId ? (options.find((o) => o.id === savedId) ?? null) : null
  if (fromSaved) {
    return { bookId: fromSaved.bookId, unitId: fromSaved.unitId, section: fromSaved }
  }
  if (session.selectedSection?.bookId?.trim() && session.selectedSection.unitId?.trim()) {
    return {
      bookId: session.selectedSection.bookId.trim(),
      unitId: session.selectedSection.unitId.trim(),
      section: null,
    }
  }

  const fromNext = library?.books?.length
    ? resolveNextSectionForClass(studentId, classSessionId, library)
    : null
  if (fromNext) {
    return { bookId: fromNext.bookId, unitId: fromNext.unitId, section: fromNext }
  }

  const fallback = getStudentDefaultBookUnitForReader(studentId, library)
  if (!fallback) return null
  return { bookId: fallback.bookId, unitId: fallback.unitId, section: null }
}

/** Drop pathLabel when persisting a section option onto a class session. */
export function toStudentBookSectionRef(option: StudentSectionOption): StudentBookSectionRef {
  return {
    id: option.id,
    type: option.type,
    bookId: option.bookId,
    bookTitle: option.bookTitle,
    unitId: option.unitId,
    unitTitle: option.unitTitle,
    title: option.title,
    ...(option.lessonId ? { lessonId: option.lessonId } : {}),
    ...(option.lessonTitle ? { lessonTitle: option.lessonTitle } : {}),
    ...(option.partId ? { partId: option.partId } : {}),
    ...(option.partTitle ? { partTitle: option.partTitle } : {}),
    ...(option.partStructureTag ? { partStructureTag: option.partStructureTag } : {}),
    ...(typeof option.startPageHint === 'number' ? { startPageHint: option.startPageHint } : {}),
    ...(typeof option.endPageHint === 'number' ? { endPageHint: option.endPageHint } : {}),
  }
}

/**
 * Default book + unit when opening the teaching reader for a student without explicit `book` / `unit` in the URL.
 * Prefers the newest last-viewed assigned book; else starting-place / unit refs; else first unit.
 */
export function getStudentDefaultBookUnitForReader(
  studentId: string,
  library: BookLibraryPayload | null | undefined,
): { bookId: string; unitId: string } | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student || !library?.books?.length) return null
  const bookMap = new Map(library.books.map((b) => [b.id, b]))
  const assignedIds = dedupeStrings(student.assignedBookIds ?? [])
  const classBookIds = inClassBookIds(assignedIds, student.bookAssignmentStatus)

  const upNext = getStudentUpNextOpenTarget(studentId, library)
  if (upNext) return { bookId: upNext.bookId, unitId: upNext.unitId }

  const lastView = getStudentLastViewedAcrossAssignedBooks(studentId, library)
  if (lastView) {
    const book = bookMap.get(lastView.bookId)
    const unit = book?.units.find((u) => u.id === lastView.unitId)
    if (book && unit) return { bookId: book.id, unitId: unit.id }
    if (book) {
      const openTarget = getStudentOpenTargetForBook(studentId, book.id, library)
      if (openTarget) {
        const openUnit = book.units.find((u) => u.id === openTarget.unitId)
        if (openUnit) return { bookId: book.id, unitId: openUnit.id }
      }
    }
  }

  for (const bid of classBookIds) {
    const book = bookMap.get(bid)
    if (!book) continue
    const openTarget = getStudentOpenTargetForBook(studentId, bid, library)
    if (openTarget) {
      const unit = book.units.find((u) => u.id === openTarget.unitId)
      if (unit) return { bookId: bid, unitId: unit.id }
    }
    const start = getStudentCurriculumBookStart(studentId, bid, library)
    if (start) {
      const unit = book.units.find((u) => u.id === start.unitId)
      if (unit) return { bookId: bid, unitId: unit.id }
    }
  }

  for (const ref of dedupeUnitRefs(student.assignedUnitRefs ?? [])) {
    if (assignedIds.includes(ref.bookId) && !classBookIds.includes(ref.bookId)) continue
    const book = bookMap.get(ref.bookId)
    const unit = book?.units.find((u) => u.id === ref.unitId)
    if (book && unit) return { bookId: ref.bookId, unitId: ref.unitId }
  }
  for (const bid of classBookIds) {
    const book = bookMap.get(bid)
    const first = book?.units?.[0]
    if (book && first) return { bookId: bid, unitId: first.id }
  }
  return null
}

/**
 * Short “last time we stopped…” line for the next/live class card.
 * Prefers the prior class bookmark (any book), then same-book reader history.
 */
export function getLastStoppedCarryLine(
  studentId: string,
  spotlightClassId: string,
  library: BookLibraryPayload | null,
  bookId: string,
  unitId: string,
): string | null {
  if (!library?.books?.length) return null
  const sessions = getStudentScheduledClasses(studentId)
  const spotlight = sessions.find((s) => s.id === spotlightClassId)
  if (!spotlight) return null
  const spotlightMs = new Date(spotlight.scheduledFor).getTime()
  if (!Number.isFinite(spotlightMs)) return null

  const prior = sessions
    .filter(
      (s) =>
        s.status === 'completed' &&
        s.id !== spotlightClassId &&
        Number.isFinite(new Date(s.scheduledFor).getTime()) &&
        new Date(s.scheduledFor).getTime() < spotlightMs,
    )
    .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime())[0]

  const lastView = getStudentLastViewedAcrossAssignedBooks(studentId, library)
  const bookmark = lastView
    ? { bookId: lastView.bookId, pdfPage: lastView.pdfPage, unitId: lastView.unitId }
    : prior?.bookmarkAtEnd
  const bid = bookId.trim()
  const uid = unitId.trim()
  const histBook = library.books.find((b) => b.id === bid)
  const histUnit = histBook?.units.find((u) => u.id === uid)

  if (bookmark?.bookId?.trim()) {
    const bmBookId = bookmark.bookId.trim()
    const bmUnitId = bookmark.unitId?.trim()
    const page = bookmark.pdfPage
    if (Number.isFinite(page) && page >= 1) {
      const bmBook = library.books.find((b) => b.id === bmBookId)
      const bmUnit = bmUnitId ? bmBook?.units.find((u) => u.id === bmUnitId) : bmBook?.units[0]
      const pageLabel = mapPdfPageToDisplayLabel(Math.floor(page), bmBook, bmUnit, null, 'mapped')
      const sameBookUnit = bmBookId === bid && (!bmUnitId || bmUnitId === uid)
      if (sameBookUnit) {
        const options = getStudentSectionOptions(studentId, library)
        let piece: StudentSectionOption | null = null
        for (let i = options.length - 1; i >= 0; i--) {
          const o = options[i]
          if (o.bookId !== bid) continue
          if (bmUnitId && o.unitId !== bmUnitId) continue
          const b = library.books.find((bk) => bk.id === o.bookId)
          const u = b?.units.find((un) => un.id === o.unitId)
          if (pageInSectionOptionRange(o, page, b, u, null)) {
            piece = o
            break
          }
        }
        const pieceTitle = piece ? displaySectionTitleForHeadline(piece) : null
        return pieceTitle
          ? `Last time: Page ${pageLabel} (${pieceTitle})`
          : `Last time: Page ${pageLabel}`
      }
      const bookTitle = (bmBook?.title ?? 'Book').trim() || 'Book'
      return `Last time: ${bookTitle} · p. ${pageLabel}`
    }
  }

  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return null
  const rows = [...(student.curriculumHistory ?? [])]
    .filter((h) => h.bookId === bid && h.unitId === uid)
    .sort((a, b) => {
      const tb = Date.parse(b.closedAt ?? b.openedAt)
      const ta = Date.parse(a.closedAt ?? a.openedAt)
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0)
    })
  const last = rows[0]
  if (!last) return null
  const pageLabel = mapPdfPageToDisplayLabel(last.page, histBook, histUnit, null, 'mapped')
  return `Last time: Page ${pageLabel} (last reader session)`
}

function drainPendingPlanCarryOver(): void {
  for (const student of getStudents()) {
    if (!student.pendingPlanCarryOver?.length) continue
    const before = student.scheduledClasses ?? []
    const settled = settlePlanCarryOver({
      sessions: before,
      pending: student.pendingPlanCarryOver,
    })
    const sessionsChanged =
      settled.sessions.length !== before.length ||
      settled.sessions.some((session, index) => session !== before[index])
    const pendingChanged = (settled.pending?.length ?? 0) !== student.pendingPlanCarryOver.length
    if (!sessionsChanged && !pendingChanged) continue
    saveStudent({
      ...student,
      scheduledClasses: settled.sessions,
      pendingPlanCarryOver: settled.pending,
      updatedAt: new Date().toISOString(),
    })
  }
}

function drainHomeworkReviewPlacement(): void {
  if (typeof window === 'undefined') return
  for (const student of getStudents()) {
    const before = student.scheduledClasses ?? []
    const placed = placedHomeworkReviews(student.id, before, student.pendingPlanCarryOver, student.homeworkReviewQueue)
    if (placed.sessions === before) continue
    const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)
    saveStudent({
      ...queued,
      scheduledClasses: placed.sessions,
      pendingPlanCarryOver: placed.pending,
      updatedAt: new Date().toISOString(),
    })
  }
}

export function generateScheduledClassesWindow(daysAhead: number = 30): { ok: true } {
  if (typeof window === 'undefined') return { ok: true }
  ensureWeeklySlotsAnchoredToStudentTz()
  const windowDays = Math.max(1, Math.min(CLASS_GENERATION_MAX_DAYS, Math.floor(daysAhead || 30)))
  const assignments = getWeeklySlotAssignments()
  if (assignments.length === 0) {
    drainPendingPlanCarryOver()
    drainHomeworkReviewPlacement()
    return { ok: true }
  }

  const students = getActiveStudents()
  const studentsById = new Map(students.map((row) => [row.id, row]))
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayStartMs = todayStart.getTime()
  const horizonMs = todayStartMs + windowDays * 24 * 60 * 60 * 1000
  const generatedByStudent = new Map<string, StudentClassSession[]>()
  const exceptions = getWeeklySlotExceptions()

  for (const slot of assignments) {
    const student = studentsById.get(slot.studentId)
    if (!student) continue
    const studentTz = resolveStudentTimeZone(student)
    let ymd = zonedDateKeyToday(studentTz)
    for (let i = 0; i <= windowDays + 2; i += 1) {
      if (!ymd) break
      const dow = dayOfWeekForDateKey(ymd, studentTz)
      if (dow === slot.dayOfWeek) {
        const exception = exceptions.find((row) => row.slotId === slot.id && row.localDate === ymd)
        if (!exception) {
          const scheduledFor = isoFromZonedWallClock({
            timeZone: studentTz,
            ymd,
            startMinute: slot.startMinute,
          })
          if (scheduledFor) {
            const startMs = new Date(scheduledFor).getTime()
            if (Number.isFinite(startMs) && startMs >= todayStartMs && startMs < horizonMs) {
              const existing = (student.scheduledClasses ?? []).find(
                (session) =>
                  session.sourceSlotId === slot.id &&
                  new Date(session.scheduledFor).toISOString() === new Date(scheduledFor).toISOString(),
              )
              if (!existing) {
                const nowIso = new Date().toISOString()
                const generated: StudentClassSession = {
                  id: `class-${slot.id}-${ymd}`,
                  sourceSlotId: slot.id,
                  title: `${student.name} class`,
                  scheduledFor,
                  durationMin: slot.durationMinutes,
                  status: 'planned',
                  goals: [],
                  activities: [],
                  plannedVocabulary: [],
                  introducedWords: [],
                  practicedWords: [],
                  reviewedWords: [],
                  learnedWords: [],
                  vocabularyReviewPlan: [],
                  practiceItems: [],
                  createdAt: nowIso,
                  updatedAt: nowIso,
                }
                generatedByStudent.set(slot.studentId, [
                  ...(generatedByStudent.get(slot.studentId) ?? []),
                  generated,
                ])
              }
            }
          }
        }
      }
      ymd = addDaysToDateKey(ymd, 1)
    }
  }

  if (generatedByStudent.size > 0) {
    for (const [studentId, generated] of generatedByStudent.entries()) {
      const idx = students.findIndex((row) => row.id === studentId)
      if (idx < 0) continue
      const current = students[idx]
      const merged = sortClassesByDate(
        [...(current.scheduledClasses ?? []), ...generated]
          .map((session) => sanitizeClassSession(session))
          .filter((session): session is StudentClassSession => !!session),
      )
      const settled = settlePlanCarryOver({
        sessions: merged,
        pending: current.pendingPlanCarryOver,
      })
      saveStudent({
        ...current,
        scheduledClasses: settled.sessions,
        pendingPlanCarryOver: settled.pending,
        updatedAt: new Date().toISOString(),
      })
    }
  }
  drainPendingPlanCarryOver()
  drainHomeworkReviewPlacement()
  return { ok: true }
}

function resolveSpotlightClassSession(sessions: StudentClassSession[]): StudentClassSession | null {
  const inProgress = sessions.find((session) => session.status === 'in_progress')
  if (inProgress) return inProgress
  return computeNextClass(sessions)
}

function collectWordReviewAggregatedRows(
  student: StudentRecord,
  savedWordEntries?: unknown[],
): StudentWordReviewRow[] {
  const prepSignals = collectClassPrepSignals({
    student,
    savedWordEntries,
  })
  return combineAggregatedWordReviewRows(prepSignals.vocabSignals, student.scheduledClasses ?? [])
}

export function getStudentWordReviewView(
  studentId: string,
  savedWordEntries?: unknown[],
): StudentWordReviewView | { error: string } {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return { error: 'Student not found.' }
  const aggregatedRows = collectWordReviewAggregatedRows(student, savedWordEntries)
  return buildStudentWordReviewView(
    {
      wordReviewEntries: student.wordReviewEntries,
      wordReviewHidden: student.wordReviewHidden,
    },
    aggregatedRows,
  )
}

export function upsertStudentWordReviewEntry(
  studentId: string,
  word: string,
  strength: StudentWordReviewStrength,
): { ok: true } | { ok: false; error: string } {
  const trimmed = word.trim()
  if (!trimmed) return { ok: false, error: 'Enter a word.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  const key = trimmed.toLowerCase()
  const entries = sanitizeWordReviewEntries(student.wordReviewEntries).filter(
    (entry) => entry.word.toLowerCase() !== key,
  )
  entries.push({ word: trimmed, strength, source: 'manual', updatedAt: nowIso })
  const hidden = sanitizeWordReviewHidden(student.wordReviewHidden).filter((item) => item !== key)
  saveStudent({
    ...student,
    wordReviewEntries: entries,
    wordReviewHidden: hidden,
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function removeStudentWordReviewEntry(
  studentId: string,
  word: string,
): { ok: true } | { ok: false; error: string } {
  const trimmed = word.trim()
  if (!trimmed) return { ok: false, error: 'Word not found.' }
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  const key = trimmed.toLowerCase()
  const entries = sanitizeWordReviewEntries(student.wordReviewEntries).filter(
    (entry) => entry.word.toLowerCase() !== key,
  )
  const hidden = sanitizeWordReviewHidden(student.wordReviewHidden)
  if (!hidden.includes(key)) hidden.push(key)
  saveStudent({
    ...student,
    wordReviewEntries: entries,
    wordReviewHidden: hidden,
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function seedStudentWordReviewFromSignals(
  studentId: string,
  savedWordEntries?: unknown[],
): { ok: true; count: number } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const existing = sanitizeWordReviewEntries(student.wordReviewEntries)
  if (existing.length > 0) return { ok: false, error: 'Word list already has saved entries.' }
  const aggregatedRows = collectWordReviewAggregatedRows(student, savedWordEntries)
  if (!aggregatedRows.length) return { ok: false, error: 'No words to import from class history yet.' }
  const nowIso = new Date().toISOString()
  const seeded = buildSeedEntriesFromRows(aggregatedRows, nowIso)
  saveStudent({
    ...student,
    wordReviewEntries: seeded,
    updatedAt: nowIso,
  })
  return { ok: true, count: seeded.length }
}

/** Copies an explicit word list onto the next / live class as planned vocabulary. */
export function applyPlannedVocabularyToNextClass(
  studentId: string,
  words: string[],
): { ok: true; wordCount: number } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const planned = dedupeTrimmed(words)
  if (!planned.length) return { ok: false, error: 'Add at least one word that needs practice first.' }

  const sessions = sortClassesByDate(
    (student.scheduledClasses ?? [])
      .map((session) => sanitizeClassSession(session))
      .filter((session): session is StudentClassSession => !!session),
  )
  const target = resolveSpotlightClassSession(sessions)
  if (!target) return { ok: false, error: 'No upcoming class to update.' }

  const nowIso = new Date().toISOString()
  const nextSessions = sessions.map((session) =>
    session.id === target.id
      ? { ...session, plannedVocabulary: planned, updatedAt: nowIso }
      : session,
  )
  saveStudent({
    ...student,
    scheduledClasses: nextSessions,
    updatedAt: nowIso,
  })
  return { ok: true, wordCount: planned.length }
}

export function applyWordReviewToNextClass(
  studentId: string,
  savedWordEntries?: unknown[],
): { ok: true; wordCount: number } | { ok: false; error: string } {
  const viewResult = getStudentWordReviewView(studentId, savedWordEntries)
  if ('error' in viewResult) return { ok: false, error: viewResult.error }
  return applyPlannedVocabularyToNextClass(
    studentId,
    viewResult.needsPractice.map((row) => row.word),
  )
}

export function buildStudentClassPrepContext(
  studentId: string,
  classId: string,
  library?: BookLibraryPayload | null,
  bookContext?: BookContextRecord | null,
  options?: BuildStudentClassPrepContextOptions,
): StudentClassPrepContext | { error: string } {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return { error: 'Student not found.' }
  const sessions = getStudentScheduledClasses(studentId)
  const target = sessions.find((session) => session.id === classId)
  if (!target) return { error: 'Class session not found.' }
  const sectionOptions = getStudentSectionOptions(studentId, library ?? null)
  const resolvedSection =
    target.selectedSection ??
    resolveNextSectionForClass(studentId, classId, library ?? null) ??
    sectionOptions[0] ??
    undefined
  const resolvedOption = resolvedSection ? sectionOptions.find((option) => option.id === resolvedSection.id) : undefined
  const heuristicSectionVocabulary = dedupeTrimmed([
    ...target.plannedVocabulary,
    ...target.goals.flatMap((goal) => goal.split(/\s+/)),
    ...target.activities.flatMap((activity) => activity.split(/\s+/)),
  ]).filter((token) => token.length >= 4)
  const sectionVocabulary = dedupeTrimmed([
    ...(options?.partSectionVocabulary ?? []),
    ...heuristicSectionVocabulary,
  ]).slice(0, 12)
  const checkpointIdeas: string[] =
    resolvedOption?.type === 'part' && /vocab|word/i.test(resolvedOption.title)
      ? ['Tap each target word and explain meaning in context.', 'Finish with a quick 4-item retrieval check.']
      : ['Pause halfway for a comprehension check question.', 'End with a short recap and one transfer question.']
  const nowMs = Date.now()
  const recentHistory = sessions
    .filter((session) => session.id !== classId)
    .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime())
    .slice(0, 3)
    .map((session) => ({
      title: session.title,
      status: session.status,
      scheduledFor: session.scheduledFor,
      selectedSectionTitle: session.selectedSection?.title,
      introducedWords: session.introducedWords,
      practicedWords: session.practicedWords,
      reviewedWords: session.reviewedWords,
      learnedWords: session.learnedWords,
      notes: session.teacherNotes,
      sessionNote: sessionNoteForHistory(session),
      dueReviewWords: dueReviewWordsForSession(session, nowMs),
    }))
  const prepSignals = collectClassPrepSignals({
    student,
    resolvedSection: resolvedSection
      ? { bookId: resolvedSection.bookId, unitId: resolvedSection.unitId }
      : undefined,
    sectionOption: resolvedOption,
    savedWordEntries: options?.savedWordEntries,
    namedRecurringIssues: [],
  })
  const aggregatedWordRows = combineAggregatedWordReviewRows(
    prepSignals.vocabSignals,
    student.scheduledClasses ?? [],
  )
  const wordReviewView = buildStudentWordReviewView(
    {
      wordReviewEntries: student.wordReviewEntries,
      wordReviewHidden: student.wordReviewHidden,
    },
    aggregatedWordRows,
  )
  const vocabSignals = resolveVocabSignalsFromWordReview(wordReviewView)
  const hasVocabSignals =
    vocabSignals.strongWords.length > 0 ||
    vocabSignals.needsPracticeWords.length > 0 ||
    vocabSignals.savedNotebookWords.length > 0
  return {
    studentName: student.name,
    classTitle: target.title,
    scheduledFor: target.scheduledFor,
    classDurationMin: target.durationMin,
    plannedVocabulary: target.plannedVocabulary,
    goals: target.goals,
    activities: target.activities,
    selectedSection: resolvedSection,
    sectionContext: resolvedSection
      ? {
          title: resolvedSection.title,
          type: resolvedSection.type,
          pathLabel: resolvedOption?.pathLabel ?? resolvedSection.title,
          startPageHint: resolvedOption?.startPageHint,
          endPageHint: resolvedOption?.endPageHint,
          sectionVocabulary,
          checkpointIdeas,
          contentSummary:
            resolvedOption?.type === 'part'
              ? `Focus on ${resolvedSection.title} as a sub-section in ${resolvedSection.lessonTitle ?? resolvedSection.unitTitle}.`
              : `Focus on ${resolvedSection.title} in ${resolvedSection.unitTitle}.`,
        }
      : undefined,
    bookContext: bookContext
      ? {
          summary: bookContext.summary,
          goals: [...bookContext.goals],
          pacing: [...bookContext.pacing],
          instructionalPriorities: [...bookContext.instructionalPriorities],
          focusAreas: [...bookContext.focusAreas],
          materials: bookContext.materials.map((item) => ({
            type: item.type,
            title: item.title,
            url: item.url,
            notes: item.notes,
            confidence: item.confidence,
          })),
        }
      : undefined,
    studentSnapshot: {
      levelLabel: estimateLevel(getKnownStudentSummaries().find((row) => normalizeStudentKey(row.name) === normalizeStudentKey(student.name))?.totalQuizzes ?? 0),
      motivation: recentHistory.length === 0 ? 'medium' : 'high',
      firstOrEarlyClasses: prepSignals.prepContextFlags.completedClassCount < 3,
    },
    recentHistory,
    readingPosition: prepSignals.readingPosition,
    vocabSignals,
    namedRecurringIssues: prepSignals.namedRecurringIssues,
    prepContextMode: prepSignals.prepContextMode,
    prepContextFlags: {
      ...prepSignals.prepContextFlags,
      hasVocabSignals,
    },
  }
}

export function updateStudentCurriculumAssignments(
  studentId: string,
  next: {
    assignedBookIds: string[]
    assignedUnitRefs: Array<{ bookId: string; unitId: string }>
  },
  library: BookLibraryPayload | null = null,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const prev = students[idx]
  const bookIds = dedupeStrings(next.assignedBookIds)
  const refs = dedupeUnitRefs(next.assignedUnitRefs)
  const merged: StudentRecord = { ...prev, assignedBookIds: bookIds, assignedUnitRefs: refs }
  const optsWithNext = library ? getStudentSectionOptionsForRecord(merged, library) : []
  let curriculumBookStarts = resolveCurriculumBookStarts(prev, library, optsWithNext)
  let curriculumAnchorSectionId = prev.curriculumAnchorSectionId?.trim() || undefined

  if (bookIds.length === 0) {
    curriculumBookStarts = {}
    curriculumAnchorSectionId = undefined
  } else {
    curriculumBookStarts = Object.fromEntries(
      Object.entries(curriculumBookStarts).filter(([bookId, start]) => {
        if (!bookIds.includes(bookId)) return false
        if (!library) return true
        return optsWithNext.some((o) => o.id === start.sectionId)
      }),
    )
    const anchorOk =
      curriculumAnchorSectionId && optsWithNext.some((o) => o.id === curriculumAnchorSectionId)
    if (!anchorOk) {
      curriculumAnchorSectionId = mostRecentCurriculumBookStart(curriculumBookStarts, optsWithNext)?.id
    }
  }

  const nextStarts =
    Object.keys(curriculumBookStarts).length > 0 ? curriculumBookStarts : undefined
  saveStudent({
    ...prev,
    assignedBookIds: bookIds,
    assignedUnitRefs: refs,
    bookAssignmentStatus: pruneBookAssignmentStatus(prev.bookAssignmentStatus, bookIds),
    curriculumAnchorSectionId,
    curriculumBookStarts: nextStarts,
    updatedAt: new Date().toISOString(),
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/**
 * Mark assigned books in class, paused, or finished.
 * Does not change places, starting pages, or class bookmarks.
 */
export function setStudentBookAssignmentStatus(
  studentId: string,
  bookIds: string[],
  status: StudentBookAssignmentStatus,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const prev = students[idx]
  if (!prev) return { ok: false, error: 'Student not found.' }
  const assigned = new Set(dedupeStrings(prev.assignedBookIds ?? []))
  const ids = dedupeStrings(bookIds).filter((id) => assigned.has(id))
  if (!ids.length) return { ok: false, error: 'Book is not assigned.' }
  const next = sanitizeBookAssignmentStatus(prev.bookAssignmentStatus)
  for (const id of ids) {
    if (status === 'in_class') delete next[id]
    else next[id] = status
  }
  saveStudent({
    ...prev,
    bookAssignmentStatus: Object.keys(next).length > 0 ? next : undefined,
    updatedAt: new Date().toISOString(),
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/** Live class if any, else soonest planned/prepared session. */
export function getSpotlightClassSessionId(studentId: string): string | null {
  const sessions = getStudentScheduledClasses(studentId)
  const live = sessions.find((s) => s.status === 'in_progress')
  if (live) return live.id
  const next = [...sessions]
    .filter((s) => s.status === 'planned' || s.status === 'prepared')
    .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())[0]
  return next?.id ?? null
}

/** Point the spotlight class at this lesson piece (Books ↔ Next class sync). */
export function syncSpotlightClassSectionFromBookStart(
  studentId: string,
  section: StudentBookSectionRef | StudentSectionOption,
): { ok: true } | { ok: false; error: string } {
  const classId = getSpotlightClassSessionId(studentId)
  if (!classId) return { ok: true }
  const ref =
    'pathLabel' in section && typeof (section as StudentSectionOption).pathLabel === 'string'
      ? toStudentBookSectionRef(section as StudentSectionOption)
      : (section as StudentBookSectionRef)
  const result = updateStudentClassSelectedSection(studentId, classId, ref)
  if (result.ok) notifyStudentLocalDataChanged(studentId)
  return result
}

/**
 * Set or clear the teacher starting place for one book.
 * Does not overwrite starts on other books. Pass `sectionId: null` to clear that book only.
 * Setting a start also updates the spotlight class “what we’re teaching” to match.
 */
export function updateStudentCurriculumBookStart(
  studentId: string,
  input: {
    bookId: string
    sectionId: string | null
    /** Mapped / printed page; defaults to the section’s start hint when omitted. */
    mappedPage?: number | null
    /**
     * Exact PDF page to store in `bookPlaces` (Books tab grid pick).
     * When omitted, derived from `mappedPage` via page alignment.
     */
    pdfPage?: number | null
    /** When false, skip spotlight class sync (Next class already wrote the section). Default true. */
    syncSpotlight?: boolean
  },
  library: BookLibraryPayload | null,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const prev = students[idx]
  const bookId = input.bookId.trim()
  if (!bookId) return { ok: false, error: 'Book is required.' }

  const options = library?.books?.length ? getStudentSectionOptions(studentId, library) : []
  let curriculumBookStarts = resolveCurriculumBookStarts(prev, library, options)

  const trimmedSection = input.sectionId?.trim() ?? ''
  if (!trimmedSection) {
    const { [bookId]: _removed, ...rest } = curriculumBookStarts
    curriculumBookStarts = rest
    const nextAnchor = mostRecentCurriculumBookStart(curriculumBookStarts, options)?.id
    saveStudent({
      ...prev,
      curriculumBookStarts: Object.keys(curriculumBookStarts).length > 0 ? curriculumBookStarts : undefined,
      curriculumAnchorSectionId: nextAnchor,
      updatedAt: new Date().toISOString(),
    })
    notifyStudentLocalDataChanged(studentId)
    return { ok: true }
  }

  if (!library?.books?.length) {
    return { ok: false, error: 'Load the book library before setting a reading place.' }
  }
  const section = options.find((o) => o.id === trimmedSection)
  if (!section || section.bookId !== bookId) {
    return { ok: false, error: 'That lesson piece is not available for this student’s current assignments.' }
  }
  const mappedFromInput =
    typeof input.mappedPage === 'number' && Number.isFinite(input.mappedPage) && input.mappedPage >= 1
      ? Math.floor(input.mappedPage)
      : null
  const mappedFromSection =
    typeof section.startPageHint === 'number' && section.startPageHint >= 1
      ? Math.floor(section.startPageHint)
      : null
  const previousMapped =
    typeof curriculumBookStarts[bookId]?.mappedPage === 'number' &&
    curriculumBookStarts[bookId]!.mappedPage >= 1
      ? Math.floor(curriculumBookStarts[bookId]!.mappedPage)
      : null
  // Prefer explicit page → section hint → keep prior start for this book → 1 last resort.
  const mappedPage = mappedFromInput ?? mappedFromSection ?? previousMapped ?? 1
  const nowIso = new Date().toISOString()
  const nextStart = {
    sectionId: section.id,
    unitId: section.unitId,
    mappedPage,
    updatedAt: nowIso,
  }
  curriculumBookStarts = {
    ...curriculumBookStarts,
    [bookId]: nextStart,
  }
  const explicitPdf =
    typeof input.pdfPage === 'number' && Number.isFinite(input.pdfPage) && input.pdfPage >= 1
      ? Math.max(1, Math.floor(input.pdfPage))
      : null
  const placePdf =
    explicitPdf ?? pdfPageFromCurriculumBookStart(nextStart, bookId, library, null) ?? mappedPage
  saveStudent({
    ...prev,
    curriculumBookStarts,
    curriculumAnchorSectionId: section.id,
    bookPlaces: {
      ...sanitizeStudentBookPlaces(prev.bookPlaces),
      [bookId]: { unitId: section.unitId, pdfPage: placePdf, updatedAt: nowIso },
    },
    lastTaughtBookId: bookId,
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  if (input.syncSpotlight !== false) {
    syncSpotlightClassSectionFromBookStart(studentId, section)
  }
  return { ok: true }
}

/**
 * Pin where the next class / Prepare open lands from the current PDF page.
 * Writes `bookPlaces` (and curriculum start + spotlight when a lesson piece matches).
 * Also revises the newest completed class `bookmarkAtEnd` when one exists, so Last-time
 * lines stay aligned with the resume point.
 */
export function setStudentNextClassStartAtPdfPage(
  studentId: string,
  input: { bookId: string; unitId: string; pdfPage: number },
  library: BookLibraryPayload | null,
): { ok: true; mappedPage: number | null } | { ok: false; error: string } {
  const bookId = input.bookId.trim()
  const unitId = input.unitId.trim()
  const pdfPage = Math.floor(Number(input.pdfPage))
  if (!bookId || !unitId || !Number.isFinite(pdfPage) || pdfPage < 1) {
    return { ok: false, error: 'Open a book page first.' }
  }
  if (!library?.books?.length) {
    return { ok: false, error: 'Load the book library before setting a reading place.' }
  }
  const book = library.books.find((b) => b.id === bookId) ?? null
  const unit = book?.units.find((u) => u.id === unitId) ?? null
  if (!book || !unit) {
    return { ok: false, error: 'That book or unit is not in the library.' }
  }

  const section =
    resolveStudentSectionAtPdfPage(studentId, library, bookId, unitId, pdfPage) ??
    getStudentSectionOptions(studentId, library).find((o) => o.bookId === bookId && o.unitId === unitId) ??
    null

  const mappedLabel = mapPdfPageToDisplayLabel(pdfPage, book, unit, null, 'mapped')
  const mappedFromLabel = (() => {
    const n = Number(mappedLabel)
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null
  })()
  const mappedPage =
    mappedFromLabel ??
    (typeof section?.startPageHint === 'number' && section.startPageHint >= 1
      ? Math.floor(section.startPageHint)
      : null)

  if (section) {
    const result = updateStudentCurriculumBookStart(
      studentId,
      {
        bookId,
        sectionId: section.id,
        mappedPage: mappedPage ?? undefined,
        pdfPage,
      },
      library,
    )
    if (!result.ok) return result
  } else {
    saveStudentBookPlace(studentId, { bookId, unitId, pdfPage })
    notifyStudentLocalDataChanged(studentId)
  }

  reviseLatestCompletedClassBookmarkAtEnd(studentId, { bookId, unitId, pdfPage })
  return { ok: true, mappedPage }
}

/** Align the newest completed class bookmark with an explicit next-start pin. */
function reviseLatestCompletedClassBookmarkAtEnd(
  studentId: string,
  bookmark: { bookId: string; unitId: string; pdfPage: number },
): void {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return
  const prev = students[idx]!
  const sessions = prev.scheduledClasses ?? []
  let bestIndex = -1
  let bestMs = Number.NEGATIVE_INFINITY
  for (let i = 0; i < sessions.length; i++) {
    const session = sessions[i]!
    if (session.status !== 'completed') continue
    const ms = Date.parse(session.classEndedAt ?? session.updatedAt ?? '')
    if (!Number.isFinite(ms) || ms < bestMs) continue
    bestMs = ms
    bestIndex = i
  }
  if (bestIndex < 0) return
  const sanitized = sanitizeBookmarkAtEnd({
    bookId: bookmark.bookId,
    unitId: bookmark.unitId,
    pdfPage: bookmark.pdfPage,
  })
  if (!sanitized) return
  const current = sessions[bestIndex]!.bookmarkAtEnd
  if (
    current &&
    current.bookId === sanitized.bookId &&
    current.pdfPage === sanitized.pdfPage &&
    (current.unitId?.trim() || '') === (sanitized.unitId?.trim() || '')
  ) {
    return
  }
  const nowIso = new Date().toISOString()
  const nextSessions = sessions.map((session, i) =>
    i === bestIndex ? { ...session, bookmarkAtEnd: sanitized, updatedAt: nowIso } : session,
  )
  saveStudent({
    ...prev,
    scheduledClasses: nextSessions,
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
}

/** @deprecated Use `updateStudentCurriculumBookStart` (per book). */
export function updateStudentCurriculumReadingAnchor(
  studentId: string,
  sectionId: string | null,
  library: BookLibraryPayload | null,
): { ok: true } | { ok: false; error: string } {
  const trimmed = sectionId?.trim() ?? ''
  if (!trimmed) {
    const students = getStudents()
    const prev = students.find((s) => s.id === studentId)
    if (!prev) return { ok: false, error: 'Student not found.' }
    const options = library?.books?.length ? getStudentSectionOptions(studentId, library) : []
    const starts = resolveCurriculumBookStarts(prev, library, options)
    const legacyBookId =
      options.find((o) => o.id === prev.curriculumAnchorSectionId?.trim())?.bookId ??
      Object.keys(starts)[0]
    if (!legacyBookId) {
      saveStudent({
        ...prev,
        curriculumAnchorSectionId: undefined,
        curriculumBookStarts: undefined,
        updatedAt: new Date().toISOString(),
      })
      notifyStudentLocalDataChanged(studentId)
      return { ok: true }
    }
    return updateStudentCurriculumBookStart(studentId, { bookId: legacyBookId, sectionId: null }, library)
  }
  if (!library?.books?.length) {
    return { ok: false, error: 'Load the book library before setting a reading anchor.' }
  }
  const options = getStudentSectionOptions(studentId, library)
  const section = options.find((o) => o.id === trimmed)
  if (!section) {
    return { ok: false, error: 'That lesson piece is not available for this student’s current assignments.' }
  }
  return updateStudentCurriculumBookStart(
    studentId,
    {
      bookId: section.bookId,
      sectionId: section.id,
      mappedPage: section.startPageHint ?? 1,
    },
    library,
  )
}

export function getStudentCurriculumBookStart(
  studentId: string,
  bookId: string,
  library: BookLibraryPayload | null = null,
): StudentCurriculumBookStart | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return null
  const options = library?.books?.length ? getStudentSectionOptions(studentId, library) : []
  const starts = resolveCurriculumBookStarts(student, library, options)
  return starts[bookId.trim()] ?? null
}

export function appendStudentCurriculumSession(
  studentId: string,
  session: StudentCurriculumSessionInput,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const prev = students[idx]
  const nowIso = new Date().toISOString()
  const item = {
    id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    bookId: session.bookId.trim(),
    unitId: session.unitId.trim(),
    page: Math.max(1, Math.floor(session.page || 1)),
    openedAt: session.openedAt ?? nowIso,
    closedAt: session.closedAt,
  }
  if (!item.bookId || !item.unitId) return { ok: false, error: 'Invalid curriculum session.' }
  const history = [item, ...(prev.curriculumHistory ?? [])].slice(0, 500)
  saveStudent({
    ...prev,
    curriculumHistory: history,
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function upsertStudentClassSession(
  studentId: string,
  input: StudentClassSessionInput,
): { ok: true; session: StudentClassSession } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const title = input.title.trim()
  if (!title) return { ok: false, error: 'Class title is required.' }
  const whenIso = input.scheduledFor.trim()
  if (!whenIso) return { ok: false, error: 'Class date/time is required.' }
  const nowIso = new Date().toISOString()
  const sessionId = `class-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const chargeUsdCents = sanitizeClassChargeUsdCents(input.chargeUsdCents)
  const session: StudentClassSession = {
    id: sessionId,
    title,
    scheduledFor: whenIso,
    durationMin: Math.max(15, Math.min(240, Math.floor(input.durationMin || 45))),
    status: normalizeClassStatus(input.status),
    ...(chargeUsdCents !== undefined ? { chargeUsdCents } : {}),
    ...(input.demo === true ? { demo: true } : {}),
    goals: dedupeTrimmed(input.goals ?? []),
    activities: dedupeTrimmed(input.activities ?? []),
    plannedVocabulary: dedupeTrimmed(input.plannedVocabulary ?? []),
    introducedWords: [],
    practicedWords: [],
    reviewedWords: [],
    learnedWords: [],
    vocabularyReviewPlan: [],
    practiceItems: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  const nextSessions = sortClassesByDate([...(student.scheduledClasses ?? []), session])
  const settled = settlePlanCarryOver({
    sessions: nextSessions,
    pending: student.pendingPlanCarryOver,
  })
  const placed = placedHomeworkReviews(student.id, settled.sessions, settled.pending, student.homeworkReviewQueue)
  const savedSession = placed.sessions.find((row) => row.id === sessionId) ?? session
  const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)
  saveStudent({
    ...queued,
    scheduledClasses: placed.sessions,
    pendingPlanCarryOver: placed.pending,
    updatedAt: nowIso,
  })
  return { ok: true, session: savedSession }
}

/** Ends any other live class for this student so a new one can start (e.g. forgot to tap End on the map). */
function endOtherInProgressClassSessions(
  studentId: string,
  exceptClassId: string,
): { ok: true } | { ok: false; error: string } {
  const student = getStudents().find((s) => s.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }
  const others = (student.scheduledClasses ?? []).filter(
    (session) => session.id !== exceptClassId && session.status === 'in_progress',
  )
  for (const session of others) {
    const ended = endStudentClassSession(studentId, session.id)
    if (!ended.ok) return ended
  }
  return { ok: true }
}

const BOOK_OVERLAY_CLASS_STATUSES: ReadonlySet<StudentClassStatus> = new Set([
  'planned',
  'prepared',
  'in_progress',
])

/** Planned, prepared, or live — book + lesson board bind to this class session. */
export function isBookOverlayClassSessionStatus(status: StudentClassStatus): boolean {
  return BOOK_OVERLAY_CLASS_STATUSES.has(status)
}

/**
 * Class session id for book/board storage.
 * When the URL names a session, use it only if status is planned/prepared/live (not completed/cancelled).
 * With no URL session, fall back to any live class (map opened without class context).
 */
export function resolveBookOverlayClassSessionId(args: {
  urlClassSessionId: string | null | undefined
  sessions: readonly { id: string; status: StudentClassStatus }[] | null | undefined
}): string | null {
  const urlId = args.urlClassSessionId?.trim() || null
  const sessions = args.sessions ?? []
  if (urlId) {
    const match = sessions.find((s) => s.id === urlId)
    if (!match) return null
    return isBookOverlayClassSessionStatus(match.status) ? match.id : null
  }
  return sessions.find((s) => s.status === 'in_progress')?.id ?? null
}

export interface BuildStudentMapReaderHrefArgs {
  studentId: string
  bookId?: string | null
  unitId?: string | null
  classSessionId?: string | null
  /** When true (default), map opens the teaching reader once pages are ready. */
  openBook?: boolean
}

/** Fullscreen map teaching reader — use for “Open book”, not the Books library page. */
export function buildStudentMapReaderHref({
  studentId,
  bookId,
  unitId,
  classSessionId,
  openBook = true,
}: BuildStudentMapReaderHrefArgs): string {
  const params = new URLSearchParams()
  const sessionId = classSessionId?.trim()
  if (sessionId) params.set('classSession', sessionId)
  if (openBook) params.set('openBook', '1')
  const bid = bookId?.trim()
  const uid = unitId?.trim()
  if (bid) params.set('book', bid)
  if (uid) params.set('unit', uid)
  const qs = params.toString()
  return `/students/${encodeURIComponent(studentId)}/map${qs ? `?${qs}` : ''}`
}

/**
 * Fullscreen map for a class session. Prep auto-opens the book in the map client
 * (session still planned/prepared). Live Enter uses the same href with the clock on.
 */
export function buildPrepareLessonMapHref(
  studentId: string,
  classSessionId: string,
  library?: BookLibraryPayload | null,
): string {
  const resolved = resolveClassTeachingBookUnit(studentId, classSessionId, library ?? null)
  return buildStudentMapReaderHref({
    studentId,
    classSessionId,
    openBook: false,
    bookId: resolved?.bookId,
    unitId: resolved?.unitId,
  })
}

/** Prep map with reading-checks side panel open (`?checksPrep=1`). */
export function buildReadingChecksPrepHref(
  studentId: string,
  classSessionId: string,
  library?: BookLibraryPayload | null,
): string {
  const base = buildPrepareLessonMapHref(studentId, classSessionId, library)
  return base.includes('?') ? `${base}&checksPrep=1` : `${base}?checksPrep=1`
}

/** Marks a class as live teaching: `in_progress` + `classStartedAt`. */
export function startStudentClassSession(
  studentId: string,
  classId: string,
): { ok: true } | { ok: false; error: string } {
  const endedOthers = endOtherInProgressClassSessions(studentId, classId)
  if (!endedOthers.ok) return endedOthers

  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const sessions = student.scheduledClasses ?? []
  const target = sessions.find((s) => s.id === classId)
  if (!target) return { ok: false, error: 'Class session not found.' }
  if (target.status === 'completed' || target.status === 'cancelled' || target.status === 'missed') {
    return { ok: false, error: 'This class cannot be started.' }
  }
  if (target.status === 'in_progress') {
    return { ok: true }
  }
  const nowIso = new Date().toISOString()
  const nextSessions = sessions.map((session) =>
    session.id === classId
      ? {
          ...session,
          status: 'in_progress' as const,
          classStartedAt: nowIso,
          extendedMinutesTotal: undefined,
          updatedAt: nowIso,
        }
      : session,
  )
  const sanitized = nextSessions
    .map((session) => sanitizeClassSession(session))
    .filter((session): session is StudentClassSession => !!session)
  saveStudent({
    ...student,
    scheduledClasses: sortClassesByDate(sanitized),
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/**
 * Add overtime minutes while live. Cap is +15 past the original scheduled end.
 */
export function extendStudentClassSession(
  studentId: string,
  classId: string,
  addMinutes: number,
): { ok: true; extendedMinutesTotal: number } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const sessions = student.scheduledClasses ?? []
  const target = sessions.find((s) => s.id === classId)
  if (!target) return { ok: false, error: 'Class session not found.' }
  if (target.status !== 'in_progress') {
    return { ok: false, error: 'Only a live class can be extended.' }
  }
  const current = sanitizeExtendedMinutesTotal(target.extendedMinutesTotal) ?? 0
  if (!canExtendClassBy(current, addMinutes)) {
    return { ok: false, error: 'That would go past the +15 minute overtime cap.' }
  }
  const nextTotal = sanitizeExtendedMinutesTotal(current + Math.floor(addMinutes))
  if (nextTotal == null) {
    return { ok: false, error: 'Invalid extend amount.' }
  }
  const nowIso = new Date().toISOString()
  const nextSessions = sessions.map((session) =>
    session.id === classId
      ? {
          ...session,
          extendedMinutesTotal: nextTotal,
          updatedAt: nowIso,
        }
      : session,
  )
  const sanitized = nextSessions
    .map((session) => sanitizeClassSession(session))
    .filter((session): session is StudentClassSession => !!session)
  saveStudent({
    ...student,
    scheduledClasses: sortClassesByDate(sanitized),
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, extendedMinutesTotal: nextTotal }
}

/** Any live class across active students (app-wide one-live rule). */
export function findAppWideLiveClass(): TodaysClassSessionRow | null {
  for (const row of getActiveStudents()) {
    const live = (row.scheduledClasses ?? []).find((session) => session.status === 'in_progress')
    if (!live) continue
    const session = sanitizeClassSession(live)
    if (!session) continue
    return {
      studentId: row.id,
      studentName: row.name.trim() || 'Student',
      session,
    }
  }
  return null
}

export type SoftAutoStartReconcileResult = {
  started: TodaysClassSessionRow | null
  blocked: Array<TodaysClassSessionRow & { blockedByStudentName: string }>
}

/**
 * Soft auto-start while the app is open: planned/prepared whose start ≤ now and
 * still inside end+grace become live. At most one live app-wide; conflicts stay planned.
 * Idempotent. Does not navigate or write bookmarks.
 */
export function reconcileSoftClassAutoStart(
  nowMs: number = Date.now(),
): SoftAutoStartReconcileResult {
  const candidates = getTodaysClassSessionsForTeacher(new Date(nowMs))
    .filter((row) => isSessionEligibleForSoftAutoStart(row.session, nowMs))
    .sort(
      (a, b) =>
        new Date(a.session.scheduledFor).getTime() - new Date(b.session.scheduledFor).getTime(),
    )

  if (candidates.length === 0) {
    return { started: null, blocked: [] }
  }

  const live = findAppWideLiveClass()
  if (live) {
    return {
      started: null,
      blocked: candidates.map((row) => ({
        ...row,
        blockedByStudentName: live.studentName,
      })),
    }
  }

  const [first, ...rest] = candidates
  const started = startStudentClassSession(first.studentId, first.session.id)
  if (!started.ok) {
    return { started: null, blocked: [] }
  }

  const refreshed = getStudentScheduledClasses(first.studentId).find((s) => s.id === first.session.id)
  const startedRow: TodaysClassSessionRow = {
    studentId: first.studentId,
    studentName: first.studentName,
    session: refreshed ?? { ...first.session, status: 'in_progress' },
  }

  const blocked =
    rest.length > 0
      ? rest.map((row) => ({
          ...row,
          blockedByStudentName: first.studentName,
        }))
      : []

  return { started: startedRow, blocked }
}

/**
 * Bookmark for end class / hard auto-end: prefer the last page actually viewed in the reader,
 * then the planned start, then section page hints. Avoid inventing page 1 when a better signal exists.
 * With several assigned books and no pinned section, use the newest reader page rather than book list order.
 */
export function resolveClassEndBookmark(
  studentId: string,
  session: {
    selectedSection?: StudentBookSectionRef | null
  },
  assignedBookIds?: string[],
): { bookId: string; pdfPage: number; unitId?: string } | undefined {
  const student = getStudents().find((row) => row.id === studentId)
  const books =
    assignedBookIds && assignedBookIds.length > 0
      ? assignedBookIds
      : (student?.assignedBookIds ?? [])
  const places = sanitizeStudentBookPlaces(student?.bookPlaces)
  const taughtId = student?.lastTaughtBookId?.trim() || ''
  const taughtPlace = taughtId && books.includes(taughtId) ? places[taughtId] : undefined
  if (taughtPlace) {
    return { bookId: taughtId, pdfPage: taughtPlace.pdfPage, unitId: taughtPlace.unitId }
  }

  const section = session.selectedSection ?? undefined
  const sectionBookId = section?.bookId?.trim() || ''

  if (!sectionBookId) {
    const latestAcross = getLatestSavedUnitPageForBooks(books)
    if (latestAcross) {
      return {
        bookId: latestAcross.bookId,
        pdfPage: latestAcross.page,
        unitId: latestAcross.unitId,
      }
    }
  }

  const bookId = (sectionBookId || books[0] || '').trim()
  if (!bookId) return undefined

  let unitId = section?.unitId?.trim() || undefined
  if (!unitId) {
    const start = getStudentCurriculumBookStart(studentId, bookId, null)
    unitId = start?.unitId?.trim() || undefined
  }
  if (!unitId) {
    const ref = student?.assignedUnitRefs?.find((r) => r.bookId === bookId)
    unitId = ref?.unitId?.trim() || undefined
  }

  if (unitId) {
    const saved = peekSavedUnitPage(bookId, unitId)
    if (saved != null) {
      return { bookId, pdfPage: saved, unitId }
    }
  }

  const latestForBook = getLatestSavedUnitPageForBook(bookId)
  if (latestForBook) {
    return {
      bookId,
      pdfPage: latestForBook.page,
      unitId: latestForBook.unitId,
    }
  }

  const bookStart = getStudentCurriculumBookStart(studentId, bookId, null)
  if (bookStart && bookStart.mappedPage >= 1) {
    return {
      bookId,
      pdfPage: Math.max(1, Math.floor(bookStart.mappedPage)),
      unitId: unitId ?? bookStart.unitId,
    }
  }

  const hint = section?.endPageHint ?? section?.startPageHint
  if (typeof hint === 'number' && Number.isFinite(hint) && hint >= 1) {
    const pdfPage = Math.floor(hint)
    return unitId ? { bookId, pdfPage, unitId } : { bookId, pdfPage }
  }

  return unitId ? { bookId, pdfPage: 1, unitId } : { bookId, pdfPage: 1 }
}

/** @deprecated Prefer {@link resolveClassEndBookmark}. */
export function resolveHardAutoEndBookmark(
  studentId: string,
  session: StudentClassSession,
): { bookId: string; pdfPage: number; unitId?: string } | undefined {
  return resolveClassEndBookmark(studentId, session)
}

/**
 * Complete a live class because grace expired (Phase 4).
 * Idempotent if already completed. No recap prompt — soft “add note later” stays available on Past.
 */
export function hardAutoEndStudentClassSession(
  studentId: string,
  classId: string,
  input?: { readingCheckWrapLine?: string },
): { ok: true; alreadyEnded: boolean; studentName: string } | { ok: false; error: string } {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }
  const studentName = student.name.trim() || 'Student'
  const session = (student.scheduledClasses ?? []).find((row) => row.id === classId)
  if (!session) return { ok: false, error: 'Class session not found.' }

  if (session.status === 'completed') {
    return { ok: true, alreadyEnded: true, studentName }
  }
  if (session.status !== 'in_progress') {
    return { ok: false, error: 'This class is not in progress.' }
  }

  flushPendingUnitPageSave()
  const bookmark = resolveClassEndBookmark(studentId, session)
  const ended = endStudentClassSession(studentId, classId, {
    ...(bookmark ? { bookmarkAtEnd: bookmark } : {}),
    ...(input?.readingCheckWrapLine ? { readingCheckWrapLine: input.readingCheckWrapLine } : {}),
  })
  if (!ended.ok) return ended
  return { ok: true, alreadyEnded: false, studentName }
}

export type HardAutoEndReconcileResult = {
  ended: Array<{ studentId: string; studentName: string; sessionId: string; alreadyEnded: boolean }>
}

/**
 * Hard auto-end while the app is open: any live class past end+grace is completed.
 * Run before soft auto-start so a freed slot can start. Idempotent.
 */
export function reconcileHardClassAutoEnd(nowMs: number = Date.now()): HardAutoEndReconcileResult {
  const ended: HardAutoEndReconcileResult['ended'] = []

  for (const row of getActiveStudents()) {
    const liveSessions = (row.scheduledClasses ?? []).filter((session) => session.status === 'in_progress')
    for (const raw of liveSessions) {
      const session = sanitizeClassSession(raw)
      if (!session) continue
      if (!isSessionDueForHardAutoEnd(session, nowMs)) continue
      const result = hardAutoEndStudentClassSession(row.id, session.id)
      if (!result.ok) continue
      ended.push({
        studentId: row.id,
        studentName: result.studentName,
        sessionId: session.id,
        alreadyEnded: result.alreadyEnded,
      })
    }
  }

  return { ended }
}

/**
 * Mark overdue planned/prepared sessions as missed (never taught past end+grace).
 */
export function reconcileMissedClassSessions(nowMs: number = Date.now()): {
  missed: Array<{ studentId: string; studentName: string; sessionId: string }>
} {
  const missed: Array<{ studentId: string; studentName: string; sessionId: string }> = []
  const nowIso = new Date(nowMs).toISOString()

  for (const row of getActiveStudents()) {
    const scheduled = row.scheduledClasses ?? []
    const sanitizedSessions = scheduled
      .map((raw) => sanitizeClassSession(raw))
      .filter((session): session is StudentClassSession => !!session)
    const closingIds = new Set(
      sanitizedSessions.filter((session) => isSessionDueForMissed(session, nowMs)).map((session) => session.id),
    )
    if (closingIds.size === 0) continue
    let pendingPlanCarryOver = row.pendingPlanCarryOver
    const nextSessions = scheduled.map((raw) => {
      const session = sanitizeClassSession(raw)
      if (!session) return raw
      if (!closingIds.has(session.id)) return session
      const reclaimed = reclaimUnfinishedCarriedPlanItems({
        session,
        sessions: sanitizedSessions,
        pending: pendingPlanCarryOver,
        closingSessionIds: closingIds,
      })
      pendingPlanCarryOver = reclaimed.pending
      missed.push({
        studentId: row.id,
        studentName: row.name.trim() || 'Student',
        sessionId: session.id,
      })
      return {
        ...reclaimed.session,
        status: 'missed' as const,
        classStartedAt: undefined,
        updatedAt: nowIso,
      }
    })
    const sanitized = sortClassesByDate(
      nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
    )
    const placed = placedHomeworkReviews(row.id, sanitized, pendingPlanCarryOver, row.homeworkReviewQueue)
    const queued = applyHomeworkReviewQueue(row, placed.homeworkReviewQueue)
    saveStudent({
      ...queued,
      scheduledClasses: placed.sessions,
      pendingPlanCarryOver: placed.pending,
      updatedAt: nowIso,
    })
    notifyStudentLocalDataChanged(row.id)
  }

  return { missed }
}

/**
 * Mark a missed class as taught anyway → completed (optional short note).
 */
export function markMissedClassTaughtAnyway(
  studentId: string,
  classId: string,
  note?: string,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const sessions = student.scheduledClasses ?? []
  const target = sessions.find((s) => s.id === classId)
  if (!target) return { ok: false, error: 'Class session not found.' }
  if (target.status !== 'missed') {
    return { ok: false, error: 'Only a no-show class can be marked taught.' }
  }
  const nowIso = new Date().toISOString()
  const classEndNote = sanitizeClassEndNote(note)
  const nextSessions = sessions.map((session) =>
    session.id === classId
      ? {
          ...session,
          status: 'completed' as const,
          classEndedAt: nowIso,
          classEndNote,
          updatedAt: nowIso,
        }
      : session,
  )
  const sanitized = sortClassesByDate(
    nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
  )
  saveStudent({ ...student, scheduledClasses: sanitized, updatedAt: nowIso })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/**
 * Completed with a start still in the future is invalid (old drag bug kept status).
 * Reopen as planned/prepared so the class can be taught.
 */
export function isCompletedClassScheduledInFuture(
  session: { status: string; scheduledFor: string },
  nowMs: number = Date.now(),
): boolean {
  if (session.status !== 'completed') return false
  const startMs = new Date(session.scheduledFor).getTime()
  return Number.isFinite(startMs) && startMs > nowMs
}

export function reconcileFutureCompletedClassSessions(nowMs: number = Date.now()): {
  reopened: Array<{ studentId: string; studentName: string; sessionId: string }>
} {
  const reopened: Array<{ studentId: string; studentName: string; sessionId: string }> = []
  const nowIso = new Date(nowMs).toISOString()

  for (const row of getActiveStudents()) {
    let changed = false
    const nextSessions = (row.scheduledClasses ?? []).map((raw) => {
      const session = sanitizeClassSession(raw)
      if (!session) return raw
      if (!isCompletedClassScheduledInFuture(session, nowMs)) return session
      changed = true
      reopened.push({
        studentId: row.id,
        studentName: row.name.trim() || 'Student',
        sessionId: session.id,
      })
      return {
        ...session,
        status: statusAfterLeavingLive(session),
        classStartedAt: undefined,
        classEndedAt: undefined,
        extendedMinutesTotal: undefined,
        classEndNote: undefined,
        updatedAt: nowIso,
      }
    })

    if (!changed) continue
    const sanitized = sortClassesByDate(
      nextSessions.map((s) => sanitizeClassSession(s)).filter((s): s is StudentClassSession => !!s),
    )
    saveStudent({ ...row, scheduledClasses: sanitized, updatedAt: nowIso })
    notifyStudentLocalDataChanged(row.id)
  }

  return { reopened }
}

/** Reopen one bogus future-completed class as planned/prepared. */
export function reopenFutureCompletedClassSession(
  studentId: string,
  sessionId: string,
  nowMs: number = Date.now(),
): { ok: true; status: 'planned' | 'prepared' } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const session = (student.scheduledClasses ?? []).find((row) => row.id === sessionId)
  if (!session) return { ok: false, error: 'Class session not found.' }
  if (!isCompletedClassScheduledInFuture(session, nowMs)) {
    return { ok: false, error: 'Only a completed class still in the future can be reopened.' }
  }

  const nowIso = new Date(nowMs).toISOString()
  const nextStatus = statusAfterLeavingLive(session)
  const nextSessions = sortClassesByDate(
    (student.scheduledClasses ?? [])
      .map((row) =>
        row.id === sessionId
          ? {
              ...row,
              status: nextStatus,
              classStartedAt: undefined,
              classEndedAt: undefined,
              extendedMinutesTotal: undefined,
              classEndNote: undefined,
              updatedAt: nowIso,
            }
          : row,
      )
      .map((row) => sanitizeClassSession(row))
      .filter((row): row is StudentClassSession => !!row),
  )
  saveStudent({ ...student, scheduledClasses: nextSessions, updatedAt: nowIso })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, status: nextStatus }
}

export type ClassScheduleCatchUpResult = {
  autoEnded: HardAutoEndReconcileResult['ended']
  missed: Array<{ studentId: string; studentName: string; sessionId: string }>
  reopened: Array<{ studentId: string; studentName: string; sessionId: string }>
  started: SoftAutoStartReconcileResult
}

/**
 * On app open / tick: heal future-completed → auto-end overdue live →
 * mark no-shows missed → soft auto-start in-window.
 */
export function reconcileClassScheduleCatchUp(nowMs: number = Date.now()): ClassScheduleCatchUpResult {
  const reopenedResult = reconcileFutureCompletedClassSessions(nowMs)
  const autoEnded = reconcileHardClassAutoEnd(nowMs)
  const missedResult = reconcileMissedClassSessions(nowMs)
  const started = reconcileSoftClassAutoStart(nowMs)
  return {
    autoEnded: autoEnded.ended,
    missed: missedResult.missed,
    reopened: reopenedResult.reopened,
    started,
  }
}

export type EndStudentClassSessionInput = {
  classEndNote?: string
  /** Longer log: what you did this call, pages, plan for next time (optional). */
  sessionNote?: string
  bookmarkAtEnd?: { bookId: string; pdfPage: number; unitId?: string }
  /** Auto reading-check wrap line for teacher glance / past classes. */
  readingCheckWrapLine?: string
  /**
   * True only after the teacher saved the end-of-class plan review and is finishing the class.
   * Hard auto-end and other completions omit this.
   */
  planReviewCompleted?: boolean
  /**
   * Set only when the teacher finishes from the END CLASS dialog.
   * Hard auto-end omits this. Absence stays "not recorded".
   */
  homeworkOutcome?: HomeworkOutcome
  /**
   * Lasting policy, only when the teacher changed it.
   * Omit to leave a missing policy missing.
   */
  homeworkPolicy?: HomeworkPolicy
}

/** Prefer bookmark unit; else first assigned unit ref for that book (reader needs a unit id). */
function resolveCurriculumUnitIdForBookmark(
  student: StudentRecord,
  bookmark: { bookId: string; unitId?: string },
): string | null {
  const fromBookmark = bookmark.unitId?.trim()
  if (fromBookmark) return fromBookmark
  const match = student.assignedUnitRefs?.find((r) => r.bookId === bookmark.bookId)
  return match?.unitId?.trim() ?? null
}

/**
 * Save teacher-confirmed plan outcomes on the live session.
 * Leaves the session `in_progress`. Does not write content progress.
 */
export function saveClassPlanItemOutcomes(
  studentId: string,
  sessionId: string,
  outcomes: readonly EndOfClassPlanOutcome[],
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((row) => row.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const sessions = student.scheduledClasses ?? []
  const target = sessions.find((session) => session.id === sessionId)
  if (!target) return { ok: false, error: 'Class session not found.' }
  if (target.status !== 'in_progress') {
    return { ok: false, error: 'This class is not in progress.' }
  }

  const current = resolveSessionPlanFields({
    planItems: target.planItems,
    prepTimeBlocks: target.prepTimeBlocks,
  })
  const applied = applyPlanItemOutcomes(current.planItems ?? [], outcomes)
  if (!applied.ok) return applied

  const nowIso = new Date().toISOString()
  const planItems = applied.items.length > 0 ? applied.items : undefined
  const prepTimeBlocks = projectPlanItemsToPrepTimeBlocks(applied.items)
  const sanitizedTarget = sanitizeClassSession({
    ...target,
    planItems,
    prepTimeBlocks: prepTimeBlocks?.length ? prepTimeBlocks : undefined,
    status: target.status,
    updatedAt: nowIso,
  })
  if (!sanitizedTarget || sanitizedTarget.status !== 'in_progress') {
    return { ok: false, error: 'Could not save the class plan.' }
  }

  const nextSessions = sessions.map((session) => (session.id === sessionId ? sanitizedTarget : session))
  try {
    saveStudent({
      ...student,
      scheduledClasses: nextSessions,
      updatedAt: nowIso,
    })
  } catch (error) {
    const message = error instanceof Error && error.message.trim() ? error.message : 'Could not save the class plan.'
    return { ok: false, error: message }
  }
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/** Ends live teaching: `completed` + `classEndedAt`, optional recap note and bookmark. */
export function endStudentClassSession(
  studentId: string,
  classId: string,
  input?: EndStudentClassSessionInput,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const sessions = student.scheduledClasses ?? []
  const target = sessions.find((s) => s.id === classId)
  if (!target) return { ok: false, error: 'Class session not found.' }
  if (target.status !== 'in_progress') {
    return { ok: false, error: 'This class is not in progress.' }
  }
  const nowIso = new Date().toISOString()
  const classEndNote = sanitizeClassEndNote(input?.classEndNote)
  const sessionNote = sanitizeSessionNote(input?.sessionNote)
  const readingCheckWrapLine = sanitizeReadingCheckWrapLine(input?.readingCheckWrapLine)
  const reviewCompleted = input?.planReviewCompleted === true
  let homeworkOutcome: HomeworkOutcome | undefined
  if (input?.homeworkOutcome !== undefined) {
    const parsed = sanitizeHomeworkOutcome(input.homeworkOutcome)
    if (!parsed) return { ok: false, error: 'That homework choice is not available.' }
    homeworkOutcome = parsed
  }
  if (input?.homeworkPolicy !== undefined && !isHomeworkPolicy(input.homeworkPolicy)) {
    return { ok: false, error: 'That homework policy is not available.' }
  }
  const bookmarkSanitized =
    input?.bookmarkAtEnd !== undefined && input.bookmarkAtEnd !== null
      ? sanitizeBookmarkAtEnd(input.bookmarkAtEnd)
      : undefined

  const nextSessions = sessions.map((session) => {
    if (session.id !== classId) return session
    return {
      ...session,
      status: 'completed' as const,
      classEndedAt: nowIso,
      ...(reviewCompleted ? { planReviewCompletedAt: nowIso } : {}),
      ...(homeworkOutcome ? { homeworkOutcome } : {}),
      classEndNote,
      sessionNote,
      ...(readingCheckWrapLine ? { readingCheckWrapLine } : {}),
      ...(bookmarkSanitized ? { bookmarkAtEnd: bookmarkSanitized } : {}),
      updatedAt: nowIso,
    }
  })
  let sanitized = nextSessions
    .map((row) => sanitizeClassSession(row))
    .filter((row): row is StudentClassSession => !!row)
  let pendingPlanCarryOver = student.pendingPlanCarryOver
  if (reviewCompleted) {
    const settled = settlePlanCarryOver({
      sessions: sanitized,
      pending: student.pendingPlanCarryOver,
      reviewSourceId: classId,
    })
    sanitized = settled.sessions
      .map((row) => sanitizeClassSession(row))
      .filter((row): row is StudentClassSession => !!row)
    pendingPlanCarryOver = settled.pending
  }

  let reviewQueue = sanitizeHomeworkReviewQueue(student.homeworkReviewQueue)
  if (reviewCompleted) {
    const source = sanitized.find((row) => row.id === classId)
    reviewQueue = queueAfterPlanReview(reviewQueue, source?.planItems ?? [], readHomeworkAssignments(studentId))
  }
  const placed = placedHomeworkReviews(studentId, sanitized, pendingPlanCarryOver, reviewQueue)
  sanitized = placed.sessions
  pendingPlanCarryOver = placed.pending

  let nextCurriculumHistory = [...(student.curriculumHistory ?? [])]
  if (bookmarkSanitized) {
    const unitId = resolveCurriculumUnitIdForBookmark(student, bookmarkSanitized)
    if (unitId) {
      const entry = {
        id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        bookId: bookmarkSanitized.bookId,
        unitId,
        page: Math.max(1, Math.floor(bookmarkSanitized.pdfPage)),
        openedAt: nowIso,
        closedAt: nowIso,
      }
      nextCurriculumHistory = [entry, ...nextCurriculumHistory].slice(0, 500)
    }
  }

  const clearFirstClassWelcome = Boolean(student.firstClassWelcome)
  const queuedStudent = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)
  saveStudent({
    ...queuedStudent,
    scheduledClasses: sortClassesByDate(sanitized),
    curriculumHistory: nextCurriculumHistory,
    pendingPlanCarryOver,
    ...(input?.homeworkPolicy !== undefined ? { homeworkPolicy: input.homeworkPolicy } : {}),
    ...(clearFirstClassWelcome ? { firstClassWelcome: undefined } : {}),
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

export function transitionStudentClassStatus(
  studentId: string,
  classId: string,
  status: StudentClassStatus,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  const nextStatus = normalizeClassStatus(status)
  let found = false
  let pendingPlanCarryOver = student.pendingPlanCarryOver
  const nextSessions: StudentClassSession[] = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    found = true
    if (nextStatus !== 'cancelled') {
      return { ...session, status: nextStatus, updatedAt: nowIso }
    }
    const reclaimed = reclaimUnfinishedCarriedPlanItems({
      session,
      sessions: student.scheduledClasses ?? [],
      pending: pendingPlanCarryOver,
    })
    pendingPlanCarryOver = reclaimed.pending
    return { ...reclaimed.session, status: nextStatus, updatedAt: nowIso }
  })
  if (!found) return { ok: false, error: 'Class session not found.' }
  const placed = placedHomeworkReviews(
    student.id,
    nextSessions,
    nextStatus === 'cancelled' ? pendingPlanCarryOver : student.pendingPlanCarryOver,
    student.homeworkReviewQueue,
  )
  const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)
  saveStudent({
    ...queued,
    scheduledClasses: placed.sessions,
    ...(nextStatus === 'cancelled' ? { pendingPlanCarryOver: placed.pending } : {}),
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function recordStudentClassOutcome(
  studentId: string,
  classId: string,
  outcome: StudentClassOutcomeInput,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions: StudentClassSession[] = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    found = true
    return {
      ...session,
      status: session.status === 'cancelled' ? session.status : 'completed',
      introducedWords: dedupeTrimmed(outcome.introducedWords ?? []),
      practicedWords: dedupeTrimmed(outcome.practicedWords ?? []),
      reviewedWords: dedupeTrimmed(outcome.reviewedWords ?? []),
      learnedWords: dedupeTrimmed(outcome.learnedWords ?? []),
      vocabularyReviewPlan: buildUpdatedReviewPlan(
        sanitizeVocabularyReviewPlan(session.vocabularyReviewPlan),
        outcome,
        session.scheduledFor,
      ),
      teacherNotes: outcome.teacherNotes?.trim() || undefined,
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Class session not found.' }
  saveStudent({
    ...student,
    scheduledClasses: nextSessions,
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function updateStudentClassSelectedSection(
  studentId: string,
  classId: string,
  selectedSection: StudentBookSectionRef | null,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    found = true
    return {
      ...session,
      selectedSection: selectedSection ?? undefined,
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Class session not found.' }
  saveStudent({
    ...student,
    scheduledClasses: nextSessions,
    updatedAt: nowIso,
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

function readHomeworkAssignments(studentId: string): HomeworkAssignment[] {
  const bucket = getHomeworkStore().byStudent[studentId]?.assignments
  return bucket ? Object.values(bucket) : []
}

function placedHomeworkReviews(
  studentId: string,
  sessions: StudentClassSession[],
  pending: readonly ClassPlanItem[] | null | undefined,
  queue: Record<string, HomeworkReviewQueueState> | null | undefined,
): {
  sessions: StudentClassSession[]
  pending: ClassPlanItem[] | undefined
  homeworkReviewQueue: Record<string, HomeworkReviewQueueState> | undefined
} {
  const homeworkReviewQueue = sanitizeHomeworkReviewQueue(queue)
  const placed = placeHomeworkReviewRows({
    sessions,
    pending,
    assignments: readHomeworkAssignments(studentId),
    queue: homeworkReviewQueue,
  })
  return {
    sessions: placed.changed ? placed.sessions : sessions,
    pending: placed.pending,
    homeworkReviewQueue,
  }
}

function applyHomeworkReviewQueue(
  student: StudentRecord,
  queue: Record<string, HomeworkReviewQueueState> | undefined,
): StudentRecord {
  const next: StudentRecord = { ...student }
  if (queue) next.homeworkReviewQueue = queue
  else delete next.homeworkReviewQueue
  return next
}

export function updateStudentClassPrepSummary(
  studentId: string,
  classId: string,
  aiPrepSummary: string,
): { ok: true } | { ok: false; error: string } {
  return updateStudentClassPrep(studentId, classId, { prepNotes: aiPrepSummary })
}

export interface StudentClassPrepUpdate extends ClassPrepExtrasPayload {
  prepTimeBlocks?: ClassPrepTimeBlock[]
  prepOutlineSummary?: string
  prepNotes?: string
  /** When set, replaces planned vocabulary (e.g. seed from words to revisit). */
  plannedVocabulary?: string[]
  /** When set, replaces this-class skipped lesson parts. */
  prepSkippedPartIds?: string[]
  /**
   * Keep homework-review rows that this outline replace does not mention.
   * Used when a generated outline would otherwise look like the teacher removed them.
   */
  preserveHomeworkReview?: boolean
  classroomHomeGoals?: ClassroomHomeGoals | null
  welcomePrep?: StudentClassSession['welcomePrep'] | null
}

export function updateStudentClassPrep(
  studentId: string,
  classId: string,
  payload: StudentClassPrepUpdate,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  let reviewQueue = sanitizeHomeworkReviewQueue(student.homeworkReviewQueue)
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    found = true
    const previousPlan = resolveSessionPlanFields({
      planItems: session.planItems,
      prepTimeBlocks: session.prepTimeBlocks,
    })
    let planItems: ClassPlanItem[] | undefined = previousPlan.planItems
    let prepTimeBlocks: ClassPrepTimeBlock[] | undefined = previousPlan.prepTimeBlocks
    if (payload.prepTimeBlocks !== undefined) {
      const incoming = sanitizePrepTimeBlocks(payload.prepTimeBlocks) ?? []
      planItems = mergePrepBlocksIntoPlanItems(incoming, previousPlan.planItems)
      if (payload.preserveHomeworkReview && previousPlan.planItems?.length) {
        const keptIds = new Set(planItems.map((item) => item.id))
        const preserved = previousPlan.planItems.filter(
          (item) => item.source === 'homework_review' && item.homeworkAssignmentId && !keptIds.has(item.id),
        )
        if (preserved.length > 0) planItems = [...preserved, ...planItems]
      }
      prepTimeBlocks = projectPlanItemsToPrepTimeBlocks(planItems)
      reviewQueue = queueAfterOutlineRemoval(reviewQueue, previousPlan.planItems, planItems)
    }
    const prepOutlineSummary =
      payload.prepOutlineSummary !== undefined
        ? payload.prepOutlineSummary.trim() || undefined
        : session.prepOutlineSummary
    const prepNotes = payload.prepNotes !== undefined ? payload.prepNotes.trim() || undefined : session.prepNotes
    const prepSkippedPartIds =
      payload.prepSkippedPartIds !== undefined
        ? dedupeTrimmed(payload.prepSkippedPartIds).slice(0, 40)
        : session.prepSkippedPartIds
    const extras = sanitizeClassPrepExtras({
      prepPriorities: payload.prepPriorities ?? session.prepPriorities,
      prepSuggestedActivities: payload.prepSuggestedActivities ?? session.prepSuggestedActivities,
      prepCheckpointMoments: payload.prepCheckpointMoments ?? session.prepCheckpointMoments,
      prepWordsToRevisit: payload.prepWordsToRevisit ?? session.prepWordsToRevisit,
      prepDifferentiationTips: payload.prepDifferentiationTips ?? session.prepDifferentiationTips,
      prepCarryOver: payload.prepCarryOver ?? session.prepCarryOver,
    })
    const classroomHomeGoals =
      payload.classroomHomeGoals !== undefined
        ? sanitizeClassroomHomeGoals(payload.classroomHomeGoals)
        : session.classroomHomeGoals
    const welcomePrep =
      payload.welcomePrep !== undefined
        ? sanitizeWelcomePrep(payload.welcomePrep)
        : session.welcomePrep
    const hasOutline = Boolean(planItems?.length || prepTimeBlocks?.length)
    const mergedSession = { ...session, ...extras, classroomHomeGoals }
    const skipped = (prepSkippedPartIds ?? []).filter(Boolean)
    const plannedWords =
      payload.plannedVocabulary !== undefined
        ? dedupeTrimmed(payload.plannedVocabulary)
        : session.plannedVocabulary
    const hasPrepContent =
      hasOutline ||
      Boolean(prepNotes) ||
      hasPrepExtras(mergedSession) ||
      Boolean(classroomHomeGoals) ||
      Boolean(welcomePrep) ||
      skipped.length > 0 ||
      plannedWords.length > 0
    return {
      ...session,
      status: session.status === 'planned' && hasPrepContent ? 'prepared' : session.status,
      planItems: planItems?.length ? planItems : undefined,
      prepTimeBlocks: prepTimeBlocks?.length ? prepTimeBlocks : undefined,
      prepOutlineSummary,
      prepNotes,
      prepSkippedPartIds: skipped.length ? skipped : undefined,
      ...extras,
      classroomHomeGoals,
      welcomePrep,
      plannedVocabulary: plannedWords,
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Class session not found.' }
  const placed = placedHomeworkReviews(student.id, nextSessions, student.pendingPlanCarryOver, reviewQueue)
  const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)
  saveStudent({
    ...queued,
    scheduledClasses: placed.sessions,
    ...(placed.pending ? { pendingPlanCarryOver: placed.pending } : {}),
    updatedAt: nowIso,
  })
  return { ok: true }
}

/**
 * Copy one AI suggestion onto the current class as a normal plan item.
 * Does not change the homework assignment, its analyses, or the review queue.
 * The same suggestion id on this class is left as it is.
 */
export function addHomeworkSuggestionPlanItem(
  studentId: string,
  classId: string,
  draft: {
    label: string
    objective?: string
    homeworkAssignmentId: string
    homeworkAnalysisId: string
    homeworkSuggestionId: string
  },
): { ok: true } | { ok: false; error: string } {
  const label = draft.label.trim()
  if (!label) return { ok: false, error: 'Add a label for this activity.' }
  const students = getStudents()
  const student = students.find((row) => row.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }
  const session = (student.scheduledClasses ?? []).find((row) => row.id === classId)
  if (!session) return { ok: false, error: 'Class session not found.' }
  if (session.status !== 'planned' && session.status !== 'prepared' && session.status !== 'in_progress') {
    return { ok: false, error: 'Add this to a class that is still open.' }
  }
  const previous = resolveSessionPlanFields(session).planItems ?? []
  if (previous.some((item) => item.homeworkSuggestionId === draft.homeworkSuggestionId)) return { ok: true }
  const [item] = sanitizeClassPlanItems([
    {
      id: createClassPlanItemId(),
      label,
      minutes: 5,
      objective: draft.objective?.trim() || 'Review this homework.',
      activityType: 'review',
      source: 'ai',
      status: 'not_started',
      homeworkAssignmentId: draft.homeworkAssignmentId,
      homeworkAnalysisId: draft.homeworkAnalysisId,
      homeworkSuggestionId: draft.homeworkSuggestionId,
    },
  ]) ?? []
  if (!item) return { ok: false, error: 'Could not add that activity.' }
  const planItems = [...previous, item]
  const nowIso = new Date().toISOString()
  const nextSessions = (student.scheduledClasses ?? []).map((row) => {
    if (row.id !== classId) return row
    return {
      ...row,
      status: row.status === 'planned' ? 'prepared' : row.status,
      planItems,
      prepTimeBlocks: projectPlanItemsToPrepTimeBlocks(planItems),
      updatedAt: nowIso,
    }
  })
  const placed = placedHomeworkReviews(student.id, nextSessions, student.pendingPlanCarryOver, student.homeworkReviewQueue)
  const queued = applyHomeworkReviewQueue(student, placed.homeworkReviewQueue)
  saveStudent({
    ...queued,
    scheduledClasses: placed.sessions,
    ...(placed.pending ? { pendingPlanCarryOver: placed.pending } : {}),
    updatedAt: nowIso,
  })
  /** An open classroom refreshes its session so END CLASS sees this activity. */
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

/**
 * Remove an activity the teacher added from Homework Review, before the class starts.
 * Uses the normal outline save, so only this class's plan changes. The homework
 * assignment, its submissions and readings, the suggestion and its decision, the
 * review queue, and curriculum progress are left as they are.
 */
export function removeHomeworkSuggestionPlanItem(
  studentId: string,
  classId: string,
  planItemId: string,
): { ok: true } | { ok: false; error: string } {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }
  const session = (student.scheduledClasses ?? []).find((row) => row.id === classId)
  if (!session) return { ok: false, error: 'Class session not found.' }
  const items = resolveSessionPlanFields({
    planItems: session.planItems,
    prepTimeBlocks: session.prepTimeBlocks,
  }).planItems ?? []
  const target = items.find((item) => item.id === planItemId)
  if (!target) return { ok: false, error: 'That activity is not on this class.' }
  if (!canRemoveAddedHomeworkItem(target, session.status)) {
    return { ok: false, error: 'Only an activity added from Homework Review can be removed, before class.' }
  }
  const remaining = items.filter((item) => item.id !== planItemId)
  const result = updateStudentClassPrep(studentId, classId, {
    prepTimeBlocks: projectPlanItemsToPrepTimeBlocks(remaining) ?? [],
  })
  if (!result.ok) return result
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

export function getStudentClassSessionById(studentId: string, classId: string): StudentClassSession | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return null
  const raw = (student.scheduledClasses ?? []).find((session) => session.id === classId)
  if (!raw) return null
  return sanitizeClassSession(raw)
}

/** Class numbers for one student's classes (read-only, derived from class order). */
export function getClassNumberMap(studentId: string): Map<string, number> {
  const student = getStudents().find((row) => row.id === studentId)
  return buildClassNumberMap(student?.scheduledClasses)
}

export function updateStudentClassPublishedVocabulary(
  studentId: string,
  classId: string,
  payload: { setId: string; status: 'draft' | 'approved' | 'published'; words: string[] },
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    found = true
    return {
      ...session,
      plannedVocabulary: dedupeTrimmed(payload.words),
      vocabularySetId: payload.setId,
      vocabularySetStatus: payload.status,
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Class session not found.' }
  saveStudent({
    ...student,
    scheduledClasses: nextSessions,
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function updateStudentClassContextRefs(
  studentId: string,
  classId: string,
  refs: { unitContextId?: string; lessonContextId?: string },
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    found = true
    return {
      ...session,
      unitContextId: refs.unitContextId?.trim() || undefined,
      lessonContextId: refs.lessonContextId?.trim() || undefined,
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Class session not found.' }
  saveStudent({
    ...student,
    scheduledClasses: nextSessions,
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function updateStudentClassVocabularyFeedback(
  studentId: string,
  classId: string,
  update: {
    tooEasy?: number
    offTheme?: number
    wrongSkillSupport?: number
    editedMeaning?: number
    removedWord?: string
  },
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    found = true
    const current = session.vocabularyFeedback ?? {
      tooEasy: 0,
      offTheme: 0,
      wrongSkillSupport: 0,
      editedMeaning: 0,
      removedWords: [],
    }
    return {
      ...session,
      vocabularyFeedback: {
        tooEasy: Math.max(0, current.tooEasy + (update.tooEasy ?? 0)),
        offTheme: Math.max(0, current.offTheme + (update.offTheme ?? 0)),
        wrongSkillSupport: Math.max(0, current.wrongSkillSupport + (update.wrongSkillSupport ?? 0)),
        editedMeaning: Math.max(0, current.editedMeaning + (update.editedMeaning ?? 0)),
        removedWords: dedupeTrimmed(
          update.removedWord?.trim() ? [...current.removedWords, update.removedWord] : current.removedWords,
        ).slice(0, 20),
      },
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Class session not found.' }
  saveStudent({
    ...student,
    scheduledClasses: nextSessions,
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function updateStudentClassPracticeItems(
  studentId: string,
  classId: string,
  items: NonNullable<StudentClassSession['practiceItems']>,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const nowIso = new Date().toISOString()
  let found = false
  const nextSessions = (student.scheduledClasses ?? []).map((session) => {
    if (session.id !== classId) return session
    found = true
    return {
      ...session,
      practiceItems: sanitizePracticeItems(items),
      updatedAt: nowIso,
    }
  })
  if (!found) return { ok: false, error: 'Class session not found.' }
  saveStudent({
    ...student,
    scheduledClasses: nextSessions,
    updatedAt: nowIso,
  })
  return { ok: true }
}

export function updateStudentChallengeAssignments(
  studentId: string,
  orderedQuizIds: string[],
): { ok: true } | { ok: false; error: string } {
  ensureStudentAssignmentsMigrated()
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }

  const quizzes = getQuizzes()
  const validIds = new Set(quizzes.map((q) => q.id))
  const nextIds = dedupeQuizIds(orderedQuizIds).filter((id) => validIds.has(id))

  const record = students[idx]
  const outgoing = new Set<string>()
  for (let i = 0; i < nextIds.length - 1; i += 1) outgoing.add(nextIds[i])

  const updated: StudentRecord = {
    ...record,
    assignedQuizIds: nextIds,
    mapNodeLayout: Object.fromEntries(
      Object.entries(record.mapNodeLayout ?? {}).filter(([quizId]) => nextIds.includes(quizId)),
    ),
    mapPathSegments: Object.fromEntries(
      Object.entries(record.mapPathSegments ?? {}).filter(([fromQuizId]) => outgoing.has(fromQuizId)),
    ),
    updatedAt: new Date().toISOString(),
  }
  if (nextIds.length === 0) {
    delete updated.mapPathStartPoint
    delete updated.mapPathStartSegment
  }
  saveStudent(updated)

  const studentKey = normalizeStudentKey(record.name)
  const catalog = buildChallengeCatalogForQuizIds(nextIds, quizzes)
  const progressMap = getStudentProgressMap()
  const progress = progressMap[studentKey] ?? createInitialProgressRecord(studentKey, [])
  progressMap[studentKey] = reconcileProgressWithCatalog(progress, catalog)
  saveStudentProgressMap(progressMap)

  return { ok: true }
}

export function getStudentMapNodeLayout(studentId: string): StudentMapNodeLayout {
  const student = getStudents().find((s) => s.id === studentId)
  if (!student?.mapNodeLayout) return {}
  const out: StudentMapNodeLayout = {}
  for (const [quizId, pos] of Object.entries(student.mapNodeLayout)) {
    if (!pos || typeof pos.xPct !== 'number' || typeof pos.yPct !== 'number') continue
    out[quizId] = {
      xPct: Math.max(0, Math.min(100, pos.xPct)),
      yPct: Math.max(0, Math.min(100, pos.yPct)),
    }
  }
  return out
}

export function updateStudentMapNodeLayout(
  studentId: string,
  nextLayout: StudentMapNodeLayout,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const allowedQuizIds = new Set(student.assignedQuizIds ?? [])
  const sanitized: StudentMapNodeLayout = {}
  for (const [quizId, pos] of Object.entries(nextLayout)) {
    if (!allowedQuizIds.has(quizId)) continue
    if (!pos || typeof pos.xPct !== 'number' || typeof pos.yPct !== 'number') continue
    sanitized[quizId] = {
      xPct: Math.max(0, Math.min(100, pos.xPct)),
      yPct: Math.max(0, Math.min(100, pos.yPct)),
    }
  }
  saveStudent({
    ...student,
    mapNodeLayout: sanitized,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

/** Legacy single-point entry (used when no `mapPathStartSegment`). */
export function getStudentMapPathStartPoint(studentId: string): MapPathPoint | null {
  const student = getStudents().find((s) => s.id === studentId)
  const p = student?.mapPathStartPoint
  if (!p || typeof p.xPct !== 'number' || typeof p.yCanvasPct !== 'number') return null
  return clampMapPathStartPoint(p)
}

export function getStudentMapPathStartSegmentRaw(studentId: string): { points: MapPathPoint[] } | null {
  const student = getStudents().find((s) => s.id === studentId)
  const seg = student?.mapPathStartSegment
  if (!seg?.points || !Array.isArray(seg.points) || seg.points.length < 2) return null
  const points = seg.points
    .filter((p) => p && typeof p.xPct === 'number' && typeof p.yCanvasPct === 'number')
    .map((p) => ({
      xPct: Math.max(0, Math.min(100, p.xPct)),
      yCanvasPct: Math.max(0, Math.min(100, p.yCanvasPct)),
    }))
  return points.length >= 2 ? { points } : null
}

export function updateStudentMapPathStartPoint(
  studentId: string,
  next: MapPathPoint | null,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const ids = student.assignedQuizIds ?? []
  if (ids.length === 0) {
    saveStudent({
      ...student,
      mapPathStartPoint: undefined,
      mapPathStartSegment: undefined,
      updatedAt: new Date().toISOString(),
    })
    return { ok: true }
  }
  if (next === null) {
    saveStudent({
      ...student,
      mapPathStartPoint: undefined,
      mapPathStartSegment: undefined,
      updatedAt: new Date().toISOString(),
    })
    return { ok: true }
  }
  saveStudent({
    ...student,
    mapPathStartPoint: clampMapPathStartPoint(next),
    mapPathStartSegment: undefined,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

export function updateStudentMapPathStartSegment(
  studentId: string,
  nextPoints: MapPathPoint[] | null,
  containerWidth: number,
  compact: boolean,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const ids = student.assignedQuizIds ?? []
  if (ids.length === 0) {
    saveStudent({
      ...student,
      mapPathStartPoint: undefined,
      mapPathStartSegment: undefined,
      updatedAt: new Date().toISOString(),
    })
    return { ok: true }
  }
  if (nextPoints === null) {
    saveStudent({
      ...student,
      mapPathStartPoint: undefined,
      mapPathStartSegment: undefined,
      updatedAt: new Date().toISOString(),
    })
    return { ok: true }
  }
  const w = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 800
  const layout = getStudentMapNodeLayout(studentId)
  const metrics = computeCanvasMetrics(w, ids.length, compact)
  const firstNode = nodeIndexToCanvasPoint(0, ids.length, ids[0], layout, 'zigzag', metrics)
  const sanitized = sanitizeMapPathStartSegmentForSave(nextPoints, firstNode)
  saveStudent({
    ...student,
    mapPathStartSegment: { points: sanitized },
    mapPathStartPoint: undefined,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

/** Re-sync intro segment endpoints after node layout changes (quest 1 moves). */
export function syncStudentMapPathStartSegment(
  studentId: string,
  containerWidth: number,
  compact: boolean,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const ids = student.assignedQuizIds ?? []
  if (ids.length < 1) return { ok: true }
  const raw = getStudentMapPathStartSegmentRaw(studentId)
  const legacy = getStudentMapPathStartPoint(studentId)
  if (!raw && !legacy) return { ok: true }
  const w = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 800
  const layout = getStudentMapNodeLayout(studentId)
  const metrics = computeCanvasMetrics(w, ids.length, compact)
  const firstNode = nodeIndexToCanvasPoint(0, ids.length, ids[0], layout, 'zigzag', metrics)
  const merged = resolveMapPathStartSegment(raw ?? undefined, legacy, firstNode)
  saveStudent({
    ...student,
    mapPathStartSegment: { points: merged },
    mapPathStartPoint: undefined,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

export function getStudentMapPathSegments(studentId: string): StudentMapPathSegments {
  const student = getStudents().find((s) => s.id === studentId)
  if (!student?.mapPathSegments) return {}
  const out: StudentMapPathSegments = {}
  const ids = student.assignedQuizIds ?? []
  const allowed = new Set<string>()
  for (let i = 0; i < ids.length - 1; i += 1) allowed.add(ids[i])

  for (const [fromId, seg] of Object.entries(student.mapPathSegments)) {
    if (!allowed.has(fromId)) continue
    if (!seg?.points || !Array.isArray(seg.points) || seg.points.length < 2) continue
    out[fromId] = {
      points: seg.points.map((p) => ({
        xPct: Math.max(0, Math.min(100, typeof p.xPct === 'number' ? p.xPct : 0)),
        yCanvasPct: Math.max(0, Math.min(100, typeof p.yCanvasPct === 'number' ? p.yCanvasPct : 0)),
      })),
    }
  }
  return out
}

export function updateStudentMapPathSegments(
  studentId: string,
  next: StudentMapPathSegments,
  containerWidth: number,
  compact: boolean,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const ids = student.assignedQuizIds ?? []
  const w = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 800
  const sanitized = sanitizeMapPathSegments(next, ids, getStudentMapNodeLayout(studentId), 'zigzag', w, compact)
  saveStudent({
    ...student,
    mapPathSegments: sanitized,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

/**
 * Re-sync path segment endpoints to current node positions after layout edits.
 * Call with the map container width used for `computeCanvasMetrics` (e.g. editor clientWidth).
 */
export function syncStudentMapPathEndpoints(
  studentId: string,
  containerWidth: number,
  compact: boolean,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const student = students[idx]
  const ids = student.assignedQuizIds ?? []
  if (ids.length < 2) return { ok: true }
  const layout = getStudentMapNodeLayout(studentId)
  const merged = syncAllSegmentEndpoints(student.mapPathSegments ?? {}, ids, layout, 'zigzag', containerWidth, compact)
  saveStudent({
    ...student,
    mapPathSegments: merged,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

/** Challenge path used when applying challenge-mode attempts (player identified by name). */
export function getChallengeCatalogForStudentKey(studentKey: string): ChallengeDefinition[] {
  ensureStudentAssignmentsMigrated()
  const record = getStudents().find((s) => normalizeStudentKey(s.name) === studentKey)
  const ids = Array.isArray(record?.assignedQuizIds) ? record.assignedQuizIds : []
  return buildChallengeCatalogForQuizIds(ids, getQuizzes())
}

export function getStudentDefaultDifficultyTier(studentId: string): DifficultyTier {
  const s = getStudents().find((x) => x.id === studentId)
  return s?.defaultDifficultyTier ?? DEFAULT_PLAY_TIER
}

export function updateStudentDefaultDifficultyTier(
  studentId: string,
  tier: DifficultyTier,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const prev = students[idx]
  saveStudent({
    ...prev,
    defaultDifficultyTier: tier,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true }
}

export function setStudentFirstClassWelcome(
  studentId: string,
  firstClassWelcome: boolean,
): { ok: true } | { ok: false; error: string } {
  const students = getStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) return { ok: false, error: 'Student not found.' }
  const prev = students[idx]
  const completedCount = (prev.scheduledClasses ?? []).filter(
    (session) => session.status === 'completed',
  ).length
  if (firstClassWelcome && completedCount > 0) {
    return { ok: false, error: 'This student already has a completed class.' }
  }
  saveStudent({
    ...prev,
    firstClassWelcome: firstClassWelcome ? true : undefined,
    updatedAt: new Date().toISOString(),
  })
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}

export function studentShowsFirstClassWelcome(
  student: Pick<StudentRecord, 'firstClassWelcome' | 'scheduledClasses'> | null | undefined,
): boolean {
  if (!student?.firstClassWelcome) return false
  const completedCount = (student.scheduledClasses ?? []).filter(
    (session) => session.status === 'completed',
  ).length
  return completedCount === 0
}

export function addStudentRecord(input: {
  name: string
  note?: string
  className?: string
  defaultDifficultyTier?: DifficultyTier
  firstClassWelcome?: boolean
}): { ok: true; studentId: string } | { ok: false; error: string } {
  const name = input.name.trim()
  if (!name) return { ok: false, error: 'Name is required.' }

  const students = getStudents()
  const alreadyExists = students.some(
    (student) => normalizeStudentKey(student.name) === normalizeStudentKey(name),
  )
  if (alreadyExists) return { ok: false, error: 'Student already exists.' }

  const now = new Date().toISOString()
  const studentId = generateStudentId()
  saveStudent({
    id: studentId,
    name,
    note: input.note?.trim() || undefined,
    className: input.className?.trim() || undefined,
    defaultDifficultyTier: input.defaultDifficultyTier ?? DEFAULT_PLAY_TIER,
    firstClassWelcome: input.firstClassWelcome === true ? true : undefined,
    createdAt: now,
    updatedAt: now,
    assignedQuizIds: [],
  })

  return { ok: true, studentId }
}

export function addStudentRecords(
  names: string[],
  options?: { firstClassWelcome?: boolean },
): {
  added: Array<{ name: string; studentId: string }>
  failed: Array<{ name: string; error: string }>
} {
  const added: Array<{ name: string; studentId: string }> = []
  const failed: Array<{ name: string; error: string }> = []
  const seenInPaste = new Set<string>()

  for (const rawName of names) {
    const name = rawName.trim()
    if (!name) continue

    const key = normalizeStudentKey(name)
    if (seenInPaste.has(key)) {
      failed.push({ name, error: 'Duplicate name in this list.' })
      continue
    }
    seenInPaste.add(key)

    const result = addStudentRecord({
      name,
      firstClassWelcome: options?.firstClassWelcome,
    })
    if (!result.ok) {
      failed.push({ name, error: result.error })
      continue
    }
    added.push({ name, studentId: result.studentId })
  }

  return { added, failed }
}

export type StudentMapQaScenario = 'no-assigned' | 'first-unlocked' | 'mid-path' | 'all-completed' | 'long-path'

export function setStudentMapQaScenario(
  studentId: string,
  scenario: StudentMapQaScenario,
): { ok: true } | { ok: false; error: string } {
  ensureStudentAssignmentsMigrated()
  const students = getStudents()
  const student = students.find((s) => s.id === studentId)
  if (!student) return { ok: false, error: 'Student not found.' }

  const quizzes = getQuizzes()
  if (quizzes.length === 0) return { ok: false, error: 'No quizzes available for scenario seeding.' }

  const desiredCount = scenario === 'long-path' ? Math.min(24, quizzes.length) : Math.min(6, quizzes.length)
  const orderedQuizIds = scenario === 'no-assigned' ? [] : quizzes.slice(0, desiredCount).map((q) => q.id)
  const assignmentResult = updateStudentChallengeAssignments(studentId, orderedQuizIds)
  if (!assignmentResult.ok) return assignmentResult

  if (orderedQuizIds.length === 0) return { ok: true }

  const studentKey = normalizeStudentKey(student.name)
  const catalog = buildChallengeCatalogForQuizIds(orderedQuizIds, quizzes)
  const progressMap = getStudentProgressMap()
  let progress: StudentProgressRecord = progressMap[studentKey] ?? createInitialProgressRecord(studentKey, catalog)
  progress = reconcileProgressWithCatalog(progress, catalog)

  const targetIndex =
    scenario === 'first-unlocked'
      ? 0
      : scenario === 'mid-path'
        ? Math.min(progress.challenges.length - 1, Math.max(1, Math.floor(progress.challenges.length / 2)))
        : scenario === 'all-completed'
          ? progress.challenges.length
          : 0

  const nextChallenges = progress.challenges.map((row, index) => {
    if (index < targetIndex) {
      return {
        ...row,
        status: 'completed' as const,
        bestScorePct: Math.max(row.bestScorePct, 85),
        attemptCount: Math.max(row.attemptCount, 1),
      }
    }
    if (index === targetIndex && targetIndex < progress.challenges.length) {
      return {
        ...row,
        status: 'unlocked' as const,
      }
    }
    return {
      ...row,
      status: 'locked' as const,
    }
  })

  const currentChallengeOrder =
    targetIndex < catalog.length
      ? (catalog[targetIndex]?.order ?? 0)
      : 0

  progressMap[studentKey] = {
    ...progress,
    challenges: nextChallenges,
    currentChallengeOrder,
    updatedAt: new Date().toISOString(),
  }
  saveStudentProgressMap(progressMap)
  return { ok: true }
}

/**
 * Permanently delete a student: free weekly times, wipe profile data, optionally delete local files.
 * Prefer this over calling storage delete alone so schedule cleanup cannot be skipped.
 */
export function deleteStudentPermanently(
  studentId: string,
): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  removeWeeklySlotsForStudent(studentId)
  const removed = removeStudentFromBrowserStorage(studentId)
  if (!removed.ok) return { ok: false, error: 'Student was not found.' }
  notifyStudentLocalDataChanged(studentId)
  return { ok: true, name: removed.name }
}
