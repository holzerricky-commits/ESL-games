/**
 * Phase B: the teacher's working profile of one student.
 *
 * Four optional pieces live on the student record. A student who has none of
 * them keeps a record exactly as it was; nothing here writes a default.
 *
 * - `learningProgram`: only when the teacher picks one. Without it the program
 *   is read from the assigned books (series + grade), so existing students
 *   already have one.
 * - `englishLevel`: a CEFR step plus an optional short note.
 * - `learningObservations`: short teacher-written statements about this learner.
 * - `focusAreas`: specific things that deserve attention for now. Temporary:
 *   active, then resolved or removed.
 *
 * Everything is teacher-authored. Nothing here is inferred from one mistake or
 * from page progress, and nothing is generic ("improve vocabulary").
 */

import {
  BOOK_PICKER_UNLABELED_GRADE,
  BOOK_ROLE_PRESETS,
  formatBookGradeChipLabel,
  listBookPickerFacets,
  resolveBookCatalogIdentity,
} from '@/lib/books/book-catalog-labels'
import type { BookRecord } from '@/lib/books/types'
import type { StudentBookAssignmentStatus, StudentRecord } from '@/lib/types'

export const ENGLISH_LEVELS = ['pre_a1', 'a1', 'a2', 'b1', 'b2', 'c1'] as const

export type EnglishLevel = (typeof ENGLISH_LEVELS)[number]

export const ENGLISH_LEVEL_INFO: Record<EnglishLevel, { label: string; hint: string }> = {
  pre_a1: { label: 'Pre-A1', hint: 'Just starting' },
  a1: { label: 'A1', hint: 'Beginner' },
  a2: { label: 'A2', hint: 'Elementary' },
  b1: { label: 'B1', hint: 'Intermediate' },
  b2: { label: 'B2', hint: 'Upper-intermediate' },
  c1: { label: 'C1', hint: 'Advanced' },
}

export const LEARNING_PROFILE_LIMITS = {
  /** One observation or focus area is a sentence or two, not an essay. */
  textMax: 240,
  levelNoteMax: 200,
  observationsMax: 20,
  /** Focus areas are for what needs attention now. A long list stops being focus. */
  activeFocusMax: 5,
  /** Safety bound when reading a damaged file. Never reached by normal use. */
  storedMax: 200,
} as const

export const LEARNING_PROFILE_ERRORS = {
  studentMissing: 'Student not found.',
  levelInvalid: 'That English level is not available.',
  levelNoteLong: `Keep the level note under ${LEARNING_PROFILE_LIMITS.levelNoteMax} characters.`,
  textRequired: 'Write something first.',
  textLong: `Keep it under ${LEARNING_PROFILE_LIMITS.textMax} characters.`,
  duplicate: 'That is already on the list.',
  observationsFull: `You can keep up to ${LEARNING_PROFILE_LIMITS.observationsMax} observations. Remove one that no longer helps.`,
  focusFull: `Focus areas are for what needs attention now. Resolve or remove one before adding more than ${LEARNING_PROFILE_LIMITS.activeFocusMax}.`,
  notFound: 'That item was not found.',
  statusInvalid: 'That status is not available.',
  programInvalid: 'Choose a program from your library.',
} as const

export interface StudentEnglishLevel {
  level: EnglishLevel
  /** Optional nuance, e.g. "Reads at A2, speaks at A1". */
  note?: string
  updatedAt: string
}

export interface StudentObservation {
  id: string
  text: string
  createdAt: string
  updatedAt: string
}

export const FOCUS_AREA_STATUSES = ['active', 'resolved'] as const

export type FocusAreaStatus = (typeof FOCUS_AREA_STATUSES)[number]

export interface StudentFocusArea {
  id: string
  text: string
  status: FocusAreaStatus
  createdAt: string
  updatedAt: string
  resolvedAt?: string
}

