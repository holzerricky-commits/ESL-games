/** Shared Extra practice sheets (reusable across students). */

export const PRACTICE_SHEET_TYPE_CHOOSE = 'choose' as const
export const PRACTICE_SHEET_TYPE_FILL = 'fill' as const
export const PRACTICE_SHEET_TYPE_GIVE = 'give' as const

export type PracticeSheetType =
  | typeof PRACTICE_SHEET_TYPE_CHOOSE
  | typeof PRACTICE_SHEET_TYPE_FILL
  | typeof PRACTICE_SHEET_TYPE_GIVE

export const PRACTICE_FOCUS_KINDS = [
  'vocabulary',
  'grammar',
  'phonics',
  'comprehension',
] as const

export type PracticeFocusKind = (typeof PRACTICE_FOCUS_KINDS)[number]

/** Type `___` (3+ underscores) in a fill sentence for the blank. */
export const PRACTICE_FILL_BLANK = '___'

const FILL_BLANK_RE = /_{3,}/g

export type PracticeChooseItem = {
  id: string
  prompt: string
  /** 2–4 choices. */
  choices: string[]
  /** Index of the one right choice. */
  correctIndex: number
}

export type PracticeFillItem = {
  id: string
  /** Sentence with exactly one `___` blank. */
  prompt: string
  /** Correct bank word for the blank. */
  answer: string
}

export type PracticeGiveItem = {
  id: string
  /** Base / cue word (e.g. go, child). */
  cue: string
  /** Form to produce (e.g. past, plural). */
  form: string
  /** Expected spoken answer (teacher reference + reveal). */
  answer: string
}

type PracticeSheetMeta = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  /** Book this sheet belongs to; null = unplaced orphan. */
  bookId: string | null
  unitId: string | null
  /** Null = unit-level (not tied to one lesson). */
  lessonId: string | null
  partId: string | null
  focusKind: PracticeFocusKind | null
  /** e.g. "be going to"; falls back to title in UI when empty. */
  focusTitle: string
}

export type PracticeChooseSheet = PracticeSheetMeta & {
  type: typeof PRACTICE_SHEET_TYPE_CHOOSE
  items: PracticeChooseItem[]
}

export type PracticeFillSheet = PracticeSheetMeta & {
  type: typeof PRACTICE_SHEET_TYPE_FILL
  items: PracticeFillItem[]
}

export type PracticeGiveSheet = PracticeSheetMeta & {
  type: typeof PRACTICE_SHEET_TYPE_GIVE
  items: PracticeGiveItem[]
}

export type PracticeSheet = PracticeChooseSheet | PracticeFillSheet | PracticeGiveSheet

export type PracticeItemResult = 'hit' | 'miss'

/** Last Check for one student on one sheet. */
export type PracticeSheetResult = {
  sheetId: string
  byItem: Record<string, PracticeItemResult>
  updatedAt: string
}

export type PracticeSheetsDiskPayload = {
  sheets: PracticeSheet[]
  resultsByStudent: Record<string, Record<string, PracticeSheetResult>>
}

export type PracticeSheetGrade = {
  byItem: Record<string, boolean>
  correctCount: number
  allCorrect: boolean
}

const MAX_TITLE_CHARS = 120
const MAX_FOCUS_TITLE_CHARS = 120
const MAX_PROMPT_CHARS = 400
const MAX_CHOICE_CHARS = 200
const MAX_ANSWER_CHARS = 200
const MAX_CUE_CHARS = 120
const MAX_FORM_CHARS = 80
const MIN_CHOICES = 2
const MAX_CHOICES = 4

const FOCUS_KIND_SET = new Set<string>(PRACTICE_FOCUS_KINDS)

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function int(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback
}

function cleanText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function answersMatch(a: string, b: string): boolean {
  return cleanText(a).toLowerCase() === cleanText(b).toLowerCase()
}

export function emptyPracticeSheetsDiskPayload(): PracticeSheetsDiskPayload {
  return { sheets: [], resultsByStudent: {} }
}

export function createPracticeSheetId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `ps-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function createPracticeItemId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `psi-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function isPracticeChooseSheet(sheet: PracticeSheet): sheet is PracticeChooseSheet {
  return sheet.type === PRACTICE_SHEET_TYPE_CHOOSE
}

export function isPracticeFillSheet(sheet: PracticeSheet): sheet is PracticeFillSheet {
  return sheet.type === PRACTICE_SHEET_TYPE_FILL
}

export function isPracticeGiveSheet(sheet: PracticeSheet): sheet is PracticeGiveSheet {
  return sheet.type === PRACTICE_SHEET_TYPE_GIVE
}

export function practiceSheetTypeLabel(sheet: PracticeSheet): string {
  if (sheet.type === PRACTICE_SHEET_TYPE_FILL) return 'Fill the gap'
  if (sheet.type === PRACTICE_SHEET_TYPE_GIVE) return 'Give the form'
  return 'Choose the answer'
}

