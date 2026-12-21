import { readFile } from 'node:fs/promises'
import { CONTENT_PROGRESS_JSON_PATH } from '@/lib/local-data/student-records-paths'
import { writeJsonFileAtomic } from '@/lib/local-data/write-json-file-atomic'
import {
  applyContentProgressCommand,
  CONTENT_PROGRESS_ERRORS,
  CONTENT_PROGRESS_VERSION,
  emptyContentProgressStore,
  isContentProgressDocument,
  isContentProgressStoreEmpty,
  loadContentProgressText,
  parseContentProgressDocument,
  parseContentProgressStudentId,
  type ContentProgressCommandResult,
  type ContentProgressLoad,
  type ContentProgressStore,
} from '@/lib/students/content-progress'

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

export async function readContentProgressFromDisk(
  filePath: string = CONTENT_PROGRESS_JSON_PATH,
): Promise<ContentProgressLoad> {
  let raw: string
  try {
    raw = await readFile(filePath, 'utf8')
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return { ok: true, store: emptyContentProgressStore() }
    return { ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable }
  }
  return loadContentProgressText(raw)
}

type ContentProgressFileState =
  | { kind: 'missing' }
  | { kind: 'corrupt' }
  | { kind: 'foreign' }
  | { kind: 'unsupported' }
  | { kind: 'ready'; store: ContentProgressStore }

/** Distinguishes a broken file from a different document so restore can replace only the broken one. */
async function readContentProgressFileState(filePath: string): Promise<ContentProgressFileState> {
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
  if (!isContentProgressDocument(parsed)) return { kind: 'foreign' }
  const loaded = parseContentProgressDocument(parsed)
  if (!loaded.ok) {
    return loaded.error === CONTENT_PROGRESS_ERRORS.unsupportedVersion
      ? { kind: 'unsupported' }
      : { kind: 'corrupt' }
  }
  return { kind: 'ready', store: loaded.store }
}

/**
 * Backup restore. Replaces a missing, empty, valid, or JSON-corrupt file with the
 * validated backup. A foreign document or an unsupported version is left untouched.
 */
async function restoreContentProgressStore(
  body: Record<string, unknown>,
  filePath: string = CONTENT_PROGRESS_JSON_PATH,
): Promise<{ status: number; body: Record<string, unknown> }> {
  return enqueueWrite(async () => {
    if (body.confirmed !== true) {
      return { status: 400, body: { ok: false, error: CONTENT_PROGRESS_ERRORS.confirmationRequired } }
    }
    if (!isContentProgressDocument(body.store)) {
      return { status: 400, body: { ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable } }
    }
    const parsed = parseContentProgressDocument(body.store)
    if (!parsed.ok) return { status: 409, body: { ok: false, error: parsed.error } }
    const current = await readContentProgressFileState(filePath)
    if (current.kind === 'foreign') {
      return { status: 409, body: { ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable } }
    }
    if (current.kind === 'unsupported') {
      return { status: 409, body: { ok: false, error: CONTENT_PROGRESS_ERRORS.unsupportedVersion } }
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
export async function seedEmptyContentProgress(
  body: unknown,
  filePath: string = CONTENT_PROGRESS_JSON_PATH,
): Promise<
  | { ok: true; store: ContentProgressStore }
  | { ok: false; error: string; httpStatus: 400 | 409 }
> {
  return enqueueWrite(async () => {
    if (!isRecord(body) || body.confirmed !== true) {
      return { ok: false, error: CONTENT_PROGRESS_ERRORS.confirmationRequired, httpStatus: 400 }
    }
    const loaded = await readContentProgressFromDisk(filePath)
    if (!loaded.ok) return { ok: false, error: loaded.error, httpStatus: 409 }
    if (!isContentProgressStoreEmpty(loaded.store)) {
      return { ok: false, error: CONTENT_PROGRESS_ERRORS.alreadyExists, httpStatus: 409 }
    }
    if (!isContentProgressDocument(body.store)) {
      return { ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable, httpStatus: 400 }
    }
    const parsed = parseContentProgressDocument(body.store)
    if (!parsed.ok) return { ok: false, error: parsed.error, httpStatus: 409 }
    if (!isContentProgressStoreEmpty(parsed.store)) {
      await writeJsonFileAtomic(filePath, parsed.store)
    }
    return { ok: true, store: parsed.store }
  })
}

/**
 * Read-modify-write one explicit confirmation or clear.
 * The whole operation is queued so two confirms cannot drop each other.
 * A rejected command does not write. An unreadable file is never replaced.
 */
export async function commitContentProgressCommand(
  body: unknown,
  options?: { filePath?: string; now?: string },
): Promise<ContentProgressCommandResult> {
  const filePath = options?.filePath ?? CONTENT_PROGRESS_JSON_PATH
  return enqueueWrite(async () => {
    const loaded = await readContentProgressFromDisk(filePath)
    if (!loaded.ok) return { ok: false, error: loaded.error, httpStatus: 409 }
    const applied = applyContentProgressCommand(loaded.store, body, { now: options?.now })
    if (!applied.ok) return applied
    if (applied.store !== loaded.store) {
      await writeJsonFileAtomic(filePath, applied.store)
    }
    return applied
  })
}

export async function getContentProgressResponse(args: {
  studentId: string | null
  filePath?: string
}): Promise<{ status: number; body: Record<string, unknown> }> {
  if (args.studentId != null) {
    const student = parseContentProgressStudentId(args.studentId)
    if (!student.ok) return { status: 400, body: { ok: false, error: student.error } }
  }
  try {
    const loaded = await readContentProgressFromDisk(args.filePath)
    if (!loaded.ok) return { status: 409, body: { ok: false, error: loaded.error } }
    if (args.studentId == null) {
      return {
        status: 200,
        body: { ok: true, version: loaded.store.version, byStudent: loaded.store.byStudent },
      }
    }
    const studentId = args.studentId.trim()
    return {
      status: 200,
      body: {
        ok: true,
        version: CONTENT_PROGRESS_VERSION,
        studentId,
        parts: loaded.store.byStudent[studentId]?.parts ?? {},
      },
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { status: 500, body: { ok: false, error: message } }
  }
}

export async function postContentProgressResponse(
  body: unknown,
  options?: { filePath?: string; now?: string },
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    if (isRecord(body) && body.action === 'restore') {
      return restoreContentProgressStore(body, options?.filePath)
    }
    if (isRecord(body) && body.action === 'seed') {
      const seeded = await seedEmptyContentProgress(body, options?.filePath)
      if (!seeded.ok) return { status: seeded.httpStatus, body: { ok: false, error: seeded.error } }
      return {
        status: 200,
        body: { ok: true, version: seeded.store.version, byStudent: seeded.store.byStudent },
      }
    }
    const result = await commitContentProgressCommand(body, options)
    if (!result.ok) return { status: result.httpStatus, body: { ok: false, error: result.error } }
    return {
      status: 200,
      body: {
        ok: true,
        studentId: result.studentId,
        partKey: result.partKey,
        record: result.record,
      },
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { status: 500, body: { ok: false, error: message } }
  }
}

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return Boolean(raw) && typeof raw === 'object' && !Array.isArray(raw)
}

export function contentProgressMethodNotAllowed(): {
  status: 405
  headers: { Allow: 'GET, POST' }
  body: { ok: false; error: string }
} {
  return {
    status: 405,
    headers: { Allow: 'GET, POST' },
    body: {
      ok: false,
      error: 'Content progress changes only through an explicit teacher confirmation.',
    },
  }
}