/** Chosen by the teacher. Absent means: read it from the assigned books. */
export interface StudentLearningProgram {
  series: string
  grade?: string
  updatedAt: string
}

export type LearningProfileResult =
  | { ok: true; student: StudentRecord }
  | { ok: false; error: string }

type ProfileRecord = Pick<
  StudentRecord,
  'learningProgram' | 'englishLevel' | 'learningObservations' | 'focusAreas'
>

function isIso(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value))
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function sameText(a: string, b: string): boolean {
  return a.toLocaleLowerCase() === b.toLocaleLowerCase()
}

export function isEnglishLevel(value: unknown): value is EnglishLevel {
  return typeof value === 'string' && (ENGLISH_LEVELS as readonly string[]).includes(value)
}

export function createLearningProfileId(prefix: 'obs' | 'focus'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// ---------------------------------------------------------------------------
// Reading stored values. Tolerant: a damaged entry is dropped, never thrown on.
// ---------------------------------------------------------------------------

export function sanitizeEnglishLevel(raw: unknown, fallbackIso: string): StudentEnglishLevel | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  if (!isEnglishLevel(row.level)) return undefined
  const note = cleanText(row.note).slice(0, LEARNING_PROFILE_LIMITS.levelNoteMax)
  return {
    level: row.level,
    ...(note ? { note } : {}),
    updatedAt: isIso(row.updatedAt) ? row.updatedAt : fallbackIso,
  }
}

export function sanitizeObservations(raw: unknown, fallbackIso: string): StudentObservation[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: StudentObservation[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const row = entry as Record<string, unknown>
    const id = typeof row.id === 'string' ? row.id.trim() : ''
    const text = cleanText(row.text).slice(0, LEARNING_PROFILE_LIMITS.textMax)
    if (!id || !text || seen.has(id)) continue
    seen.add(id)
    const createdAt = isIso(row.createdAt) ? row.createdAt : fallbackIso
    out.push({ id, text, createdAt, updatedAt: isIso(row.updatedAt) ? row.updatedAt : createdAt })
    if (out.length >= LEARNING_PROFILE_LIMITS.storedMax) break
  }
  return out
}

export function sanitizeFocusAreas(raw: unknown, fallbackIso: string): StudentFocusArea[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: StudentFocusArea[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const row = entry as Record<string, unknown>
    const id = typeof row.id === 'string' ? row.id.trim() : ''
    const text = cleanText(row.text).slice(0, LEARNING_PROFILE_LIMITS.textMax)
    if (!id || !text || seen.has(id)) continue
    seen.add(id)
    // An unreadable status stays visible as active. Hiding it would lose it quietly.
    const status: FocusAreaStatus = row.status === 'resolved' ? 'resolved' : 'active'
    const createdAt = isIso(row.createdAt) ? row.createdAt : fallbackIso
    const updatedAt = isIso(row.updatedAt) ? row.updatedAt : createdAt
    out.push({
      id,
      text,
      status,
      createdAt,
      updatedAt,
      ...(status === 'resolved' ? { resolvedAt: isIso(row.resolvedAt) ? row.resolvedAt : updatedAt } : {}),
    })
    if (out.length >= LEARNING_PROFILE_LIMITS.storedMax) break
  }
  return out
}

export function sanitizeLearningProgram(raw: unknown, fallbackIso: string): StudentLearningProgram | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const series = cleanText(row.series)
  if (!series) return undefined
  const grade = cleanText(row.grade)
  return {
    series,
    ...(grade ? { grade } : {}),
    updatedAt: isIso(row.updatedAt) ? row.updatedAt : fallbackIso,
  }
}