export function practiceFocusKindLabel(kind: PracticeFocusKind | null | undefined): string | null {
  if (kind === 'vocabulary') return 'Vocabulary'
  if (kind === 'grammar') return 'Grammar'
  if (kind === 'phonics') return 'Phonics'
  if (kind === 'comprehension') return 'Comprehension'
  return null
}

function optionalId(value: unknown): string | null {
  const id = str(value).trim()
  return id || null
}

function sanitizePracticeFocusKind(value: unknown): PracticeFocusKind | null {
  const kind = str(value).trim().toLowerCase()
  return FOCUS_KIND_SET.has(kind) ? (kind as PracticeFocusKind) : null
}

export type PracticeSheetPlaceFields = {
  bookId: string | null
  unitId: string | null
  lessonId: string | null
  partId: string | null
  focusKind: PracticeFocusKind | null
  focusTitle: string
}

export function emptyPracticeSheetPlaceFields(): PracticeSheetPlaceFields {
  return {
    bookId: null,
    unitId: null,
    lessonId: null,
    partId: null,
    focusKind: null,
    focusTitle: '',
  }
}

export function sanitizePracticeSheetPlaceFields(
  raw: Partial<PracticeSheetPlaceFields> | Record<string, unknown> | null | undefined,
): PracticeSheetPlaceFields {
  if (!raw || typeof raw !== 'object') return emptyPracticeSheetPlaceFields()
  const o = raw as Record<string, unknown>
  let bookId = optionalId(o.bookId)
  let unitId = optionalId(o.unitId)
  // Unit without book is meaningless — drop both.
  if (!bookId) unitId = null
  if (!unitId) {
    return {
      bookId,
      unitId: null,
      lessonId: null,
      partId: null,
      focusKind: sanitizePracticeFocusKind(o.focusKind),
      focusTitle: cleanText(str(o.focusTitle)).slice(0, MAX_FOCUS_TITLE_CHARS),
    }
  }
  return {
    bookId,
    unitId,
    lessonId: optionalId(o.lessonId),
    partId: optionalId(o.partId),
    focusKind: sanitizePracticeFocusKind(o.focusKind),
    focusTitle: cleanText(str(o.focusTitle)).slice(0, MAX_FOCUS_TITLE_CHARS),
  }
}

/** Display focus title; falls back to sheet title when focusTitle is blank. */
export function practiceSheetFocusTitle(sheet: PracticeSheet): string {
  return sheet.focusTitle.trim() || sheet.title
}

/**
 * Quiet list subtitle bits for place/focus (caller joins with type / counts).
 * `resolve` may supply human unit/lesson titles; ids are fine when missing.
 */
export function practiceSheetPlaceLabel(
  sheet: PracticeSheet,
  resolve?: {
    unitTitle?: string | null
    lessonTitle?: string | null
  },
): string {
  const bits: string[] = []
  const kindLabel = practiceFocusKindLabel(sheet.focusKind)
  if (kindLabel) bits.push(kindLabel)
  const focus = sheet.focusTitle.trim()
  if (focus && focus.toLowerCase() !== sheet.title.trim().toLowerCase()) {
    bits.push(focus)
  } else if (focus && !kindLabel) {
    bits.push(focus)
  }
  if (!sheet.bookId || !sheet.unitId) {
    if (bits.length === 0) return 'Unplaced'
    bits.push('Unplaced')
    return bits.join(' · ')
  }
  const unitBit = resolve?.unitTitle?.trim() || 'This unit'
  if (sheet.lessonId) {
    const lessonBit = resolve?.lessonTitle?.trim() || 'This lesson'
    bits.push(`${unitBit} · ${lessonBit}`)
  } else {
    bits.push(unitBit)
  }
  return bits.join(' · ')
}

export function sheetsForUnit(
  sheets: readonly PracticeSheet[],
  bookId: string,
  unitId: string,
): PracticeSheet[] {
  const bid = bookId.trim()
  const uid = unitId.trim()
  if (!bid || !uid) return []
  return sheets.filter((sheet) => sheet.bookId === bid && sheet.unitId === uid)
}

/** Orphans + sheets from other units (for “Other sheets” under the unit path). */
export function sheetsOutsideUnit(
  sheets: readonly PracticeSheet[],
  bookId: string,
  unitId: string,
): PracticeSheet[] {
  const bid = bookId.trim()
  const uid = unitId.trim()
  if (!bid || !uid) return [...sheets]
  return sheets.filter((sheet) => sheet.bookId !== bid || sheet.unitId !== uid)
}

export function sheetsMissingPlace(sheets: readonly PracticeSheet[]): PracticeSheet[] {
  return sheets.filter((sheet) => !sheet.bookId || !sheet.unitId)
}

/** Give item form that marks an outline-drafted empty path shell. */
export const PRACTICE_SHELL_FORM = 'shell' as const

const FOCUS_KIND_PATH_ORDER: Record<PracticeFocusKind, number> = {
  vocabulary: 0,
  grammar: 1,
  phonics: 2,
  comprehension: 3,
}

function focusKindPathRank(kind: PracticeFocusKind | null): number {
  if (!kind) return 99
  return FOCUS_KIND_PATH_ORDER[kind] ?? 99
}

