/**
 * Teacher-confirmed curriculum completion.
 *
 * Scoped to one student and one lesson part (book, unit, lesson, part).
 * Stories and activities that are lesson parts use the same key.
 *
 * This store does not read last-read bookmarks, challenge-map progress,
 * session plans, or reader activity. A part changes only when a caller
 * submits an explicit confirmation (`confirmed: true`). Absence means
 * the teacher has not confirmed that part.
 *
 * Page-level completion and learning mastery are out of scope.
 */

export const CONTENT_PROGRESS_VERSION = 1 as const

/** Browser copy of the same document as content-progress.json. Backup key matches `esl_*`. */
export const CONTENT_PROGRESS_BROWSER_KEY = 'esl_content_progress_v1'

export const CONTENT_PROGRESS_STATUSES = ['in_progress', 'completed'] as const

export type ContentProgressStatus = (typeof CONTENT_PROGRESS_STATUSES)[number]

/** Confirmation channel. `reader` is an explicit mark, never a page turn. */
export const CONTENT_PROGRESS_SOURCES = ['end_class', 'reader'] as const

export type ContentProgressSource = (typeof CONTENT_PROGRESS_SOURCES)[number]

export const CONTENT_PROGRESS_ERRORS = {
  expectedBody: 'Expected a content-progress confirmation.',
  confirmationRequired: 'Teacher confirmation is required.',
  bookmarks: 'Bookmarks and page positions cannot confirm content progress.',
  plans: 'Session plans cannot confirm content progress.',
  challenge: 'Challenge progress cannot confirm curriculum content.',
  onlyExplicit: 'Only an explicit teacher confirmation can change content progress.',
  partRef: 'Expected a curriculum part reference (book, unit, lesson, and part).',
  status: 'Content progress status must be in_progress or completed.',
  source: 'Content progress source must be end_class or reader.',
  studentRequired: 'Student id is required.',
  studentInvalid: 'Student id is invalid.',
  sessionInvalid: 'Confirmed session id is invalid.',
  timeInvalid: 'Invalid confirmation time.',
  unsupportedVersion: 'Unsupported content-progress version.',
  unreadable: 'Content progress file is unreadable. It was left unchanged.',
  alreadyExists: 'Content progress already exists.',
} as const

const PART_KEY_SEPARATOR = '::'

const PLAN_ONLY_STATUSES = new Set(['not_started', 'not_reached', 'skipped', 'carried_over'])

export interface ContentProgressPartRef {
  bookId: string
  unitId: string
  lessonId: string
  partId: string
}

export interface ContentProgressRecord {
  status: ContentProgressStatus
  updatedAt: string
  source: ContentProgressSource
  confirmedInSessionId?: string
  part: ContentProgressPartRef
}

export interface ContentProgressStore {
  version: typeof CONTENT_PROGRESS_VERSION
  byStudent: Record<string, { parts: Record<string, ContentProgressRecord> }>
}

export type ContentProgressLoad =
  | { ok: true; store: ContentProgressStore }
  | { ok: false; error: string }

export type ContentProgressCommandResult =
  | {
      ok: true
      store: ContentProgressStore
      studentId: string
      partKey: string
      record: ContentProgressRecord | null
    }
  | { ok: false; error: string; httpStatus: 400 | 409 }

export function emptyContentProgressStore(): ContentProgressStore {
  return { version: CONTENT_PROGRESS_VERSION, byStudent: {} }
}

export function isContentProgressStoreEmpty(store: ContentProgressStore): boolean {
  return Object.values(store.byStudent).every((bucket) => Object.keys(bucket.parts).length === 0)
}

/**
 * True for this store, including an empty one.
 * Bookmark files, challenge-map files, and other JSON are not this document.
 */
export function isContentProgressDocument(raw: unknown): boolean {
  if (!isRecord(raw)) return false
  if (Object.keys(raw).length === 0) return true
  if (!('version' in raw) && !('byStudent' in raw)) return false
  if ('byStudent' in raw && raw.byStudent != null && !isRecord(raw.byStudent)) return false
  return true
}

export function contentProgressPartKey(part: ContentProgressPartRef): string {
  return [part.bookId, part.unitId, part.lessonId, part.partId].join(PART_KEY_SEPARATOR)
}

export function parseContentProgressStudentId(
  raw: string,
): { ok: true; studentId: string } | { ok: false; error: string } {
  const studentId = raw.trim()
  if (!studentId) return { ok: false, error: CONTENT_PROGRESS_ERRORS.studentRequired }
  if (!isStableId(studentId)) return { ok: false, error: CONTENT_PROGRESS_ERRORS.studentInvalid }
  return { ok: true, studentId }
}

/** Missing text is not passed here. Invalid JSON and other documents are refused. */
export function loadContentProgressText(raw: string): ContentProgressLoad {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return { ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable }
  }
  if (!isContentProgressDocument(parsed)) {
    return { ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable }
  }
  return parseContentProgressDocument(parsed)
}