/** Read-only, cleaned copy of the four profile fields. Does not change the record. */
export function readLearningProfile(student: ProfileRecord & { updatedAt?: string; createdAt?: string }): {
  learningProgram: StudentLearningProgram | undefined
  englishLevel: StudentEnglishLevel | undefined
  observations: StudentObservation[]
  focusAreas: StudentFocusArea[]
} {
  const fallbackIso = student.updatedAt ?? student.createdAt ?? new Date(0).toISOString()
  return {
    learningProgram: sanitizeLearningProgram(student.learningProgram, fallbackIso),
    englishLevel: sanitizeEnglishLevel(student.englishLevel, fallbackIso),
    observations: sanitizeObservations(student.learningObservations, fallbackIso),
    focusAreas: sanitizeFocusAreas(student.focusAreas, fallbackIso),
  }
}

export function activeFocusAreas(student: ProfileRecord & { updatedAt?: string }): StudentFocusArea[] {
  return readLearningProfile(student).focusAreas.filter((area) => area.status === 'active')
}

export function resolvedFocusAreas(student: ProfileRecord & { updatedAt?: string }): StudentFocusArea[] {
  return readLearningProfile(student)
    .focusAreas.filter((area) => area.status === 'resolved')
    .sort((a, b) => (b.resolvedAt ?? b.updatedAt).localeCompare(a.resolvedAt ?? a.updatedAt))
}

// ---------------------------------------------------------------------------
// Changes. Each returns a new record, leaves every other field untouched and
// leaves the input as it was. An empty list or a cleared value removes the key,
// so a student with nothing set looks like a student that never had a profile.
// ---------------------------------------------------------------------------

function write(student: StudentRecord, patch: Partial<ProfileRecord>, nowIso: string): StudentRecord {
  const next: StudentRecord = { ...student, updatedAt: nowIso }
  for (const [key, value] of Object.entries(patch) as Array<[keyof ProfileRecord, unknown]>) {
    const empty = value === undefined || (Array.isArray(value) && value.length === 0)
    if (empty) delete next[key]
    else (next as unknown as Record<string, unknown>)[key] = value
  }
  return next
}

function validateText(raw: unknown): { ok: true; text: string } | { ok: false; error: string } {
  const text = cleanText(raw)
  if (!text) return { ok: false, error: LEARNING_PROFILE_ERRORS.textRequired }
  if (text.length > LEARNING_PROFILE_LIMITS.textMax) return { ok: false, error: LEARNING_PROFILE_ERRORS.textLong }
  return { ok: true, text }
}

export function setStudentEnglishLevel(
  student: StudentRecord,
  input: { level: EnglishLevel | null; note?: string },
  nowIso: string,
): LearningProfileResult {
  const current = sanitizeEnglishLevel(student.englishLevel, student.updatedAt)
  if (input.level === null) {
    if (!student.englishLevel) return { ok: true, student }
    return { ok: true, student: write(student, { englishLevel: undefined }, nowIso) }
  }
  if (!isEnglishLevel(input.level)) return { ok: false, error: LEARNING_PROFILE_ERRORS.levelInvalid }
  const note = cleanText(input.note ?? current?.note ?? '')
  if (note.length > LEARNING_PROFILE_LIMITS.levelNoteMax) {
    return { ok: false, error: LEARNING_PROFILE_ERRORS.levelNoteLong }
  }
  if (current && current.level === input.level && (current.note ?? '') === note) {
    return { ok: true, student }
  }
  const englishLevel: StudentEnglishLevel = {
    level: input.level,
    ...(note ? { note } : {}),
    updatedAt: nowIso,
  }
  return { ok: true, student: write(student, { englishLevel }, nowIso) }
}

export function addStudentObservation(
  student: StudentRecord,
  textInput: string,
  nowIso: string,
  makeId: () => string = () => createLearningProfileId('obs'),
): LearningProfileResult {
  const checked = validateText(textInput)
  if (!checked.ok) return checked
  const list = sanitizeObservations(student.learningObservations, student.updatedAt)
  if (list.length >= LEARNING_PROFILE_LIMITS.observationsMax) {
    return { ok: false, error: LEARNING_PROFILE_ERRORS.observationsFull }
  }
  if (list.some((row) => sameText(row.text, checked.text))) {
    return { ok: false, error: LEARNING_PROFILE_ERRORS.duplicate }
  }
  const row: StudentObservation = { id: makeId(), text: checked.text, createdAt: nowIso, updatedAt: nowIso }
  return { ok: true, student: write(student, { learningObservations: [...list, row] }, nowIso) }
}