/** Optional unit outline so path order follows lessons → parts. */
export type UnitPathLessonOutline = {
  id: string
  parts?: readonly { id: string }[] | null
}

/**
 * True when a Give sheet is still an outline shell (only `shell` form items).
 */
export function isPracticeSheetShell(sheet: PracticeSheet): boolean {
  if (!isPracticeGiveSheet(sheet)) return false
  if (sheet.items.length === 0) return true
  return sheet.items.every((item) => item.form === PRACTICE_SHELL_FORM)
}

/**
 * Order for a unit path: unit-level (no lesson) first, then outline lesson/part
 * order when provided, else lessonId + focus kind + title.
 */
export function sortSheetsForUnitPath(
  sheets: readonly PracticeSheet[],
  lessons?: readonly UnitPathLessonOutline[] | null,
): PracticeSheet[] {
  const lessonRank = new Map<string, number>()
  const partRank = new Map<string, number>()
  if (lessons) {
    lessons.forEach((lesson, lessonIndex) => {
      const lessonId = lesson.id.trim()
      if (!lessonId) return
      lessonRank.set(lessonId, lessonIndex)
      const parts = Array.isArray(lesson.parts) ? lesson.parts : []
      parts.forEach((part, partIndex) => {
        const partId = part.id.trim()
        if (!partId) return
        partRank.set(`${lessonId}\0${partId}`, partIndex)
      })
    })
  }

  return [...sheets].sort((a, b) => {
    const aLesson = a.lessonId?.trim() || ''
    const bLesson = b.lessonId?.trim() || ''
    const aUnitLevel = aLesson ? 1 : 0
    const bUnitLevel = bLesson ? 1 : 0
    if (aUnitLevel !== bUnitLevel) return aUnitLevel - bUnitLevel

    if (lessonRank.size > 0) {
      const aLi = aLesson ? (lessonRank.get(aLesson) ?? 10_000) : -1
      const bLi = bLesson ? (lessonRank.get(bLesson) ?? 10_000) : -1
      if (aLi !== bLi) return aLi - bLi
      const aPart = a.partId?.trim() || ''
      const bPart = b.partId?.trim() || ''
      const aPi = aPart ? (partRank.get(`${aLesson}\0${aPart}`) ?? 10_000) : -1
      const bPi = bPart ? (partRank.get(`${bLesson}\0${bPart}`) ?? 10_000) : -1
      if (aPi !== bPi) return aPi - bPi
    } else if (aLesson !== bLesson) {
      return aLesson.localeCompare(bLesson)
    }

    const kindDiff = focusKindPathRank(a.focusKind) - focusKindPathRank(b.focusKind)
    if (kindDiff !== 0) return kindDiff
    const focusA = practiceSheetFocusTitle(a)
    const focusB = practiceSheetFocusTitle(b)
    if (focusA !== focusB) return focusA.localeCompare(focusB)
    return a.title.localeCompare(b.title)
  })
}

/** WELCOME / path row label: optional kind · focus title. */
export function practiceSheetWelcomeLabel(sheet: PracticeSheet): string {
  const kind = practiceFocusKindLabel(sheet.focusKind)
  const focus = practiceSheetFocusTitle(sheet)
  return kind ? `${kind} · ${focus}` : focus
}

export function countPracticeFillBlanks(prompt: string): number {
  const matches = prompt.match(FILL_BLANK_RE)
  return matches?.length ?? 0
}

export type PracticeFillPromptPart = { type: 'text'; value: string } | { type: 'blank' }

export function splitPracticeFillPrompt(prompt: string): PracticeFillPromptPart[] {
  const parts: PracticeFillPromptPart[] = []
  const re = /_{3,}/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = re.exec(prompt))) {
    if (match.index > last) {
      parts.push({ type: 'text', value: prompt.slice(last, match.index) })
    }
    parts.push({ type: 'blank' })
    last = match.index + match[0].length
  }
  if (last < prompt.length) parts.push({ type: 'text', value: prompt.slice(last) })
  if (parts.length === 0) parts.push({ type: 'text', value: prompt })
  return parts
}

/** Unique answers on a fill sheet (case-insensitive dedupe, first casing kept). */
export function derivePracticeFillWordBank(sheet: PracticeFillSheet): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of sheet.items) {
    const word = cleanText(item.answer)
    if (!word) continue
    const key = word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(word)
  }
  return out
}

/** Preview bank from draft answers (same dedupe rules). */
export function derivePracticeFillWordBankFromAnswers(answers: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const entry of answers) {
    const word = cleanText(entry)
    if (!word) continue
    const key = word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(word)
  }
  return out
}