export function parseContentProgressDocument(raw: unknown): ContentProgressLoad {
  if (raw == null) return { ok: true, store: emptyContentProgressStore() }
  if (!isRecord(raw)) return { ok: true, store: emptyContentProgressStore() }
  if ('version' in raw && raw.version !== CONTENT_PROGRESS_VERSION) {
    return { ok: false, error: CONTENT_PROGRESS_ERRORS.unsupportedVersion }
  }
  if (!('byStudent' in raw)) return { ok: true, store: emptyContentProgressStore() }

  const byStudent: ContentProgressStore['byStudent'] = {}
  const buckets = isRecord(raw.byStudent) ? raw.byStudent : {}
  for (const [studentKey, bucket] of Object.entries(buckets)) {
    const studentId = parseContentProgressStudentId(studentKey)
    if (!studentId.ok || !isRecord(bucket) || !isRecord(bucket.parts)) continue
    const parts: Record<string, ContentProgressRecord> = {}
    for (const [partKey, entry] of Object.entries(bucket.parts)) {
      const parsed = parseStoredRecord(partKey, entry)
      if (!parsed) continue
      const current = parts[parsed.partKey]
      if (!current || Date.parse(parsed.record.updatedAt) >= Date.parse(current.updatedAt)) {
        parts[parsed.partKey] = parsed.record
      }
    }
    if (Object.keys(parts).length > 0) byStudent[studentId.studentId] = { parts }
  }
  return { ok: true, store: { version: CONTENT_PROGRESS_VERSION, byStudent } }
}

export function applyContentProgressCommand(
  store: ContentProgressStore,
  body: unknown,
  options?: { now?: string },
): ContentProgressCommandResult {
  if (!isRecord(body)) {
    return fail(CONTENT_PROGRESS_ERRORS.expectedBody)
  }
  if (body.action !== 'confirm' && body.action !== 'clear') {
    return fail(classifyRejectedBody(body))
  }
  if (body.confirmed !== true) {
    return fail(CONTENT_PROGRESS_ERRORS.confirmationRequired)
  }

  const student = parseStudentField(body.studentId)
  if (!student.ok) return fail(student.error)
  const part = parsePartRef(body.part)
  if (!part) return fail(CONTENT_PROGRESS_ERRORS.partRef)

  const partKey = contentProgressPartKey(part)
  if (body.action === 'clear') {
    return {
      ok: true,
      store: withoutPart(store, student.studentId, partKey),
      studentId: student.studentId,
      partKey,
      record: null,
    }
  }

  if (!isContentStatus(body.status)) return fail(CONTENT_PROGRESS_ERRORS.status)
  if (!isContentSource(body.source)) return fail(CONTENT_PROGRESS_ERRORS.source)
  const stamped = confirmationTimestamp(options?.now)
  if (!stamped.ok) return fail(CONTENT_PROGRESS_ERRORS.timeInvalid)

  const session = resolveSessionId(body.confirmedInSessionId)
  if (!session.ok) return fail(session.error)

  const record: ContentProgressRecord = {
    status: body.status,
    updatedAt: stamped.value,
    source: body.source,
    ...(session.value ? { confirmedInSessionId: session.value } : {}),
    part,
  }
  return {
    ok: true,
    store: withPart(store, student.studentId, partKey, record),
    studentId: student.studentId,
    partKey,
    record,
  }
}

function fail(error: string, httpStatus: 400 | 409 = 400): ContentProgressCommandResult {
  return { ok: false, error, httpStatus }
}

function classifyRejectedBody(body: Record<string, unknown>): string {
  if (isChallengeProgressBody(body)) return CONTENT_PROGRESS_ERRORS.challenge
  if (isPlanBody(body)) return CONTENT_PROGRESS_ERRORS.plans
  if ('byStudent' in body || 'version' in body) return CONTENT_PROGRESS_ERRORS.onlyExplicit
  if (isBookmarkBody(body)) return CONTENT_PROGRESS_ERRORS.bookmarks
  return CONTENT_PROGRESS_ERRORS.confirmationRequired
}

function isChallengeProgressBody(body: Record<string, unknown>): boolean {
  if ('studentKey' in body || 'challenges' in body || 'totalCoins' in body) return true
  return Object.values(body).some((value) => {
    if (!isRecord(value)) return false
    return 'studentKey' in value && ('challenges' in value || 'totalCoins' in value)
  })
}

function isPlanBody(body: Record<string, unknown>): boolean {
  if ('planItems' in body || 'prepTimeBlocks' in body || 'homeworkOutcome' in body) return true
  if (typeof body.status === 'string' && PLAN_ONLY_STATUSES.has(body.status)) return true
  return typeof body.label === 'string' && typeof body.status === 'string' && !('part' in body)
}

