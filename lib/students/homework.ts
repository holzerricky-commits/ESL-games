/**
 * Teacher-facing homework for one class finish (A5).
 *
 * The student policy says how homework usually works. Missing means optional,
 * and that default is not written back onto existing students.
 *
 * A session outcome is recorded only when the teacher finishes from END CLASS.
 * Hard auto-end leaves the outcome unset. An assignment, when there is one,
 * lives in homework.json. One session has one id (`hwa_` + session id), so a
 * retry updates that row instead of creating another.
 *
 * A review is a separate command: it records the student result and sets
 * status to reviewed only when the teacher saves that result.
 *
 * Student work is a list of submissions on that same assignment. File bytes
 * stay on disk. AI readings append to the submission they read. The teacher's
 * note and suggestion choices stay on the assignment, not inside a reading.
 */

export const HOMEWORK_VERSION = 1 as const

/** Browser copy of the same document as homework.json. Backup key matches `esl_*`. */
export const HOMEWORK_BROWSER_KEY = 'esl_homework_v1'

export const HOMEWORK_POLICIES = ['regular', 'optional', 'none'] as const

export type HomeworkPolicy = (typeof HOMEWORK_POLICIES)[number]

export const HOMEWORK_STATUSES = ['assigned', 'completed', 'not_completed', 'reviewed'] as const

export type HomeworkStatus = (typeof HOMEWORK_STATUSES)[number]

export const HOMEWORK_DESCRIPTION_MAX = 2000

export const HOMEWORK_ERRORS = {
  expectedBody: 'Expected a homework choice for this class.',
  policy: 'That homework policy is not available.',
  choice: 'That homework choice is not available.',
  deferredPolicy: 'Decide later is only available when homework is optional.',
  descriptionRequired: 'Add the homework, or choose no homework for this class.',
  descriptionLong: 'Homework is too long.',
  studentRequired: 'Student id is required.',
  studentInvalid: 'Student id is invalid.',
  sessionInvalid: 'Class session id is invalid.',
  timeInvalid: 'Invalid homework time.',
  unsupportedVersion: 'Unsupported homework version.',
  unreadable: 'Homework file is unreadable. It was left unchanged.',
  alreadyExists: 'Homework already exists.',
  confirmationRequired: 'Teacher confirmation is required.',
  conflict: 'That homework already belongs to another student.',
  reviewMissing: 'That homework assignment was not found.',
  reviewCompletion: 'Record whether the student did the homework.',
  reviewNotWaiting: 'That homework is not waiting for review.',
  submissionsPresent: 'This homework already has the student’s work, so it stays on the assignment.',
  submissionMissing: 'That homework submission was not found.',
  submissionFull: 'That submission already has enough files.',
  fileInvalid: 'That file cannot be saved.',
  analysisFull: 'That submission already has enough readings.',
  analysisInvalid: 'That reading could not be saved.',
  noteLong: 'The review note is too long.',
  decisionInvalid: 'That suggestion choice is not available.',
} as const

export const HOMEWORK_FILE_LIMIT = 12
export const HOMEWORK_ANALYSIS_LIMIT = 8
export const HOMEWORK_NOTE_MAX = 2000
export const HOMEWORK_FILE_BYTES_MAX = 8_000_000

const SUBMISSION_ID_PREFIX = 'hws_'
const FILE_ID_PREFIX = 'hwf_'
const ANALYSIS_ID_PREFIX = 'hwi_'
const SUGGESTION_ID_PREFIX = 'hwg_'
const RECORD_ID_BODY = /^[a-z0-9]{8,40}$/

/** Stored only when the teacher postponed or dismissed automatic review. Absent means awaiting. */
export const HOMEWORK_REVIEW_QUEUE_STATES = ['postponed', 'dismissed'] as const

export type HomeworkReviewQueueState = (typeof HOMEWORK_REVIEW_QUEUE_STATES)[number]

/** Awaiting is derived. Postponed and dismissed are the only stored marks. */
export type HomeworkReviewQueue = 'awaiting' | HomeworkReviewQueueState

export type HomeworkCompletion = 'completed' | 'not_completed'

const ASSIGNMENT_ID_PREFIX = 'hwa_'

export interface HomeworkCurriculumRef {
  bookId: string
  unitId?: string
  lessonId?: string
  partId?: string
  pdfPage?: number
}

/** Later student portal. A5 never writes this. New uploads use `submissions`. */
export interface HomeworkSubmission {
  submittedAt: string
  text?: string
  assetPaths?: string[]
}

export const HOMEWORK_FILE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const

export type HomeworkFileMime = (typeof HOMEWORK_FILE_MIMES)[number]

export interface HomeworkFileRecord {
  id: string
  originalName: string
  mime: HomeworkFileMime
  byteSize: number
  uploadedAt: string
}

export type HomeworkAnswerVerdict = 'correct' | 'incorrect' | 'unclear'

export interface HomeworkAnalysisItem {
  prompt?: string
  studentAnswer: string
  verdict: HomeworkAnswerVerdict
  reason: string
}

export interface HomeworkAnalysisSuggestion {
  id: string
  label: string
  detail?: string
}

export interface HomeworkAnalysisResult {
  items: HomeworkAnalysisItem[]
  patterns: string[]
  suggestions: HomeworkAnalysisSuggestion[]
}

