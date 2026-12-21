import { readFile } from 'node:fs/promises'
import { HOMEWORK_JSON_PATH } from '@/lib/local-data/student-records-paths'
import { writeJsonFileAtomic } from '@/lib/local-data/write-json-file-atomic'
import {
  applyHomeworkAnalysis,
  applyHomeworkFile,
  applyHomeworkReview,
  applyHomeworkTeacherDecision,
  applyHomeworkWrap,
  emptyHomeworkStore,
  HOMEWORK_ERRORS,
  isHomeworkDocument,
  isHomeworkStoreEmpty,
  loadHomeworkText,
  parseHomeworkDocument,
  type HomeworkCommandResult,
  type HomeworkLoad,
  type HomeworkReviewCommandResult,
  type HomeworkStore,
} from '@/lib/students/homework'

let writeQueue = Promise.resolve()

function enqueueWrite<T>(writer: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(writer)
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

function errorCode(error: unknown): string {
  if (!error || typeof error !== 'object' || !('code' in error)) return ''
  return String((error as { code?: string }).code ?? '')
}

export async function readHomeworkFromDisk(filePath: string = HOMEWORK_JSON_PATH): Promise<HomeworkLoad> {
  let raw: string
  try {
    raw = await readFile(filePath, 'utf8')
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return { ok: true, store: emptyHomeworkStore() }
    return { ok: false, error: HOMEWORK_ERRORS.unreadable }
  }
  return loadHomeworkText(raw)
}

type HomeworkFileState =
  | { kind: 'missing' }
  | { kind: 'corrupt' }
  | { kind: 'foreign' }
  | { kind: 'unsupported' }
  | { kind: 'ready'; store: HomeworkStore }

async function readHomeworkFileState(filePath: string): Promise<HomeworkFileState> {
  let raw: string
  try {
    raw = await readFile(filePath, 'utf8')
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return { kind: 'missing' }
    return { kind: 'corrupt' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return { kind: 'corrupt' }
  }
  if (!isHomeworkDocument(parsed)) return { kind: 'foreign' }
  const loaded = parseHomeworkDocument(parsed)
  if (!loaded.ok) {
    return loaded.error === HOMEWORK_ERRORS.unsupportedVersion ? { kind: 'unsupported' } : { kind: 'corrupt' }
  }
  return { kind: 'ready', store: loaded.store }
}

/**
 * Backup restore. Replaces a missing, empty, valid, or JSON-corrupt file with the
 * validated backup. A foreign document or an unsupported version is left untouched.
 */
async function restoreHomeworkStore(
  body: Record<string, unknown>,
  filePath: string = HOMEWORK_JSON_PATH,
): Promise<{ status: number; body: Record<string, unknown> }> {
  return enqueueWrite(async () => {
    if (body.confirmed !== true) {
      return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.confirmationRequired } }
    }
    if (!isHomeworkDocument(body.store)) {
      return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.unreadable } }
    }
    const parsed = parseHomeworkDocument(body.store)
    if (!parsed.ok) return { status: 409, body: { ok: false, error: parsed.error } }
    const current = await readHomeworkFileState(filePath)
    if (current.kind === 'foreign') {
      return { status: 409, body: { ok: false, error: HOMEWORK_ERRORS.unreadable } }
    }
    if (current.kind === 'unsupported') {
      return { status: 409, body: { ok: false, error: HOMEWORK_ERRORS.unsupportedVersion } }
    }
    await writeJsonFileAtomic(filePath, parsed.store)
    return {
      status: 200,
      body: { ok: true, version: parsed.store.version, byStudent: parsed.store.byStudent },
    }
  })
}

/**
 * Copy an already-confirmed store onto disk only when the file is missing or empty.
 * Used when browser storage is moving onto this PC. Refuses a corrupt or occupied file.
 */
export async function seedEmptyHomework(
  body: unknown,
  filePath: string = HOMEWORK_JSON_PATH,
): Promise<{ ok: true; store: HomeworkStore } | { ok: false; error: string; httpStatus: 400 | 409 }> {
  return enqueueWrite(async () => {
    if (!isRecord(body) || body.confirmed !== true) {
      return { ok: false, error: HOMEWORK_ERRORS.confirmationRequired, httpStatus: 400 }
    }
    const loaded = await readHomeworkFromDisk(filePath)
    if (!loaded.ok) return { ok: false, error: loaded.error, httpStatus: 409 }
    if (!isHomeworkStoreEmpty(loaded.store)) {
      return { ok: false, error: HOMEWORK_ERRORS.alreadyExists, httpStatus: 409 }
    }
    if (!isHomeworkDocument(body.store)) {
      return { ok: false, error: HOMEWORK_ERRORS.unreadable, httpStatus: 400 }
    }
    const parsed = parseHomeworkDocument(body.store)
    if (!parsed.ok) return { ok: false, error: parsed.error, httpStatus: 409 }
    if (!isHomeworkStoreEmpty(parsed.store)) {
      await writeJsonFileAtomic(filePath, parsed.store)
    }
    return { ok: true, store: parsed.store }
  })
}