function isBookmarkBody(body: Record<string, unknown>): boolean {
  if (isRecord(body.progress)) return true
  if (typeof body.page === 'number' && !('part' in body)) return true
  return Object.values(body).some((book) => {
    if (!isRecord(book)) return false
    return Object.values(book).some((unit) => isRecord(unit) && 'page' in unit)
  })
}

function withPart(
  store: ContentProgressStore,
  studentId: string,
  partKey: string,
  record: ContentProgressRecord,
): ContentProgressStore {
  return {
    version: CONTENT_PROGRESS_VERSION,
    byStudent: {
      ...store.byStudent,
      [studentId]: {
        parts: {
          ...(store.byStudent[studentId]?.parts ?? {}),
          [partKey]: record,
        },
      },
    },
  }
}

function withoutPart(store: ContentProgressStore, studentId: string, partKey: string): ContentProgressStore {
  const existing = store.byStudent[studentId]?.parts
  if (!existing || !(partKey in existing)) return store
  const parts = { ...existing }
  delete parts[partKey]
  const byStudent = { ...store.byStudent }
  if (Object.keys(parts).length === 0) delete byStudent[studentId]
  else byStudent[studentId] = { parts }
  return { version: CONTENT_PROGRESS_VERSION, byStudent }
}

function parseStoredRecord(
  partKey: string,
  raw: unknown,
): { partKey: string; record: ContentProgressRecord } | null {
  if (!isRecord(raw)) return null
  if (!isContentStatus(raw.status) || !isContentSource(raw.source)) return null
  if (typeof raw.updatedAt !== 'string' || !Number.isFinite(Date.parse(raw.updatedAt))) return null

  const embedded = parsePartRef(raw.part)
  const fromKey = parsePartKey(partKey)
  if (embedded && fromKey && contentProgressPartKey(embedded) !== partKey) return null
  const part = embedded ?? fromKey
  if (!part) return null

  let confirmedInSessionId: string | undefined
  if ('confirmedInSessionId' in raw && raw.confirmedInSessionId != null) {
    if (typeof raw.confirmedInSessionId !== 'string') return null
    const sessionId = raw.confirmedInSessionId.trim()
    if (!isStableId(sessionId)) return null
    confirmedInSessionId = sessionId
  }

  return {
    partKey: contentProgressPartKey(part),
    record: {
      status: raw.status,
      updatedAt: new Date(raw.updatedAt).toISOString(),
      source: raw.source,
      ...(confirmedInSessionId ? { confirmedInSessionId } : {}),
      part,
    },
  }
}

function parsePartKey(partKey: string): ContentProgressPartRef | null {
  const segments = partKey.split(PART_KEY_SEPARATOR)
  if (segments.length !== 4) return null
  const [bookId, unitId, lessonId, partId] = segments
  if (!bookId || !unitId || !lessonId || !partId) return null
  if (![bookId, unitId, lessonId, partId].every(isStableId)) return null
  return { bookId, unitId, lessonId, partId }
}

function parsePartRef(raw: unknown): ContentProgressPartRef | null {
  if (!isRecord(raw)) return null
  const bookId = typeof raw.bookId === 'string' ? raw.bookId.trim() : ''
  const unitId = typeof raw.unitId === 'string' ? raw.unitId.trim() : ''
  const lessonId = typeof raw.lessonId === 'string' ? raw.lessonId.trim() : ''
  const partId = typeof raw.partId === 'string' ? raw.partId.trim() : ''
  if (![bookId, unitId, lessonId, partId].every(isStableId)) return null
  return { bookId, unitId, lessonId, partId }
}

function parseStudentField(raw: unknown): { ok: true; studentId: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: CONTENT_PROGRESS_ERRORS.studentRequired }
  return parseContentProgressStudentId(raw)
}

/** Latest confirmation only. An omitted session id is not copied from the previous record. */
function resolveSessionId(
  raw: unknown,
): { ok: true; value: string | undefined } | { ok: false; error: string } {
  if (raw == null) return { ok: true, value: undefined }
  if (typeof raw !== 'string' || !isStableId(raw.trim())) {
    return { ok: false, error: CONTENT_PROGRESS_ERRORS.sessionInvalid }
  }
  return { ok: true, value: raw.trim() }
}

function confirmationTimestamp(now: string | undefined): { ok: true; value: string } | { ok: false } {
  if (now == null) return { ok: true, value: new Date().toISOString() }
  if (typeof now !== 'string' || !Number.isFinite(Date.parse(now))) return { ok: false }
  return { ok: true, value: new Date(now).toISOString() }
}

function isContentStatus(value: unknown): value is ContentProgressStatus {
  return value === 'in_progress' || value === 'completed'
}

function isContentSource(value: unknown): value is ContentProgressSource {
  return value === 'end_class' || value === 'reader'
}

function isStableId(value: string): boolean {
  return value.length > 0 && !value.includes(PART_KEY_SEPARATOR)
}

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return Boolean(raw) && typeof raw === 'object' && !Array.isArray(raw)
}