export interface HomeworkAnalysisRecord {
  id: string
  submissionId: string
  createdAt: string
  model: string
  status: 'succeeded' | 'failed'
  error?: string
  result?: HomeworkAnalysisResult
}

/** One batch of original files. Readings of this batch stay on it. */
export interface HomeworkSubmissionRecord {
  id: string
  submittedAt: string
  uploadedBy: 'teacher'
  files: HomeworkFileRecord[]
  analyses?: HomeworkAnalysisRecord[]
}

export type HomeworkSuggestionDecision = 'accepted' | 'rejected'

export interface HomeworkAssignment {
  id: string
  studentId: string
  assignedInSessionId: string
  reviewedInSessionId?: string
  description: string
  curriculumRef?: HomeworkCurriculumRef
  status: HomeworkStatus
  /**
   * Student result, written only when the teacher records the review.
   * Status stays `assigned` until that save, then becomes `reviewed`.
   */
  completion?: HomeworkCompletion
  /** True only when this was assigned despite the student's policy being none. */
  policyException?: boolean
  assignedAt: string
  dueAt?: string
  teacherReviewNote?: string
  /** Teacher accept or reject, keyed by suggestion id. Never written into an analysis. */
  suggestionDecisions?: Record<string, HomeworkSuggestionDecision>
  submission?: HomeworkSubmission | null
  /** Original student work. Absent on assignments that have no upload yet. */
  submissions?: HomeworkSubmissionRecord[]
}

export type HomeworkOutcome =
  | { kind: 'none_explicit' }
  | { kind: 'assigned'; assignmentId: string }
  | { kind: 'deferred' }

export interface HomeworkStore {
  version: typeof HOMEWORK_VERSION
  byStudent: Record<string, { assignments: Record<string, HomeworkAssignment> }>
}

export type HomeworkLoad =
  | { ok: true; store: HomeworkStore }
  | { ok: false; error: string }

export type HomeworkWrapChoice =
  | { kind: 'none_explicit' }
  | { kind: 'deferred' }
  | { kind: 'assigned'; description: string }

export interface HomeworkWrapDraft {
  policy: HomeworkPolicy
  choice: 'none_explicit' | 'assigned' | 'deferred'
  description: string
}

export type HomeworkCommandResult =
  | {
      ok: true
      store: HomeworkStore
      studentId: string
      outcome: HomeworkOutcome
      assignment: HomeworkAssignment | null
    }
  | { ok: false; error: string; httpStatus: 400 | 409 | 503 }

export type HomeworkReviewCommandResult =
  | { ok: true; store: HomeworkStore; studentId: string; assignment: HomeworkAssignment }
  | { ok: false; error: string; httpStatus: 400 | 409 | 503 }

export function emptyHomeworkStore(): HomeworkStore {
  return { version: HOMEWORK_VERSION, byStudent: {} }
}

export function isHomeworkPolicy(value: unknown): value is HomeworkPolicy {
  return value === 'regular' || value === 'optional' || value === 'none'
}

/** Missing, blank, and unrecognized stored values read as optional. */
export function readHomeworkPolicy(raw: unknown): HomeworkPolicy {
  return isHomeworkPolicy(raw) ? raw : 'optional'
}

/** A write must be one of the three policies. Missing is not a write. */
export function parseHomeworkPolicy(
  raw: unknown,
): { ok: true; policy: HomeworkPolicy } | { ok: false; error: string } {
  if (!isHomeworkPolicy(raw)) return { ok: false, error: HOMEWORK_ERRORS.policy }
  return { ok: true, policy: raw }
}

/**
 * Policy to persist on a successful finish.
 * Leaving the control on Optional when nothing was stored does not write the default.
 * An unrecognized stored value is replaced by the policy the teacher is saving.
 */
export function homeworkPolicyToSave(stored: unknown, selected: HomeworkPolicy): HomeworkPolicy | undefined {
  if (stored === selected) return undefined
  if ((stored == null || stored === '') && selected === 'optional') return undefined
  return selected
}

export function defaultHomeworkWrapDraft(policy: HomeworkPolicy): HomeworkWrapDraft {
  if (policy === 'regular') return { policy, choice: 'assigned', description: '' }
  return { policy, choice: 'none_explicit', description: '' }
}

export function validateHomeworkWrapDraft(
  draft: HomeworkWrapDraft,
): { ok: true; policy: HomeworkPolicy; choice: HomeworkWrapChoice } | { ok: false; error: string } {
  if (!isHomeworkPolicy(draft.policy)) return { ok: false, error: HOMEWORK_ERRORS.policy }
  if (draft.choice === 'deferred') {
    if (draft.policy !== 'optional') return { ok: false, error: HOMEWORK_ERRORS.deferredPolicy }
    return { ok: true, policy: draft.policy, choice: { kind: 'deferred' } }
  }
  if (draft.choice === 'none_explicit') {
    return { ok: true, policy: draft.policy, choice: { kind: 'none_explicit' } }
  }
  if (draft.choice !== 'assigned') return { ok: false, error: HOMEWORK_ERRORS.choice }
  const description = normalizeDescription(draft.description)
  if (!description.ok) return description
  return { ok: true, policy: draft.policy, choice: { kind: 'assigned', description: description.value } }
}