export function updateStudentObservation(
  student: StudentRecord,
  id: string,
  textInput: string,
  nowIso: string,
): LearningProfileResult {
  const checked = validateText(textInput)
  if (!checked.ok) return checked
  const list = sanitizeObservations(student.learningObservations, student.updatedAt)
  const target = list.find((row) => row.id === id)
  if (!target) return { ok: false, error: LEARNING_PROFILE_ERRORS.notFound }
  if (target.text === checked.text) return { ok: true, student }
  if (list.some((row) => row.id !== id && sameText(row.text, checked.text))) {
    return { ok: false, error: LEARNING_PROFILE_ERRORS.duplicate }
  }
  const next = list.map((row) => (row.id === id ? { ...row, text: checked.text, updatedAt: nowIso } : row))
  return { ok: true, student: write(student, { learningObservations: next }, nowIso) }
}

export function removeStudentObservation(student: StudentRecord, id: string, nowIso: string): LearningProfileResult {
  const list = sanitizeObservations(student.learningObservations, student.updatedAt)
  if (!list.some((row) => row.id === id)) return { ok: false, error: LEARNING_PROFILE_ERRORS.notFound }
  return {
    ok: true,
    student: write(student, { learningObservations: list.filter((row) => row.id !== id) }, nowIso),
  }
}