export function sanitizePracticeChooseItem(raw: unknown): PracticeChooseItem | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = str(o.id).trim()
  const prompt = cleanText(str(o.prompt)).slice(0, MAX_PROMPT_CHARS)
  if (!id || !prompt) return null
  const rawChoices = Array.isArray(o.choices) ? o.choices : []
  const choices: string[] = []
  for (const entry of rawChoices) {
    const choice = cleanText(str(entry)).slice(0, MAX_CHOICE_CHARS)
    if (!choice) continue
    choices.push(choice)
    if (choices.length >= MAX_CHOICES) break
  }
  if (choices.length < MIN_CHOICES) return null
  const correctIndex = int(o.correctIndex, -1)
  if (correctIndex < 0 || correctIndex >= choices.length) return null
  return { id, prompt, choices, correctIndex }
}

export function sanitizePracticeFillItem(raw: unknown): PracticeFillItem | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = str(o.id).trim()
  const prompt = cleanText(str(o.prompt)).slice(0, MAX_PROMPT_CHARS)
  const answer = cleanText(str(o.answer)).slice(0, MAX_ANSWER_CHARS)
  if (!id || !prompt || !answer) return null
  if (countPracticeFillBlanks(prompt) !== 1) return null
  return { id, prompt, answer }
}

export function sanitizePracticeGiveItem(raw: unknown): PracticeGiveItem | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = str(o.id).trim()
  const cue = cleanText(str(o.cue)).slice(0, MAX_CUE_CHARS)
  const form = cleanText(str(o.form)).slice(0, MAX_FORM_CHARS)
  const answer = cleanText(str(o.answer)).slice(0, MAX_ANSWER_CHARS)
  if (!id || !cue || !form || !answer) return null
  return { id, cue, form, answer }
}

export function sanitizePracticeSheet(raw: unknown): PracticeSheet | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = str(o.id).trim()
  const title = cleanText(str(o.title)).slice(0, MAX_TITLE_CHARS)
  if (!id || !title) return null
  const rawItems = Array.isArray(o.items) ? o.items : []
  const createdAt = str(o.createdAt) || new Date().toISOString()
  const updatedAt = str(o.updatedAt) || createdAt
  const place = sanitizePracticeSheetPlaceFields(o)

  if (o.type === PRACTICE_SHEET_TYPE_FILL) {
    const items = rawItems
      .map(sanitizePracticeFillItem)
      .filter((item): item is PracticeFillItem => item != null)
    if (items.length === 0) return null
    return { id, type: PRACTICE_SHEET_TYPE_FILL, title, items, createdAt, updatedAt, ...place }
  }

  if (o.type === PRACTICE_SHEET_TYPE_GIVE) {
    const items = rawItems
      .map(sanitizePracticeGiveItem)
      .filter((item): item is PracticeGiveItem => item != null)
    if (items.length === 0) return null
    return { id, type: PRACTICE_SHEET_TYPE_GIVE, title, items, createdAt, updatedAt, ...place }
  }

  if (o.type !== PRACTICE_SHEET_TYPE_CHOOSE) return null
  const items = rawItems
    .map(sanitizePracticeChooseItem)
    .filter((item): item is PracticeChooseItem => item != null)
  if (items.length === 0) return null
  return { id, type: PRACTICE_SHEET_TYPE_CHOOSE, title, items, createdAt, updatedAt, ...place }
}

function sanitizePracticeSheetResult(
  raw: unknown,
  sheetId: string,
  knownItemIds: ReadonlySet<string>,
): PracticeSheetResult | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = str(o.sheetId).trim() || sheetId
  if (id !== sheetId) return null
  const rawByItem = o.byItem
  if (!rawByItem || typeof rawByItem !== 'object' || Array.isArray(rawByItem)) return null
  const byItem: Record<string, PracticeItemResult> = {}
  for (const [itemId, value] of Object.entries(rawByItem as Record<string, unknown>)) {
    if (!knownItemIds.has(itemId)) continue
    if (value === 'hit' || value === 'miss') byItem[itemId] = value
  }
  if (Object.keys(byItem).length === 0) return null
  return {
    sheetId,
    byItem,
    updatedAt: str(o.updatedAt) || new Date().toISOString(),
  }
}

/** Drop results for unknown sheets / items; drop empty student maps. */
export function prunePracticeSheetResults(
  sheets: readonly PracticeSheet[],
  resultsByStudent: Record<string, Record<string, PracticeSheetResult>>,
): Record<string, Record<string, PracticeSheetResult>> {
  const sheetById = new Map(sheets.map((sheet) => [sheet.id, sheet]))
  const out: Record<string, Record<string, PracticeSheetResult>> = {}
  for (const [studentId, bySheet] of Object.entries(resultsByStudent)) {
    const sid = studentId.trim()
    if (!sid || !bySheet || typeof bySheet !== 'object') continue
    const nextBySheet: Record<string, PracticeSheetResult> = {}
    for (const [sheetId, result] of Object.entries(bySheet)) {
      const sheet = sheetById.get(sheetId)
      if (!sheet) continue
      const known = new Set(sheet.items.map((item) => item.id))
      const cleaned = sanitizePracticeSheetResult(result, sheetId, known)
      if (cleaned) nextBySheet[sheetId] = cleaned
    }
    if (Object.keys(nextBySheet).length > 0) out[sid] = nextBySheet
  }
  return out
}

