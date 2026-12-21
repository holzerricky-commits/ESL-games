'use client'

import { toast } from 'sonner'
import { DURABLE_DISK_DISABLED_ERROR, readDurableDiskJson, responseConfirmsDurableDisk } from '@/lib/local-data/durable-disk-response'
import {
  applyHomeworkAnalysis,
  applyHomeworkFile,
  applyHomeworkReview,
  applyHomeworkTeacherDecision,
  applyHomeworkWrap,
  emptyHomeworkStore,
  HOMEWORK_BROWSER_KEY,
  HOMEWORK_ERRORS,
  isHomeworkDocument,
  isHomeworkStoreEmpty,
  loadHomeworkText,
  mergeParsedAssignment,
  parseHomeworkDocument,
  type HomeworkAssignment,
  type HomeworkCommandResult,
  type HomeworkLoad,
  type HomeworkReviewCommandResult,
  type HomeworkStore,
} from '@/lib/students/homework'

export { HOMEWORK_BROWSER_KEY }

const API_PATH = '/api/local-data/homework'

let diskActive = false
let diskBlocked = false
let blockedError = ''
let cache: HomeworkStore | null = null
let hydratePromise: Promise<boolean> | null = null

export function isHomeworkDiskActive(): boolean {
  return diskActive
}

export function getHomeworkBlockError(): string | null {
  return diskBlocked ? blockedError : null
}

export function __resetHomeworkClientForTests(): void {
  diskActive = false
  diskBlocked = false
  blockedError = ''
  cache = null
  hydratePromise = null
}

function block(error: string): void {
  diskBlocked = true
  blockedError = error
  toast.error(error)
}

function readBrowserStore(): HomeworkLoad {
  if (typeof window === 'undefined') return { ok: true, store: emptyHomeworkStore() }
  try {
    const raw = localStorage.getItem(HOMEWORK_BROWSER_KEY)
    if (raw == null) return { ok: true, store: emptyHomeworkStore() }
    return loadHomeworkText(raw)
  } catch {
    return { ok: false, error: HOMEWORK_ERRORS.unreadable }
  }
}

function writeBrowserStore(store: HomeworkStore): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(HOMEWORK_BROWSER_KEY, JSON.stringify(store))
}

export function getHomeworkStore(): HomeworkStore {
  if (diskActive && cache) return cache
  const browser = readBrowserStore()
  return browser.ok ? browser.store : emptyHomeworkStore()
}

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as { error?: string }
  return payload.error || HOMEWORK_ERRORS.unreadable
}

export async function hydrateHomeworkFromDisk(): Promise<boolean> {
  if (typeof window === 'undefined') return false
  if (diskActive) return true
  if (hydratePromise) return hydratePromise

  hydratePromise = (async () => {
    try {
      const res = await fetch(API_PATH, { cache: 'no-store' })
      if (res.status === 409) {
        block(await readError(res))
        return false
      }
      const body = await readDurableDiskJson(res)
      if (!body) return false

      if (!isHomeworkDocument(body)) {
        block(HOMEWORK_ERRORS.unreadable)
        return false
      }
      const loaded = parseHomeworkDocument(body)
      if (!loaded.ok) {
        block(loaded.error)
        return false
      }

      let store = loaded.store
      const browser = readBrowserStore()
      let migrated = false
      if (browser.ok && isHomeworkStoreEmpty(store) && !isHomeworkStoreEmpty(browser.store)) {
        const seeded = await fetch(API_PATH, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'seed', confirmed: true, store: browser.store }),
        })
        if (seeded.status === 409) {
          block(await readError(seeded))
          return false
        }
        const seededBody = await readDurableDiskJson(seeded)
        if (!seededBody) return false
        const parsed = parseHomeworkDocument(seededBody)
        if (!parsed.ok) return false
        store = parsed.store
        localStorage.removeItem(HOMEWORK_BROWSER_KEY)
        migrated = true
      }

      cache = store
      diskActive = true
      if (migrated) {
        toast.success('Homework is now saved on this PC (not only in the browser).')
      }
      return true
    } catch {
      return false
    } finally {
      if (!diskActive) hydratePromise = null
    }
  })()

  return hydratePromise
}

export async function commitHomeworkWrap(body: unknown): Promise<HomeworkCommandResult> {
  return commitHomework(body, applyHomeworkWrap)
}

export async function commitHomeworkReview(body: unknown): Promise<HomeworkReviewCommandResult> {
  return commitHomework(body, applyHomeworkReview)
}

export async function commitHomeworkFile(body: unknown): Promise<HomeworkReviewCommandResult> {
  return commitHomework(body, applyHomeworkFile)
}

export async function commitHomeworkAnalysis(body: unknown): Promise<HomeworkReviewCommandResult> {
  return commitHomework(body, applyHomeworkAnalysis)
}