export function addStudentFocusArea(
  student: StudentRecord,
  textInput: string,
  nowIso: string,
  makeId: () => string = () => createLearningProfileId('focus'),
): LearningProfileResult {
  const checked = validateText(textInput)
  if (!checked.ok) return checked
  const list = sanitizeFocusAreas(student.focusAreas, student.updatedAt)
  if (list.filter((row) => row.status === 'active').length >= LEARNING_PROFILE_LIMITS.activeFocusMax) {
    return { ok: false, error: LEARNING_PROFILE_ERRORS.focusFull }
  }
  if (list.some((row) => row.status === 'active' && sameText(row.text, checked.text))) {
    return { ok: false, error: LEARNING_PROFILE_ERRORS.duplicate }
  }
  const row: StudentFocusArea = {
    id: makeId(),
    text: checked.text,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  return { ok: true, student: write(student, { focusAreas: [...list, row] }, nowIso) }
}

export function updateStudentFocusArea(
  student: StudentRecord,
  id: string,
  textInput: string,
  nowIso: string,
): LearningProfileResult {
  const checked = validateText(textInput)
  if (!checked.ok) return checked
  const list = sanitizeFocusAreas(student.focusAreas, student.updatedAt)
  const target = list.find((row) => row.id === id)
  if (!target) return { ok: false, error: LEARNING_PROFILE_ERRORS.notFound }
  if (target.text === checked.text) return { ok: true, student }
  if (list.some((row) => row.id !== id && row.status === target.status && sameText(row.text, checked.text))) {
    return { ok: false, error: LEARNING_PROFILE_ERRORS.duplicate }
  }
  const next = list.map((row) => (row.id === id ? { ...row, text: checked.text, updatedAt: nowIso } : row))
  return { ok: true, student: write(student, { focusAreas: next }, nowIso) }
}

/** Resolve a focus area (it stays as history) or bring a resolved one back. */
export function setStudentFocusAreaStatus(
  student: StudentRecord,
  id: string,
  status: FocusAreaStatus,
  nowIso: string,
): LearningProfileResult {
  if (!(FOCUS_AREA_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: LEARNING_PROFILE_ERRORS.statusInvalid }
  }
  const list = sanitizeFocusAreas(student.focusAreas, student.updatedAt)
  const target = list.find((row) => row.id === id)
  if (!target) return { ok: false, error: LEARNING_PROFILE_ERRORS.notFound }
  if (target.status === status) return { ok: true, student }
  if (status === 'active') {
    if (list.filter((row) => row.status === 'active').length >= LEARNING_PROFILE_LIMITS.activeFocusMax) {
      return { ok: false, error: LEARNING_PROFILE_ERRORS.focusFull }
    }
    if (list.some((row) => row.status === 'active' && sameText(row.text, target.text))) {
      return { ok: false, error: LEARNING_PROFILE_ERRORS.duplicate }
    }
  }
  const next = list.map((row): StudentFocusArea => {
    if (row.id !== id) return row
    const { resolvedAt: _drop, ...rest } = row
    return status === 'resolved'
      ? { ...rest, status, updatedAt: nowIso, resolvedAt: nowIso }
      : { ...rest, status, updatedAt: nowIso }
  })
  return { ok: true, student: write(student, { focusAreas: next }, nowIso) }
}

export function removeStudentFocusArea(student: StudentRecord, id: string, nowIso: string): LearningProfileResult {
  const list = sanitizeFocusAreas(student.focusAreas, student.updatedAt)
  if (!list.some((row) => row.id === id)) return { ok: false, error: LEARNING_PROFILE_ERRORS.notFound }
  return { ok: true, student: write(student, { focusAreas: list.filter((row) => row.id !== id) }, nowIso) }
}

/** `null` goes back to reading the program from the assigned books. */
export function setStudentLearningProgram(
  student: StudentRecord,
  input: { series: string; grade?: string } | null,
  nowIso: string,
): LearningProfileResult {
  if (input === null) {
    if (!student.learningProgram) return { ok: true, student }
    return { ok: true, student: write(student, { learningProgram: undefined }, nowIso) }
  }
  const series = cleanText(input.series)
  if (!series) return { ok: false, error: LEARNING_PROFILE_ERRORS.programInvalid }
  const grade = cleanText(input.grade)
  const current = sanitizeLearningProgram(student.learningProgram, student.updatedAt)
  if (current && current.series === series && (current.grade ?? '') === grade) return { ok: true, student }
  const learningProgram: StudentLearningProgram = {
    series,
    ...(grade ? { grade } : {}),
    updatedAt: nowIso,
  }
  return { ok: true, student: write(student, { learningProgram }, nowIso) }
}

// ---------------------------------------------------------------------------
// Learning Program view: read from the existing library and assignments.
// ---------------------------------------------------------------------------

export interface LearningProgramMaterial {
  bookId: string
  title: string
  role?: string
  assigned: boolean
  /** Only when assigned. Missing in the record means in class. */
  status?: StudentBookAssignmentStatus
}

export interface LearningProgramView {
  /** `chosen`: the teacher picked it. `inferred`: read from the assigned books. */
  source: 'chosen' | 'inferred'
  series: string
  grade?: string
  label: string
  /** Library books of this series and grade. Empty until the library has loaded. */
  materials: LearningProgramMaterial[]
  /** Assigned books that belong to another series or grade. */
  otherAssigned: Array<{ bookId: string; title: string }>
}

export interface LearningProgramChoice {
  series: string
  grade?: string
  label: string
  bookCount: number
}

export function formatLearningProgramLabel(series: string, grade?: string): string {
  const name = series.trim()
  const gradeText = grade?.trim() ? formatBookGradeChipLabel(grade.trim()) : ''
  return gradeText ? `${name} · ${gradeText}` : name
}

function roleOrder(role: string | undefined): number {
  if (!role) return 999
  const index = (BOOK_ROLE_PRESETS as readonly string[]).indexOf(role)
  return index >= 0 ? index : 500
}

function programKey(book: BookRecord): { series: string; grade?: string } {
  const identity = resolveBookCatalogIdentity(book)
  return { series: identity.series, ...(identity.grade ? { grade: identity.grade } : {}) }
}

function assignmentStatus(student: StudentRecord, bookId: string): StudentBookAssignmentStatus {
  return student.bookAssignmentStatus?.[bookId] ?? 'in_class'
}

/** Series and grade pairs the library actually has. These are the only choices. */
export function listLearningProgramChoices(books: readonly BookRecord[]): LearningProgramChoice[] {
  const facets = listBookPickerFacets([...books])
  const choices: LearningProgramChoice[] = []
  for (const series of facets.series) {
    for (const gradeKey of facets.gradesBySeries[series] ?? []) {
      const grade = gradeKey === BOOK_PICKER_UNLABELED_GRADE ? undefined : gradeKey
      const bookCount = books.filter((book) => {
        const key = programKey(book)
        return key.series === series && (key.grade ?? undefined) === grade
      }).length
      choices.push({ series, ...(grade ? { grade } : {}), label: formatLearningProgramLabel(series, grade), bookCount })
    }
  }
  return choices
}

function inferProgramFromAssignments(
  student: StudentRecord,
  books: readonly BookRecord[],
): { series: string; grade?: string } | null {
  const byId = new Map(books.map((book) => [book.id, book]))
  const assigned = (student.assignedBookIds ?? [])
    .map((id) => byId.get(id))
    .filter((book): book is BookRecord => !!book)
  if (assigned.length === 0) return null
  const inClass = assigned.filter((book) => assignmentStatus(student, book.id) === 'in_class')
  const pool = inClass.length > 0 ? inClass : assigned
  const lastTaught = student.lastTaughtBookId
    ? pool.find((book) => book.id === student.lastTaughtBookId)
    : undefined
  return programKey(lastTaught ?? pool[0]!)
}

/**
 * The student's one main learning program. A teacher's choice wins. Otherwise it
 * is read from the assigned books: the book taught most recently, else the first
 * book in class. Returns null when there is nothing to read it from.
 */
export function resolveLearningProgram(
  student: StudentRecord,
  books: readonly BookRecord[] | null,
): LearningProgramView | null {
  const chosen = sanitizeLearningProgram(student.learningProgram, student.updatedAt)
  const base = chosen
    ? { source: 'chosen' as const, series: chosen.series, grade: chosen.grade }
    : books
      ? (() => {
          const inferred = inferProgramFromAssignments(student, books)
          return inferred ? { source: 'inferred' as const, ...inferred } : null
        })()
      : null
  if (!base) return null

  const library = books ?? []
  const assignedIds = new Set(student.assignedBookIds ?? [])
  const materials = library
    .filter((book) => {
      const key = programKey(book)
      return key.series === base.series && (key.grade ?? undefined) === (base.grade ?? undefined)
    })
    .map((book): LearningProgramMaterial => {
      const role = resolveBookCatalogIdentity(book).role
      const assigned = assignedIds.has(book.id)
      return {
        bookId: book.id,
        title: book.title,
        ...(role ? { role } : {}),
        assigned,
        ...(assigned ? { status: assignmentStatus(student, book.id) } : {}),
      }
    })
    .sort(
      (a, b) =>
        roleOrder(a.role) - roleOrder(b.role) ||
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }),
    )
  const inProgram = new Set(materials.map((row) => row.bookId))
  const byId = new Map(library.map((book) => [book.id, book]))
  const otherAssigned = (student.assignedBookIds ?? [])
    .filter((id) => !inProgram.has(id) && byId.has(id))
    .map((id) => ({ bookId: id, title: byId.get(id)!.title }))

  return {
    source: base.source,
    series: base.series,
    ...(base.grade ? { grade: base.grade } : {}),
    label: formatLearningProgramLabel(base.series, base.grade),
    materials,
    otherAssigned,
  }
}