export function normalizePracticeSheetsDiskPayload(raw: unknown): PracticeSheetsDiskPayload {
  if (!raw || typeof raw !== 'object') return emptyPracticeSheetsDiskPayload()
  const o = raw as Record<string, unknown>
  const rawSheets = Array.isArray(o.sheets) ? o.sheets : []
  const seen = new Set<string>()
  const sheets: PracticeSheet[] = []
  for (const entry of rawSheets) {
    const sheet = sanitizePracticeSheet(entry)
    if (!sheet || seen.has(sheet.id)) continue
    seen.add(sheet.id)
    sheets.push(sheet)
  }
  sheets.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.title.localeCompare(b.title))

  const rawResults =
    o.resultsByStudent && typeof o.resultsByStudent === 'object' && !Array.isArray(o.resultsByStudent)
      ? (o.resultsByStudent as Record<string, Record<string, PracticeSheetResult>>)
      : {}
  return {
    sheets,
    resultsByStudent: prunePracticeSheetResults(sheets, rawResults),
  }
}

export type PracticeSheetBuildOpts = {
  id?: string
  createdAt?: string
  now?: string
} & Partial<PracticeSheetPlaceFields>

export type PracticeChooseDraft = {
  title: string
  items: Array<{
    id: string
    prompt: string
    choices: string[]
    correctIndex: number
  }>
} & Partial<PracticeSheetPlaceFields>

export type PracticeFillDraft = {
  title: string
  items: Array<{
    id: string
    prompt: string
    answer: string
  }>
} & Partial<PracticeSheetPlaceFields>

export type PracticeGiveDraft = {
  title: string
  items: Array<{
    id: string
    cue: string
    form: string
    answer: string
  }>
} & Partial<PracticeSheetPlaceFields>

/** @deprecated Prefer buildPracticeChooseSheetFromDraft. */
export type PracticeSheetDraft = PracticeChooseDraft

function resolvePlaceFromDraftAndOpts(
  draft: Partial<PracticeSheetPlaceFields>,
  opts: PracticeSheetBuildOpts,
  title: string,
): PracticeSheetPlaceFields {
  const place = sanitizePracticeSheetPlaceFields({
    bookId: draft.bookId ?? opts.bookId,
    unitId: draft.unitId ?? opts.unitId,
    lessonId: draft.lessonId ?? opts.lessonId,
    partId: draft.partId ?? opts.partId,
    focusKind: draft.focusKind ?? opts.focusKind,
    focusTitle: draft.focusTitle ?? opts.focusTitle,
  })
  if (!place.focusTitle) {
    place.focusTitle = title
  }
  return place
}

/** Builds a saveable choose sheet from editor draft fields. Returns null when nothing valid. */
export function buildPracticeChooseSheetFromDraft(
  draft: PracticeChooseDraft,
  opts: PracticeSheetBuildOpts = {},
): PracticeChooseSheet | null {
  const now = opts.now ?? new Date().toISOString()
  const title = cleanText(draft.title).slice(0, MAX_TITLE_CHARS)
  if (!title) return null
  const items: PracticeChooseItem[] = []
  for (const raw of draft.items) {
    const item = sanitizePracticeChooseItem({
      id: raw.id || createPracticeItemId(),
      prompt: raw.prompt,
      choices: raw.choices,
      correctIndex: raw.correctIndex,
    })
    if (item) items.push(item)
  }
  if (items.length === 0) return null
  const place = resolvePlaceFromDraftAndOpts(draft, opts, title)
  return {
    id: opts.id?.trim() || createPracticeSheetId(),
    type: PRACTICE_SHEET_TYPE_CHOOSE,
    title,
    items,
    createdAt: opts.createdAt || now,
    updatedAt: now,
    ...place,
  }
}

/** Builds a saveable fill sheet from editor draft fields. Returns null when nothing valid. */
export function buildPracticeFillSheetFromDraft(
  draft: PracticeFillDraft,
  opts: PracticeSheetBuildOpts = {},
): PracticeFillSheet | null {
  const now = opts.now ?? new Date().toISOString()
  const title = cleanText(draft.title).slice(0, MAX_TITLE_CHARS)
  if (!title) return null
  const items: PracticeFillItem[] = []
  for (const raw of draft.items) {
    const item = sanitizePracticeFillItem({
      id: raw.id || createPracticeItemId(),
      prompt: raw.prompt,
      answer: raw.answer,
    })
    if (item) items.push(item)
  }
  if (items.length === 0) return null
  const place = resolvePlaceFromDraftAndOpts(draft, opts, title)
  return {
    id: opts.id?.trim() || createPracticeSheetId(),
    type: PRACTICE_SHEET_TYPE_FILL,
    title,
    items,
    createdAt: opts.createdAt || now,
    updatedAt: now,
    ...place,
  }
}