/** Keeps a valid outcome. A broken one is dropped so a later save cannot store it. */
export function sanitizeHomeworkOutcome(raw: unknown): HomeworkOutcome | undefined {
  if (!isRecord(raw)) return undefined
  if (raw.kind === 'none_explicit') return { kind: 'none_explicit' }
  if (raw.kind === 'deferred') return { kind: 'deferred' }
  if (raw.kind === 'assigned') {
    const assignmentId = typeof raw.assignmentId === 'string' ? raw.assignmentId.trim() : ''
    if (!isHomeworkAssignmentId(assignmentId)) return undefined
    return { kind: 'assigned', assignmentId }
  }
  return undefined
}

export function homeworkAssignmentIdForSession(sessionId: string): string | null {
  const id = sessionId.trim()
  if (!isStableId(id)) return null
  return `${ASSIGNMENT_ID_PREFIX}${id}`
}

export function isHomeworkAssignmentId(value: string): boolean {
  return value.startsWith(ASSIGNMENT_ID_PREFIX) && isStableId(value.slice(ASSIGNMENT_ID_PREFIX.length))
}

export function isHomeworkSubmissionId(value: string): boolean {
  return value.startsWith(SUBMISSION_ID_PREFIX) && RECORD_ID_BODY.test(value.slice(SUBMISSION_ID_PREFIX.length))
}

export function isHomeworkFileId(value: string): boolean {
  return value.startsWith(FILE_ID_PREFIX) && RECORD_ID_BODY.test(value.slice(FILE_ID_PREFIX.length))
}

export function isHomeworkAnalysisId(value: string): boolean {
  return value.startsWith(ANALYSIS_ID_PREFIX) && RECORD_ID_BODY.test(value.slice(ANALYSIS_ID_PREFIX.length))
}

export function isHomeworkSuggestionId(value: string): boolean {
  return value.startsWith(SUGGESTION_ID_PREFIX) && RECORD_ID_BODY.test(value.slice(SUGGESTION_ID_PREFIX.length))
}