export async function commitHomeworkTeacherDecision(body: unknown): Promise<HomeworkReviewCommandResult> {
  return commitHomework(body, applyHomeworkTeacherDecision)
}

function rememberAssignment(raw: unknown): void {
  const next = mergeParsedAssignment(cache ?? getHomeworkStore(), raw)
  if (next) cache = next
}

export async function uploadHomeworkFile(input: {
  studentId: string
  assignmentId: string
  file: File
  submissionId?: string
}): Promise<{ ok: true; assignment: HomeworkAssignment; submissionId: string } | { ok: false; error: string }> {
  if (hydratePromise) await hydratePromise
  if (!diskActive) {
    return { ok: false, error: DURABLE_DISK_DISABLED_ERROR }
  }
  const form = new FormData()
  form.set('studentId', input.studentId)
  form.set('assignmentId', input.assignmentId)
  if (input.submissionId) form.set('submissionId', input.submissionId)
  form.set('file', input.file)
  const res = await fetch('/api/local-data/homework/files', { method: 'POST', body: form })
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string
    assignment?: unknown
    submissionId?: string
  }
  if (!res.ok || !responseConfirmsDurableDisk(payload)) {
    return { ok: false, error: payload.error || (res.ok ? DURABLE_DISK_DISABLED_ERROR : 'Could not save that file.') }
  }
  rememberAssignment(payload.assignment)
  const submissionId = typeof payload.submissionId === 'string' ? payload.submissionId : input.submissionId
  const assignment = payload.assignment as HomeworkAssignment | undefined
  if (!assignment || !submissionId) return { ok: false, error: 'Could not save that file.' }
  return { ok: true, assignment, submissionId }
}

export async function requestHomeworkAnalysis(input: {
  studentId: string
  assignmentId: string
  submissionId: string
}): Promise<{ ok: true; assignment: HomeworkAssignment } | { ok: false; error: string }> {
  if (hydratePromise) await hydratePromise
  if (!diskActive) return { ok: false, error: DURABLE_DISK_DISABLED_ERROR }
  const res = await fetch('/api/local-data/homework/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const payload = (await res.json().catch(() => ({}))) as { error?: string; assignment?: unknown }
  if (!res.ok || !responseConfirmsDurableDisk(payload)) {
    return { ok: false, error: payload.error || (res.ok ? DURABLE_DISK_DISABLED_ERROR : 'Could not read that homework.') }
  }
  rememberAssignment(payload.assignment)
  const assignment = payload.assignment as HomeworkAssignment | undefined
  if (!assignment) return { ok: false, error: 'Could not read that homework.' }
  return { ok: true, assignment }
}

async function commitHomework<T extends HomeworkCommandResult | HomeworkReviewCommandResult>(
  body: unknown,
  apply: (store: HomeworkStore, body: unknown, options?: { now?: string }) => T,
): Promise<T> {
  if (hydratePromise) await hydratePromise
  if (diskBlocked) return { ok: false, error: blockedError, httpStatus: 409 } as T
  if (diskActive) return commitOnDisk(body, apply)
  return commitInBrowser(body, apply)
}

async function commitOnDisk<T extends HomeworkCommandResult | HomeworkReviewCommandResult>(
  body: unknown,
  apply: (store: HomeworkStore, body: unknown, options?: { now?: string }) => T,
): Promise<T> {
  const res = await fetch(API_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string
    assignment?: { assignedAt?: string } | null
  }
  if (res.status === 409) {
    const error = payload.error || HOMEWORK_ERRORS.unreadable
    block(error)
    return { ok: false, error, httpStatus: 409 } as T
  }
  if (!res.ok || !responseConfirmsDurableDisk(payload)) {
    return {
      ok: false,
      error: payload.error || (res.ok ? DURABLE_DISK_DISABLED_ERROR : 'Could not save homework.'),
      httpStatus: res.ok ? 503 : 400,
    } as T
  }
  const assignedAt =
    payload.assignment && typeof payload.assignment.assignedAt === 'string' ? payload.assignment.assignedAt : undefined
  const applied = apply(cache ?? emptyHomeworkStore(), body, { now: assignedAt })
  if (applied.ok) cache = applied.store
  return applied
}

function commitInBrowser<T extends HomeworkCommandResult | HomeworkReviewCommandResult>(
  body: unknown,
  apply: (store: HomeworkStore, body: unknown, options?: { now?: string }) => T,
): T {
  const loaded = readBrowserStore()
  if (!loaded.ok) return { ok: false, error: loaded.error, httpStatus: 409 } as T
  const applied = apply(loaded.store, body)
  if (!applied.ok) return applied
  try {
    writeBrowserStore(applied.store)
  } catch {
    return { ok: false, error: 'Could not save homework in the browser.', httpStatus: 400 } as T
  }
  cache = applied.store
  return applied
}