/** Builds a saveable give sheet from editor draft fields. Returns null when nothing valid. */
export function buildPracticeGiveSheetFromDraft(
  draft: PracticeGiveDraft,
  opts: PracticeSheetBuildOpts = {},
): PracticeGiveSheet | null {
  const now = opts.now ?? new Date().toISOString()
  const title = cleanText(draft.title).slice(0, MAX_TITLE_CHARS)
  if (!title) return null
  const items: PracticeGiveItem[] = []
  for (const raw of draft.items) {
    const item = sanitizePracticeGiveItem({
      id: raw.id || createPracticeItemId(),
      cue: raw.cue,
      form: raw.form,
      answer: raw.answer,
    })
    if (item) items.push(item)
  }
  if (items.length === 0) return null
  const place = resolvePlaceFromDraftAndOpts(draft, opts, title)
  return {
    id: opts.id?.trim() || createPracticeSheetId(),
    type: PRACTICE_SHEET_TYPE_GIVE,
    title,
    items,
    createdAt: opts.createdAt || now,
    updatedAt: now,
    ...place,
  }
}

/** Builds a saveable choose sheet from editor draft fields. Returns null when nothing valid. */
export function buildPracticeSheetFromDraft(
  draft: PracticeChooseDraft,
  opts: PracticeSheetBuildOpts = {},
): PracticeChooseSheet | null {
  return buildPracticeChooseSheetFromDraft(draft, opts)
}

export function upsertPracticeSheet(
  sheets: readonly PracticeSheet[],
  sheet: PracticeSheet,
): PracticeSheet[] {
  const index = sheets.findIndex((entry) => entry.id === sheet.id)
  if (index < 0) return [sheet, ...sheets]
  const next = [...sheets]
  next[index] = sheet
  next.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.title.localeCompare(b.title))
  return next
}

export function removePracticeSheet(
  sheets: readonly PracticeSheet[],
  sheetId: string,
): PracticeSheet[] {
  return sheets.filter((sheet) => sheet.id !== sheetId)
}

/** After deleting a sheet, drop its results for every student. */
export function removePracticeSheetResults(
  resultsByStudent: Record<string, Record<string, PracticeSheetResult>>,
  sheetId: string,
): Record<string, Record<string, PracticeSheetResult>> {
  const id = sheetId.trim()
  if (!id) return resultsByStudent
  const out: Record<string, Record<string, PracticeSheetResult>> = {}
  for (const [studentId, bySheet] of Object.entries(resultsByStudent)) {
    if (!(id in bySheet)) {
      out[studentId] = bySheet
      continue
    }
    const next = { ...bySheet }
    delete next[id]
    if (Object.keys(next).length > 0) out[studentId] = next
  }
  return out
}

export function setPracticeSheetResultForStudent(
  resultsByStudent: Record<string, Record<string, PracticeSheetResult>>,
  studentId: string,
  result: PracticeSheetResult,
): Record<string, Record<string, PracticeSheetResult>> {
  const sid = studentId.trim()
  if (!sid || Object.keys(result.byItem).length === 0) return resultsByStudent
  const prev = resultsByStudent[sid] ?? {}
  return {
    ...resultsByStudent,
    [sid]: {
      ...prev,
      [result.sheetId]: result,
    },
  }
}

/** Drop one student’s result for one sheet (Try again on Give the form). */
export function clearPracticeSheetResultForStudent(
  resultsByStudent: Record<string, Record<string, PracticeSheetResult>>,
  studentId: string,
  sheetId: string,
): Record<string, Record<string, PracticeSheetResult>> {
  const sid = studentId.trim()
  const id = sheetId.trim()
  if (!sid || !id) return resultsByStudent
  const bySheet = resultsByStudent[sid]
  if (!bySheet || !(id in bySheet)) return resultsByStudent
  const nextBySheet = { ...bySheet }
  delete nextBySheet[id]
  if (Object.keys(nextBySheet).length === 0) {
    const out = { ...resultsByStudent }
    delete out[sid]
    return out
  }
  return { ...resultsByStudent, [sid]: nextBySheet }
}

export function getPracticeSheetResultForStudent(
  resultsByStudent: Record<string, Record<string, PracticeSheetResult>>,
  studentId: string,
  sheetId: string,
): PracticeSheetResult | null {
  const sid = studentId.trim()
  const id = sheetId.trim()
  if (!sid || !id) return null
  return resultsByStudent[sid]?.[id] ?? null
}

/**
 * Merge one item’s hit/miss into a result (Give the form Right/Again).
 * Drops marks for item ids that are no longer on the sheet.
 */
export function mergePracticeSheetItemMark(
  sheet: PracticeSheet,
  prev: PracticeSheetResult | null,
  itemId: string,
  mark: PracticeItemResult,
  now?: string,
): PracticeSheetResult | null {
  const id = itemId.trim()
  if (!id || (mark !== 'hit' && mark !== 'miss')) return null
  if (!sheet.items.some((item) => item.id === id)) return null
  const known = new Set(sheet.items.map((item) => item.id))
  const byItem: Record<string, PracticeItemResult> = {}
  if (prev) {
    for (const [key, value] of Object.entries(prev.byItem)) {
      if (!known.has(key)) continue
      if (value === 'hit' || value === 'miss') byItem[key] = value
    }
  }
  byItem[id] = mark
  return {
    sheetId: sheet.id,
    byItem,
    updatedAt: now ?? new Date().toISOString(),
  }
}