export function createHomeworkRecordId(prefix: 'hws_' | 'hwf_' | 'hwi_' | 'hwg_'): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`
  return `${prefix}${raw.replace(/[^a-z0-9]/g, '').slice(0, 20).padEnd(8, '0')}`
}

export function homeworkFileUrl(
  studentId: string,
  assignmentId: string,
  submissionId: string,
  fileId: string,
): string {
  const params = new URLSearchParams({ studentId, assignmentId, submissionId, fileId })
  return `/api/local-data/homework/files?${params.toString()}`
}

export function isHomeworkStoreEmpty(store: HomeworkStore): boolean {
  return Object.values(store.byStudent).every((bucket) => Object.keys(bucket.assignments).length === 0)
}

/**
 * True for this store, including an empty one.
 * Content-progress files, bookmark files, and student lists are not this document.
 */
export function isHomeworkDocument(raw: unknown): boolean {
  if (!isRecord(raw)) return false
  if (Object.keys(raw).length === 0) return true
  if ('students' in raw || 'progress' in raw || 'parts' in raw || 'planItems' in raw) return false
  if (!('version' in raw) && !('byStudent' in raw)) return false
  if ('byStudent' in raw && raw.byStudent != null && !isRecord(raw.byStudent)) return false
  if (isRecord(raw.byStudent)) {
    for (const bucket of Object.values(raw.byStudent)) {
      if (!isRecord(bucket)) return false
      if ('parts' in bucket && !('assignments' in bucket)) return false
    }
  }
  return true
}

export function loadHomeworkText(raw: string): HomeworkLoad {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return { ok: false, error: HOMEWORK_ERRORS.unreadable }
  }
  if (!isHomeworkDocument(parsed)) return { ok: false, error: HOMEWORK_ERRORS.unreadable }
  return parseHomeworkDocument(parsed)
}

export function parseHomeworkDocument(raw: unknown): HomeworkLoad {
  if (raw == null || !isRecord(raw)) return { ok: true, store: emptyHomeworkStore() }
  if ('version' in raw && raw.version !== HOMEWORK_VERSION) {
    return { ok: false, error: HOMEWORK_ERRORS.unsupportedVersion }
  }
  if (!('byStudent' in raw) || !isRecord(raw.byStudent)) return { ok: true, store: emptyHomeworkStore() }

  const byStudent: HomeworkStore['byStudent'] = {}
  for (const [studentKey, bucket] of Object.entries(raw.byStudent)) {
    const studentId = parseStudentId(studentKey)
    if (!studentId.ok || !isRecord(bucket) || !isRecord(bucket.assignments)) continue
    const assignments: Record<string, HomeworkAssignment> = {}
    for (const [assignmentId, entry] of Object.entries(bucket.assignments)) {
      const parsed = parseStoredAssignment(studentId.studentId, assignmentId, entry)
      if (!parsed) continue
      assignments[parsed.id] = parsed
    }
    if (Object.keys(assignments).length > 0) byStudent[studentId.studentId] = { assignments }
  }
  return { ok: true, store: { version: HOMEWORK_VERSION, byStudent } }
}

/**
 * Make the assignment file match one class choice.
 * Assign upserts `hwa_` + session id. No homework and decide-later remove that row.
 */
export function applyHomeworkWrap(
  store: HomeworkStore,
  body: unknown,
  options?: { now?: string },
): HomeworkCommandResult {
  if (!isRecord(body) || body.action !== 'wrap') return fail(HOMEWORK_ERRORS.expectedBody)
  const student = parseStudentField(body.studentId)
  if (!student.ok) return fail(student.error)
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
  const assignmentId = homeworkAssignmentIdForSession(sessionId)
  if (!assignmentId) return fail(HOMEWORK_ERRORS.sessionInvalid)
  if (!isHomeworkPolicy(body.policy)) return fail(HOMEWORK_ERRORS.policy)

  const choice = body.choice
  if (choice !== 'none_explicit' && choice !== 'deferred' && choice !== 'assigned') {
    return fail(HOMEWORK_ERRORS.choice)
  }
  if (choice === 'deferred' && body.policy !== 'optional') return fail(HOMEWORK_ERRORS.deferredPolicy)

  const ownedByOther = findAssignmentOwner(store, assignmentId)
  if (ownedByOther && ownedByOther !== student.studentId) return fail(HOMEWORK_ERRORS.conflict, 409)

  const existing = store.byStudent[student.studentId]?.assignments[assignmentId]
  if (choice === 'none_explicit' || choice === 'deferred') {
    if (existing && (existing.submissions?.length ?? 0) > 0) {
      return fail(HOMEWORK_ERRORS.submissionsPresent)
    }
    return {
      ok: true,
      store: withoutAssignment(store, student.studentId, assignmentId),
      studentId: student.studentId,
      outcome: { kind: choice },
      assignment: null,
    }
  }

  const description = normalizeDescription(body.description)
  if (!description.ok) return fail(description.error)
  const stamped = assignmentTimestamp(options?.now)
  if (!stamped.ok) return fail(HOMEWORK_ERRORS.timeInvalid)

  const assignment: HomeworkAssignment = {
    id: assignmentId,
    studentId: student.studentId,
    assignedInSessionId: sessionId,
    description: description.value,
    status: existing?.status === 'reviewed' ? 'reviewed' : 'assigned',
    assignedAt: existing?.assignedAt ?? stamped.value,
    ...(body.policy === 'none' ? { policyException: true } : {}),
    ...(existing?.completion ? { completion: existing.completion } : {}),
    ...(existing?.reviewedInSessionId ? { reviewedInSessionId: existing.reviewedInSessionId } : {}),
    ...(existing?.teacherReviewNote ? { teacherReviewNote: existing.teacherReviewNote } : {}),
    ...(existing?.suggestionDecisions ? { suggestionDecisions: existing.suggestionDecisions } : {}),
    ...(existing?.curriculumRef ? { curriculumRef: existing.curriculumRef } : {}),
    ...(existing?.dueAt ? { dueAt: existing.dueAt } : {}),
    ...(existing?.submission !== undefined ? { submission: existing.submission } : {}),
    ...(existing?.submissions?.length ? { submissions: existing.submissions } : {}),
  }
  return {
    ok: true,
    store: withAssignment(store, student.studentId, assignment),
    studentId: student.studentId,
    outcome: { kind: 'assigned', assignmentId },
    assignment,
  }
}

/**
 * Record the teacher's review of an existing assignment.
 * Sets status to reviewed and stores the student result.
 * Does not create an assignment and does not change one that is already closed.
 * The same class can save the same result again.
 */
export function applyHomeworkReview(store: HomeworkStore, body: unknown): HomeworkReviewCommandResult {
  if (!isRecord(body) || body.action !== 'review') return fail(HOMEWORK_ERRORS.expectedBody)
  const student = parseStudentField(body.studentId)
  if (!student.ok) return fail(student.error)
  const assignmentId = typeof body.assignmentId === 'string' ? body.assignmentId.trim() : ''
  if (!isHomeworkAssignmentId(assignmentId)) return fail(HOMEWORK_ERRORS.reviewMissing)
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
  if (!isStableId(sessionId)) return fail(HOMEWORK_ERRORS.sessionInvalid)
  const completion = body.completion
  if (completion !== 'completed' && completion !== 'not_completed') {
    return fail(HOMEWORK_ERRORS.reviewCompletion)
  }

  const existing = store.byStudent[student.studentId]?.assignments[assignmentId]
  if (!existing) return fail(HOMEWORK_ERRORS.reviewMissing)
  const sameReview =
    existing.status === 'reviewed' &&
    existing.reviewedInSessionId === sessionId &&
    existing.completion === completion
  if (sameReview) {
    return { ok: true, store, studentId: student.studentId, assignment: existing }
  }
  const correctingThisClass = existing.status === 'reviewed' && existing.reviewedInSessionId === sessionId
  if (existing.status !== 'assigned' && !correctingThisClass) {
    return fail(HOMEWORK_ERRORS.reviewNotWaiting)
  }

  const assignment: HomeworkAssignment = {
    ...existing,
    status: 'reviewed',
    completion,
    reviewedInSessionId: sessionId,
  }
  return {
    ok: true,
    store: withAssignment(store, student.studentId, assignment),
    studentId: student.studentId,
    assignment,
  }
}

/**
 * Append one original file to an existing assignment.
 * A new submission id starts a new batch. The same file id is a retry.
 * Status, completion, and the review queue stay as they are.
 */
export function applyHomeworkFile(store: HomeworkStore, body: unknown): HomeworkReviewCommandResult {
  if (!isRecord(body) || body.action !== 'file') return fail(HOMEWORK_ERRORS.expectedBody)
  const located = locateAssignment(store, body)
  if (!located.ok) return located
  const file = parseFileRecord(body.file)
  if (!file) return fail(HOMEWORK_ERRORS.fileInvalid)
  const { studentId, assignment } = located
  const requested =
    typeof body.submissionId === 'string' && body.submissionId.trim() ? body.submissionId.trim() : ''
  if (requested && !isHomeworkSubmissionId(requested)) return fail(HOMEWORK_ERRORS.submissionMissing)

  const submissions = assignment.submissions ?? []
  const already = submissions.some((submission) => submission.files.some((row) => row.id === file.id))
  if (already) return { ok: true, store, studentId, assignment }

  if (!requested) {
    const submissionId = typeof body.newSubmissionId === 'string' ? body.newSubmissionId.trim() : ''
    if (!isHomeworkSubmissionId(submissionId)) return fail(HOMEWORK_ERRORS.fileInvalid)
    if (submissions.some((submission) => submission.id === submissionId)) return fail(HOMEWORK_ERRORS.fileInvalid)
    const submittedAt = file.uploadedAt
    const next = withSubmissions(assignment, [
      ...submissions,
      { id: submissionId, submittedAt, uploadedBy: 'teacher', files: [file] },
    ])
    return {
      ok: true,
      store: withAssignment(store, studentId, next),
      studentId,
      assignment: next,
    }
  }

  const host = submissions.find((submission) => submission.id === requested)
  if (!host) return fail(HOMEWORK_ERRORS.submissionMissing)
  if (host.files.length >= HOMEWORK_FILE_LIMIT) return fail(HOMEWORK_ERRORS.submissionFull)
  const next = withSubmissions(
    assignment,
    submissions.map((submission) =>
      submission.id === requested ? { ...submission, files: [...submission.files, file] } : submission,
    ),
  )
  return {
    ok: true,
    store: withAssignment(store, studentId, next),
    studentId,
    assignment: next,
  }
}

/**
 * Append one reading of one submission. Does not change files or status.
 * The same analysis id is a retry.
 */
export function applyHomeworkAnalysis(store: HomeworkStore, body: unknown): HomeworkReviewCommandResult {
  if (!isRecord(body) || body.action !== 'analysis') return fail(HOMEWORK_ERRORS.expectedBody)
  const located = locateAssignment(store, body)
  if (!located.ok) return located
  const analysis = parseAnalysisRecord(body.analysis)
  if (!analysis) return fail(HOMEWORK_ERRORS.analysisInvalid)
  const { studentId, assignment } = located
  const submissions = assignment.submissions ?? []
  const host = submissions.find((submission) => submission.id === analysis.submissionId)
  if (!host) return fail(HOMEWORK_ERRORS.submissionMissing)
  const existing = host.analyses ?? []
  if (existing.some((row) => row.id === analysis.id)) {
    return { ok: true, store, studentId, assignment }
  }
  if (existing.length >= HOMEWORK_ANALYSIS_LIMIT) return fail(HOMEWORK_ERRORS.analysisFull)
  const next = withSubmissions(
    assignment,
    submissions.map((submission) =>
      submission.id === host.id ? { ...submission, analyses: [...existing, analysis] } : submission,
    ),
  )
  return {
    ok: true,
    store: withAssignment(store, studentId, next),
    studentId,
    assignment: next,
  }
}

/**
 * Store the teacher's note and suggestion choices.
 * Copies the assignment around the analyses so those objects stay unchanged.
 */
export function applyHomeworkTeacherDecision(store: HomeworkStore, body: unknown): HomeworkReviewCommandResult {
  if (!isRecord(body) || body.action !== 'decide') return fail(HOMEWORK_ERRORS.expectedBody)
  const located = locateAssignment(store, body)
  if (!located.ok) return located
  const { studentId, assignment } = located
  const hasNote = 'note' in body
  const hasDecisions = 'decisions' in body
  if (!hasNote && !hasDecisions) return fail(HOMEWORK_ERRORS.expectedBody)

  let teacherReviewNote = assignment.teacherReviewNote
  if (hasNote) {
    if (body.note == null || body.note === '') {
      teacherReviewNote = undefined
    } else if (typeof body.note !== 'string') {
      return fail(HOMEWORK_ERRORS.noteLong)
    } else {
      const note = body.note.trim()
      if (note.length > HOMEWORK_NOTE_MAX) return fail(HOMEWORK_ERRORS.noteLong)
      teacherReviewNote = note || undefined
    }
  }

  let suggestionDecisions = assignment.suggestionDecisions
  if (hasDecisions) {
    const parsed = parseDecisionPatch(body.decisions)
    if (!parsed) return fail(HOMEWORK_ERRORS.decisionInvalid)
    const merged: Record<string, HomeworkSuggestionDecision> = { ...(suggestionDecisions ?? {}) }
    for (const [id, value] of Object.entries(parsed)) merged[id] = value
    suggestionDecisions = Object.keys(merged).length > 0 ? merged : undefined
  }

  const unchanged =
    teacherReviewNote === assignment.teacherReviewNote &&
    sameDecisions(suggestionDecisions, assignment.suggestionDecisions)
  if (unchanged) return { ok: true, store, studentId, assignment }

  const next: HomeworkAssignment = { ...assignment }
  if (teacherReviewNote) next.teacherReviewNote = teacherReviewNote
  else delete next.teacherReviewNote
  if (suggestionDecisions) next.suggestionDecisions = suggestionDecisions
  else delete next.suggestionDecisions
  return {
    ok: true,
    store: withAssignment(store, studentId, next),
    studentId,
    assignment: next,
  }
}

/** Replace one assignment in a store after a disk response has been checked. */
export function mergeParsedAssignment(store: HomeworkStore, raw: unknown): HomeworkStore | null {
  if (!isRecord(raw)) return null
  const studentId = typeof raw.studentId === 'string' ? raw.studentId.trim() : ''
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const parsed = parseStoredAssignment(studentId, id, raw)
  if (!parsed) return null
  return withAssignment(store, studentId, parsed)
}

function fail(
  error: string,
  httpStatus: 400 | 409 | 503 = 400,
): { ok: false; error: string; httpStatus: 400 | 409 | 503 } {
  return { ok: false, error, httpStatus }
}

function normalizeDescription(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: HOMEWORK_ERRORS.descriptionRequired }
  const value = raw.trim()
  if (!value) return { ok: false, error: HOMEWORK_ERRORS.descriptionRequired }
  if (value.length > HOMEWORK_DESCRIPTION_MAX) return { ok: false, error: HOMEWORK_ERRORS.descriptionLong }
  return { ok: true, value }
}

function withAssignment(
  store: HomeworkStore,
  studentId: string,
  assignment: HomeworkAssignment,
): HomeworkStore {
  return {
    version: HOMEWORK_VERSION,
    byStudent: {
      ...store.byStudent,
      [studentId]: {
        assignments: {
          ...(store.byStudent[studentId]?.assignments ?? {}),
          [assignment.id]: assignment,
        },
      },
    },
  }
}

function withoutAssignment(store: HomeworkStore, studentId: string, assignmentId: string): HomeworkStore {
  const existing = store.byStudent[studentId]?.assignments
  if (!existing || !(assignmentId in existing)) return store
  const assignments = { ...existing }
  delete assignments[assignmentId]
  const byStudent = { ...store.byStudent }
  if (Object.keys(assignments).length === 0) delete byStudent[studentId]
  else byStudent[studentId] = { assignments }
  return { version: HOMEWORK_VERSION, byStudent }
}

function findAssignmentOwner(store: HomeworkStore, assignmentId: string): string | null {
  for (const [studentId, bucket] of Object.entries(store.byStudent)) {
    if (assignmentId in bucket.assignments) return studentId
  }
  return null
}

function parseStoredAssignment(
  studentId: string,
  assignmentId: string,
  raw: unknown,
): HomeworkAssignment | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : assignmentId
  if (id !== assignmentId || !isHomeworkAssignmentId(id)) return null
  const owner = typeof raw.studentId === 'string' ? raw.studentId.trim() : ''
  if (owner !== studentId) return null
  const assignedInSessionId =
    typeof raw.assignedInSessionId === 'string' ? raw.assignedInSessionId.trim() : ''
  if (homeworkAssignmentIdForSession(assignedInSessionId) !== id) return null
  if (!isHomeworkStatus(raw.status)) return null
  const description = typeof raw.description === 'string' ? raw.description.trim() : ''
  if (!description || description.length > HOMEWORK_DESCRIPTION_MAX) return null
  if (typeof raw.assignedAt !== 'string' || !Number.isFinite(Date.parse(raw.assignedAt))) return null

  const curriculumRef = parseCurriculumRef(raw.curriculumRef)
  const completion = raw.completion === 'completed' || raw.completion === 'not_completed' ? raw.completion : undefined
  const dueAt = optionalIso(raw.dueAt)
  const reviewedInSessionId = optionalStableId(raw.reviewedInSessionId)
  const teacherReviewNote = parseReviewNote(raw.teacherReviewNote)
  const suggestionDecisions = parseDecisionMap(raw.suggestionDecisions)
  const submission = parseSubmission(raw.submission)
  const submissions = parseSubmissions(raw.submissions)

  return {
    id,
    studentId,
    assignedInSessionId,
    description,
    status: raw.status,
    assignedAt: new Date(raw.assignedAt).toISOString(),
    ...(completion ? { completion } : {}),
    ...(raw.policyException === true ? { policyException: true } : {}),
    ...(curriculumRef ? { curriculumRef } : {}),
    ...(dueAt ? { dueAt } : {}),
    ...(reviewedInSessionId ? { reviewedInSessionId } : {}),
    ...(teacherReviewNote ? { teacherReviewNote } : {}),
    ...(suggestionDecisions ? { suggestionDecisions } : {}),
    ...(submission !== undefined ? { submission } : {}),
    ...(submissions ? { submissions } : {}),
  }
}

function parseCurriculumRef(raw: unknown): HomeworkCurriculumRef | undefined {
  if (!isRecord(raw)) return undefined
  const bookId = typeof raw.bookId === 'string' ? raw.bookId.trim() : ''
  if (!isStableId(bookId)) return undefined
  const unitId = optionalStableId(raw.unitId)
  const lessonId = optionalStableId(raw.lessonId)
  const partId = optionalStableId(raw.partId)
  const pdfPage =
    typeof raw.pdfPage === 'number' && Number.isFinite(raw.pdfPage) && raw.pdfPage >= 1
      ? Math.floor(raw.pdfPage)
      : undefined
  return {
    bookId,
    ...(unitId ? { unitId } : {}),
    ...(lessonId ? { lessonId } : {}),
    ...(partId ? { partId } : {}),
    ...(pdfPage ? { pdfPage } : {}),
  }
}

function parseReviewNote(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const note = raw.trim()
  if (!note) return undefined
  return note.slice(0, HOMEWORK_NOTE_MAX)
}

function parseDecisionMap(raw: unknown): Record<string, HomeworkSuggestionDecision> | undefined {
  if (!isRecord(raw)) return undefined
  const out: Record<string, HomeworkSuggestionDecision> = {}
  for (const [id, value] of Object.entries(raw)) {
    const key = id.trim()
    if (!isHomeworkSuggestionId(key)) continue
    if (value === 'accepted' || value === 'rejected') out[key] = value
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function parseDecisionPatch(raw: unknown): Record<string, HomeworkSuggestionDecision> | null {
  if (!isRecord(raw) || Object.keys(raw).length === 0) return null
  const out: Record<string, HomeworkSuggestionDecision> = {}
  for (const [id, value] of Object.entries(raw)) {
    const key = id.trim()
    if (!isHomeworkSuggestionId(key) || (value !== 'accepted' && value !== 'rejected')) return null
    out[key] = value
  }
  return Object.keys(out).length > 0 ? out : null
}

function sameDecisions(
  left: Record<string, HomeworkSuggestionDecision> | undefined,
  right: Record<string, HomeworkSuggestionDecision> | undefined,
): boolean {
  const a = left ?? {}
  const b = right ?? {}
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    if (a[key] !== b[key]) return false
  }
  return true
}

function withSubmissions(assignment: HomeworkAssignment, submissions: HomeworkSubmissionRecord[]): HomeworkAssignment {
  const next: HomeworkAssignment = { ...assignment, submissions }
  if (submissions.length === 0) delete next.submissions
  return next
}

function locateAssignment(
  store: HomeworkStore,
  body: Record<string, unknown>,
): { ok: true; studentId: string; assignment: HomeworkAssignment } | { ok: false; error: string; httpStatus: 400 | 409 | 503 } {
  const student = parseStudentField(body.studentId)
  if (!student.ok) return fail(student.error)
  const assignmentId = typeof body.assignmentId === 'string' ? body.assignmentId.trim() : ''
  if (!isHomeworkAssignmentId(assignmentId)) return fail(HOMEWORK_ERRORS.reviewMissing)
  const assignment = store.byStudent[student.studentId]?.assignments[assignmentId]
  if (!assignment) return fail(HOMEWORK_ERRORS.reviewMissing)
  return { ok: true, studentId: student.studentId, assignment }
}

function parseFileRecord(raw: unknown): HomeworkFileRecord | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!isHomeworkFileId(id)) return null
  const mime = normalizeFileMime(raw.mime)
  if (!mime) return null
  const byteSize = typeof raw.byteSize === 'number' ? raw.byteSize : Number.NaN
  if (!Number.isInteger(byteSize) || byteSize < 1 || byteSize > HOMEWORK_FILE_BYTES_MAX) return null
  if (typeof raw.uploadedAt !== 'string' || !Number.isFinite(Date.parse(raw.uploadedAt))) return null
  return {
    id,
    originalName: sanitizeOriginalName(raw.originalName),
    mime,
    byteSize,
    uploadedAt: new Date(raw.uploadedAt).toISOString(),
  }
}

function normalizeFileMime(raw: unknown): HomeworkFileMime | null {
  if (typeof raw !== 'string') return null
  const mime = raw.split(';')[0]?.trim().toLowerCase() ?? ''
  if (mime === 'image/jpg') return 'image/jpeg'
  return (HOMEWORK_FILE_MIMES as readonly string[]).includes(mime) ? (mime as HomeworkFileMime) : null
}

function sanitizeOriginalName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : ''
  const base = name.split(/[/\\]/).pop()?.replace(/[^\w.\- ()[\]]+/g, '') ?? ''
  const clipped = base.slice(0, 180).trim()
  return clipped || 'homework'
}

function parseAnalysisRecord(raw: unknown): HomeworkAnalysisRecord | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const submissionId = typeof raw.submissionId === 'string' ? raw.submissionId.trim() : ''
  if (!isHomeworkAnalysisId(id) || !isHomeworkSubmissionId(submissionId)) return null
  if (raw.status !== 'succeeded' && raw.status !== 'failed') return null
  if (typeof raw.createdAt !== 'string' || !Number.isFinite(Date.parse(raw.createdAt))) return null
  const model = typeof raw.model === 'string' ? raw.model.trim().slice(0, 80) : ''
  if (!model) return null
  const error = typeof raw.error === 'string' && raw.error.trim() ? raw.error.trim().slice(0, 500) : undefined
  const result = raw.status === 'succeeded' ? parseAnalysisResult(raw.result) : undefined
  if (raw.status === 'succeeded' && !result) return null
  return {
    id,
    submissionId,
    createdAt: new Date(raw.createdAt).toISOString(),
    model,
    status: raw.status,
    ...(error ? { error } : {}),
    ...(result ? { result } : {}),
  }
}

function parseAnalysisResult(raw: unknown): HomeworkAnalysisResult | undefined {
  if (!isRecord(raw)) return undefined
  const items = Array.isArray(raw.items) ? raw.items.map(parseAnalysisItem).filter((item) => item != null).slice(0, 40) : []
  const patterns = Array.isArray(raw.patterns)
    ? raw.patterns
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 500))
        .slice(0, 12)
    : []
  const suggestions = Array.isArray(raw.suggestions)
    ? raw.suggestions.map(parseSuggestion).filter((item) => item != null).slice(0, 8)
    : []
  return { items, patterns, suggestions }
}

function parseAnalysisItem(raw: unknown): HomeworkAnalysisItem | null {
  if (!isRecord(raw)) return null
  const verdict = raw.verdict === 'correct' || raw.verdict === 'incorrect' || raw.verdict === 'unclear' ? raw.verdict : null
  const studentAnswer = typeof raw.studentAnswer === 'string' ? raw.studentAnswer.trim().slice(0, 500) : ''
  const reason = typeof raw.reason === 'string' ? raw.reason.trim().slice(0, 500) : ''
  if (!verdict || !studentAnswer || !reason) return null
  const prompt = typeof raw.prompt === 'string' && raw.prompt.trim() ? raw.prompt.trim().slice(0, 500) : undefined
  return { ...(prompt ? { prompt } : {}), studentAnswer, verdict, reason }
}

function parseSuggestion(raw: unknown): HomeworkAnalysisSuggestion | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 160) : ''
  if (!isHomeworkSuggestionId(id) || !label) return null
  const detail = typeof raw.detail === 'string' && raw.detail.trim() ? raw.detail.trim().slice(0, 500) : undefined
  return { id, label, ...(detail ? { detail } : {}) }
}

function parseSubmissions(raw: unknown): HomeworkSubmissionRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const submissions: HomeworkSubmissionRecord[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    const parsed = parseSubmissionRecord(entry)
    if (!parsed || seen.has(parsed.id)) continue
    seen.add(parsed.id)
    submissions.push(parsed)
  }
  return submissions.length > 0 ? submissions : undefined
}

function parseSubmissionRecord(raw: unknown): HomeworkSubmissionRecord | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!isHomeworkSubmissionId(id)) return null
  if (typeof raw.submittedAt !== 'string' || !Number.isFinite(Date.parse(raw.submittedAt))) return null
  if (raw.uploadedBy !== 'teacher') return null
  if (!Array.isArray(raw.files)) return null
  const files: HomeworkFileRecord[] = []
  const seenFiles = new Set<string>()
  for (const entry of raw.files) {
    const file = parseFileRecord(entry)
    if (!file || seenFiles.has(file.id)) continue
    seenFiles.add(file.id)
    files.push(file)
  }
  if (files.length === 0) return null
  const analyses = parseAnalyses(raw.analyses, id)
  return {
    id,
    submittedAt: new Date(raw.submittedAt).toISOString(),
    uploadedBy: 'teacher',
    files,
    ...(analyses ? { analyses } : {}),
  }
}

function parseAnalyses(raw: unknown, submissionId: string): HomeworkAnalysisRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const analyses: HomeworkAnalysisRecord[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    const parsed = parseAnalysisRecord(entry)
    if (!parsed || parsed.submissionId !== submissionId || seen.has(parsed.id)) continue
    seen.add(parsed.id)
    analyses.push(parsed)
  }
  return analyses.length > 0 ? analyses : undefined
}

function parseSubmission(raw: unknown): HomeworkSubmission | null | undefined {
  if (raw == null) return raw === null ? null : undefined
  if (!isRecord(raw)) return undefined
  if (typeof raw.submittedAt !== 'string' || !Number.isFinite(Date.parse(raw.submittedAt))) return undefined
  const text = typeof raw.text === 'string' && raw.text.trim() ? raw.text.trim() : undefined
  const assetPaths = Array.isArray(raw.assetPaths)
    ? raw.assetPaths
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
    : []
  return {
    submittedAt: new Date(raw.submittedAt).toISOString(),
    ...(text ? { text } : {}),
    ...(assetPaths.length > 0 ? { assetPaths } : {}),
  }
}

function parseStudentId(raw: string): { ok: true; studentId: string } | { ok: false; error: string } {
  const studentId = raw.trim()
  if (!studentId) return { ok: false, error: HOMEWORK_ERRORS.studentRequired }
  if (!isStableId(studentId)) return { ok: false, error: HOMEWORK_ERRORS.studentInvalid }
  return { ok: true, studentId }
}

function parseStudentField(raw: unknown): { ok: true; studentId: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: HOMEWORK_ERRORS.studentRequired }
  return parseStudentId(raw)
}

function assignmentTimestamp(now: string | undefined): { ok: true; value: string } | { ok: false } {
  if (now == null) return { ok: true, value: new Date().toISOString() }
  if (typeof now !== 'string' || !Number.isFinite(Date.parse(now))) return { ok: false }
  return { ok: true, value: new Date(now).toISOString() }
}

function optionalIso(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !Number.isFinite(Date.parse(raw))) return undefined
  return new Date(raw).toISOString()
}

function optionalStableId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const value = raw.trim()
  return isStableId(value) ? value : undefined
}

function isHomeworkStatus(value: unknown): value is HomeworkStatus {
  return (
    value === 'assigned' || value === 'completed' || value === 'not_completed' || value === 'reviewed'
  )
}

function isStableId(value: string): boolean {
  return value.length > 0 && !value.includes('::')
}

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return Boolean(raw) && typeof raw === 'object' && !Array.isArray(raw)
}