/**
 * Read-modify-write one class homework choice.
 * Queued so two finishes cannot drop each other's assignments.
 * A rejected choice does not write. An unreadable file is never replaced.
 */
export async function commitHomeworkWrap(
  body: unknown,
  options?: { filePath?: string; now?: string },
): Promise<HomeworkCommandResult> {
  const filePath = options?.filePath ?? HOMEWORK_JSON_PATH
  return enqueueWrite(async () => {
    const loaded = await readHomeworkFromDisk(filePath)
    if (!loaded.ok) return { ok: false, error: loaded.error, httpStatus: 409 }
    const applied = applyHomeworkWrap(loaded.store, body, { now: options?.now })
    if (!applied.ok) return applied
    if (applied.store !== loaded.store) {
      await writeJsonFileAtomic(filePath, applied.store)
    }
    return applied
  })
}

/**
 * Record one teacher review.
 * Queued with wraps so the two cannot drop each other's rows.
 * A rejected review does not write.
 */
export async function commitHomeworkReview(
  body: unknown,
  options?: { filePath?: string },
): Promise<HomeworkReviewCommandResult> {
  return commitHomeworkRecord(body, applyHomeworkReview, options)
}

export async function commitHomeworkFile(
  body: unknown,
  options?: { filePath?: string },
): Promise<HomeworkReviewCommandResult> {
  return commitHomeworkRecord(body, applyHomeworkFile, options)
}

export async function commitHomeworkAnalysis(
  body: unknown,
  options?: { filePath?: string },
): Promise<HomeworkReviewCommandResult> {
  return commitHomeworkRecord(body, applyHomeworkAnalysis, options)
}

export async function commitHomeworkTeacherDecision(
  body: unknown,
  options?: { filePath?: string },
): Promise<HomeworkReviewCommandResult> {
  return commitHomeworkRecord(body, applyHomeworkTeacherDecision, options)
}

async function commitHomeworkRecord(
  body: unknown,
  apply: (store: HomeworkStore, body: unknown) => HomeworkReviewCommandResult,
  options?: { filePath?: string },
): Promise<HomeworkReviewCommandResult> {
  const filePath = options?.filePath ?? HOMEWORK_JSON_PATH
  return enqueueWrite(async () => {
    const loaded = await readHomeworkFromDisk(filePath)
    if (!loaded.ok) return { ok: false, error: loaded.error, httpStatus: 409 }
    const applied = apply(loaded.store, body)
    if (!applied.ok) return applied
    if (applied.store !== loaded.store) {
      await writeJsonFileAtomic(filePath, applied.store)
    }
    return applied
  })
}

export async function getHomeworkResponse(args: {
  filePath?: string
} = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    const loaded = await readHomeworkFromDisk(args.filePath)
    if (!loaded.ok) return { status: 409, body: { ok: false, error: loaded.error } }
    return {
      status: 200,
      body: { ok: true, version: loaded.store.version, byStudent: loaded.store.byStudent },
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { status: 500, body: { ok: false, error: message } }
  }
}

export async function postHomeworkResponse(
  body: unknown,
  options?: { filePath?: string; now?: string },
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    if (isRecord(body) && body.action === 'restore') {
      return restoreHomeworkStore(body, options?.filePath)
    }
    if (isRecord(body) && body.action === 'seed') {
      const seeded = await seedEmptyHomework(body, options?.filePath)
      if (!seeded.ok) return { status: seeded.httpStatus, body: { ok: false, error: seeded.error } }
      return {
        status: 200,
        body: { ok: true, version: seeded.store.version, byStudent: seeded.store.byStudent },
      }
    }
    if (isRecord(body) && body.action === 'review') {
      return assignmentResponse(await commitHomeworkReview(body, options))
    }
    if (isRecord(body) && body.action === 'file') {
      return assignmentResponse(await commitHomeworkFile(body, options))
    }
    if (isRecord(body) && body.action === 'analysis') {
      return assignmentResponse(await commitHomeworkAnalysis(body, options))
    }
    if (isRecord(body) && body.action === 'decide') {
      return assignmentResponse(await commitHomeworkTeacherDecision(body, options))
    }
    const result = await commitHomeworkWrap(body, options)
    if (!result.ok) return { status: result.httpStatus, body: { ok: false, error: result.error } }
    return {
      status: 200,
      body: {
        ok: true,
        studentId: result.studentId,
        outcome: result.outcome,
        assignment: result.assignment,
      },
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { status: 500, body: { ok: false, error: message } }
  }
}

function assignmentResponse(result: HomeworkReviewCommandResult): { status: number; body: Record<string, unknown> } {
  if (!result.ok) return { status: result.httpStatus, body: { ok: false, error: result.error } }
  return { status: 200, body: { ok: true, studentId: result.studentId, assignment: result.assignment } }
}

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return Boolean(raw) && typeof raw === 'object' && !Array.isArray(raw)
}

export function homeworkMethodNotAllowed(): {
  status: 405
  headers: { Allow: 'GET, POST' }
  body: { ok: false; error: string }
} {
  return {
    status: 405,
    headers: { Allow: 'GET, POST' },
    body: {
      ok: false,
      error: 'Homework changes use a homework command.',
    },
  }
}