/** Marks for Give the form play — hit/miss per item, or null if unmarked. */
export type PracticeGiveMarks = Record<string, PracticeItemResult | null>

export function emptyPracticeGiveMarks(sheet: PracticeGiveSheet): PracticeGiveMarks {
  const out: PracticeGiveMarks = {}
  for (const item of sheet.items) out[item.id] = null
  return out
}

export function restorePracticeGiveFromResult(
  sheet: PracticeGiveSheet,
  result: PracticeSheetResult | null,
): PracticeGiveMarks {
  const marks = emptyPracticeGiveMarks(sheet)
  if (!result) return marks
  for (const item of sheet.items) {
    const mark = result.byItem[item.id]
    if (mark === 'hit' || mark === 'miss') marks[item.id] = mark
  }
  return marks
}

export function practiceGiveMarksSummary(
  sheet: PracticeGiveSheet,
  marks: PracticeGiveMarks,
): { correctCount: number; markedCount: number; allMarked: boolean } {
  let correctCount = 0
  let markedCount = 0
  for (const item of sheet.items) {
    const mark = marks[item.id]
    if (mark !== 'hit' && mark !== 'miss') continue
    markedCount += 1
    if (mark === 'hit') correctCount += 1
  }
  return {
    correctCount,
    markedCount,
    allMarked: sheet.items.length > 0 && markedCount === sheet.items.length,
  }
}

export type PracticeChooseSelections = Record<string, number | null>
export type PracticeFillSelections = Record<string, string | null>

export function emptyPracticeChooseSelections(sheet: PracticeChooseSheet): PracticeChooseSelections {
  const out: PracticeChooseSelections = {}
  for (const item of sheet.items) out[item.id] = null
  return out
}

export function emptyPracticeFillSelections(sheet: PracticeFillSheet): PracticeFillSelections {
  const out: PracticeFillSelections = {}
  for (const item of sheet.items) out[item.id] = null
  return out
}

export function gradePracticeChooseSelections(
  sheet: PracticeChooseSheet,
  selections: PracticeChooseSelections,
): PracticeSheetGrade {
  const byItem: Record<string, boolean> = {}
  let correctCount = 0
  for (const item of sheet.items) {
    const pick = selections[item.id]
    const ok = pick === item.correctIndex
    byItem[item.id] = ok
    if (ok) correctCount += 1
  }
  return {
    byItem,
    correctCount,
    allCorrect: sheet.items.length > 0 && correctCount === sheet.items.length,
  }
}

export function gradePracticeFillSelections(
  sheet: PracticeFillSheet,
  selections: PracticeFillSelections,
): PracticeSheetGrade {
  const byItem: Record<string, boolean> = {}
  let correctCount = 0
  for (const item of sheet.items) {
    const pick = selections[item.id]
    const ok = typeof pick === 'string' && answersMatch(pick, item.answer)
    byItem[item.id] = ok
    if (ok) correctCount += 1
  }
  return {
    byItem,
    correctCount,
    allCorrect: sheet.items.length > 0 && correctCount === sheet.items.length,
  }
}

/** Build a persistable result from a graded Check. */
export function practiceSheetResultFromGrade(
  sheet: PracticeSheet,
  grade: { byItem: Record<string, boolean> },
  now?: string,
): PracticeSheetResult {
  const byItem: Record<string, PracticeItemResult> = {}
  for (const item of sheet.items) {
    const ok = grade.byItem[item.id]
    if (ok === true) byItem[item.id] = 'hit'
    else if (ok === false) byItem[item.id] = 'miss'
  }
  return {
    sheetId: sheet.id,
    byItem,
    updatedAt: now ?? new Date().toISOString(),
  }
}

/**
 * Restore choose play state from a saved result: hits show the correct choice selected;
 * misses stay unselected. Grade reflects hit/miss for items that have a result.
 */
export function restorePracticeChooseFromResult(
  sheet: PracticeChooseSheet,
  result: PracticeSheetResult | null,
): {
  selections: PracticeChooseSelections
  grade: PracticeSheetGrade | null
  checked: boolean
} {
  const selections = emptyPracticeChooseSelections(sheet)
  if (!result) return { selections, grade: null, checked: false }

  const byItem: Record<string, boolean> = {}
  let correctCount = 0
  let answered = 0
  for (const item of sheet.items) {
    const mark = result.byItem[item.id]
    if (mark === 'hit') {
      selections[item.id] = item.correctIndex
      byItem[item.id] = true
      correctCount += 1
      answered += 1
    } else if (mark === 'miss') {
      selections[item.id] = null
      byItem[item.id] = false
      answered += 1
    }
  }
  if (answered === 0) return { selections, grade: null, checked: false }
  return {
    selections,
    grade: {
      byItem,
      correctCount,
      allCorrect: answered === sheet.items.length && correctCount === sheet.items.length,
    },
    checked: true,
  }
}

/**
 * Restore fill play state from a saved result: hits show the correct answer in the gap;
 * misses stay empty.
 */
export function restorePracticeFillFromResult(
  sheet: PracticeFillSheet,
  result: PracticeSheetResult | null,
): {
  selections: PracticeFillSelections
  grade: PracticeSheetGrade | null
  checked: boolean
} {
  const selections = emptyPracticeFillSelections(sheet)
  if (!result) return { selections, grade: null, checked: false }

  const byItem: Record<string, boolean> = {}
  let correctCount = 0
  let answered = 0
  for (const item of sheet.items) {
    const mark = result.byItem[item.id]
    if (mark === 'hit') {
      selections[item.id] = item.answer
      byItem[item.id] = true
      correctCount += 1
      answered += 1
    } else if (mark === 'miss') {
      selections[item.id] = null
      byItem[item.id] = false
      answered += 1
    }
  }
  if (answered === 0) return { selections, grade: null, checked: false }
  return {
    selections,
    grade: {
      byItem,
      correctCount,
      allCorrect: answered === sheet.items.length && correctCount === sheet.items.length,
    },
    checked: true,
  }
}

export function practiceSheetResultSummary(
  sheet: PracticeSheet,
  result: PracticeSheetResult | null,
): { correctCount: number; total: number } | null {
  if (!result) return null
  let correctCount = 0
  let total = 0
  for (const item of sheet.items) {
    const mark = result.byItem[item.id]
    if (mark !== 'hit' && mark !== 'miss') continue
    total += 1
    if (mark === 'hit') correctCount += 1
  }
  if (total === 0) return null
  return { correctCount, total }
}

/** Items that are not yet a hit (miss, unmarked, or no result). */
export function practiceSheetStillToTryCount(
  sheet: PracticeSheet,
  result: PracticeSheetResult | null,
): number {
  let still = 0
  for (const item of sheet.items) {
    if (result?.byItem[item.id] === 'hit') continue
    still += 1
  }
  return still
}

/**
 * Unfinished sheet for WELCOME.
 * With bookId+unitId: first unfinished focus in unit path order.
 * Without place: most still-to-try, then newest updatedAt (legacy / Prep).
 */
export function pickPracticeSheetForWelcome(
  sheets: readonly PracticeSheet[],
  getResult: (sheetId: string) => PracticeSheetResult | null,
  place?: { bookId?: string | null; unitId?: string | null },
): { sheet: PracticeSheet; stillToTry: number } | null {
  const bid = place?.bookId?.trim() || ''
  const uid = place?.unitId?.trim() || ''
  if (bid && uid) {
    for (const sheet of sortSheetsForUnitPath(sheetsForUnit(sheets, bid, uid))) {
      if (sheet.items.length === 0) continue
      const stillToTry = practiceSheetStillToTryCount(sheet, getResult(sheet.id))
      if (stillToTry <= 0) continue
      return { sheet, stillToTry }
    }
    return null
  }

  let best: { sheet: PracticeSheet; stillToTry: number } | null = null
  for (const sheet of sheets) {
    if (sheet.items.length === 0) continue
    const stillToTry = practiceSheetStillToTryCount(sheet, getResult(sheet.id))
    if (stillToTry <= 0) continue
    if (
      !best ||
      stillToTry > best.stillToTry ||
      (stillToTry === best.stillToTry &&
        Date.parse(sheet.updatedAt) > Date.parse(best.sheet.updatedAt))
    ) {
      best = { sheet, stillToTry }
    }
  }
  return best
}

/**
 * Focus labels practised (result updated) on/after `sinceIso` — this class’s Checks.
 * Newest first; capped. When place is set, only that unit’s path counts.
 */
export function practiceSheetsPractisedSince(
  sheets: readonly PracticeSheet[],
  getResult: (sheetId: string) => PracticeSheetResult | null,
  sinceIso: string | null | undefined,
  cap = 3,
  place?: { bookId?: string | null; unitId?: string | null },
): string[] {
  const since = sinceIso ? Date.parse(sinceIso) : NaN
  if (!Number.isFinite(since)) return []
  const bid = place?.bookId?.trim() || ''
  const uid = place?.unitId?.trim() || ''
  const pool = bid && uid ? sheetsForUnit(sheets, bid, uid) : sheets
  const hits: Array<{ title: string; at: number }> = []
  for (const sheet of pool) {
    const result = getResult(sheet.id)
    if (!result) continue
    const at = Date.parse(result.updatedAt)
    if (!Number.isFinite(at) || at < since) continue
    const title = practiceSheetWelcomeLabel(sheet).trim()
    if (!title) continue
    hits.push({ title, at })
  }
  hits.sort((a, b) => b.at - a.at || a.title.localeCompare(b.title))
  const out: string[] = []
  const seen = new Set<string>()
  for (const hit of hits) {
    const key = hit.title.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(hit.title)
    if (out.length >= cap) break
  }
  return out
}

export function formatPracticeSheetsPractisedLine(titles: readonly string[]): string | null {
  if (titles.length === 0) return null
  return `Practised ${titles.join(' · ')}`
}
