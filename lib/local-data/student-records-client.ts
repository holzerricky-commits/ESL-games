'use client'

import { toast } from 'sonner'
import { DURABLE_DISK_DISABLED_ERROR, responseConfirmsDurableDisk } from '@/lib/local-data/durable-disk-response'
import { isBusySaveMessage } from '@/lib/local-data/save-busy'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import type { StudentProgressRecord, StudentRecord } from '@/lib/types'

const STUDENTS_LS_KEY = 'esl_students'
const PROGRESS_LS_KEY = 'esl_student_progress'
const PERSIST_DEBOUNCE_MS = 300
const SAVE_ATTEMPTS = 2

let diskActive = false
let studentsCache: StudentRecord[] | null = null
let progressCache: Record<string, StudentProgressRecord> | null = null
let hydratePromise: Promise<boolean> | null = null
let studentsPersistTimer: ReturnType<typeof setTimeout> | null = null
let progressPersistTimer: ReturnType<typeof setTimeout> | null = null
let pendingStudentsFlush: StudentRecord[] | null = null
let pendingProgressFlush: Record<string, StudentProgressRecord> | null = null
let studentsWriteChain: Promise<void> = Promise.resolve()
let avatarBackfillStarted = false

function dedupeStudents(parsed: StudentRecord[]): StudentRecord[] {
  const seen = new Set<string>()
  const deduped: StudentRecord[] = []
  for (const student of parsed) {
    if (!student || typeof student.id !== 'string' || typeof student.name !== 'string') continue
    if (seen.has(student.id)) continue
    seen.add(student.id)
    deduped.push(student)
  }
  return deduped
}

function readStudentsFromLocalStorage(): StudentRecord[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STUDENTS_LS_KEY)
    const parsed = raw ? (JSON.parse(raw) as StudentRecord[]) : []
    return dedupeStudents(parsed)
  } catch {
    return []
  }
}

function readProgressFromLocalStorage(): Record<string, StudentProgressRecord> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(PROGRESS_LS_KEY)
    return raw ? (JSON.parse(raw) as Record<string, StudentProgressRecord>) : {}
  } catch {
    return {}
  }
}

export function isStudentRecordsDiskActive(): boolean {
  return diskActive
}

/** Fired after student records are loaded from disk into memory (safe to render lists). */
export const STUDENT_RECORDS_HYDRATED_EVENT = 'esl-student-records-hydrated'

function notifyStudentRecordsHydrated(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(STUDENT_RECORDS_HYDRATED_EVENT))
}

export function getCachedStudents(): StudentRecord[] | null {
  return studentsCache
}

export function getCachedStudentProgress(): Record<string, StudentProgressRecord> | null {
  return progressCache
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function toastSaveError(error: unknown, fallback: string): void {
  const message = error instanceof Error ? error.message : fallback
  toast.error(isBusySaveMessage(message) ? fallback : message)
}

async function putJson(url: string, body: unknown): Promise<void> {
  let lastError: unknown
  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      if (res.ok && responseConfirmsDurableDisk(payload)) return
      const message =
        payload.error ?? (res.ok ? DURABLE_DISK_DISABLED_ERROR : `Save failed (${res.status})`)
      const error = new Error(message)
      const retry = !res.ok && res.status >= 500 && isBusySaveMessage(message) && attempt < SAVE_ATTEMPTS - 1
      if (!retry) throw error
      lastError = error
    } catch (error) {
      lastError = error
      const message = error instanceof Error ? error.message : ''
      if (!isBusySaveMessage(message) || attempt === SAVE_ATTEMPTS - 1) throw error
    }
    await delay(200 * (attempt + 1))
  }
  throw lastError instanceof Error ? lastError : new Error('Could not save. Try again.')
}

async function persistStudentsToDisk(students: StudentRecord[]): Promise<void> {
  await putJson('/api/local-data/students', { students })
}

/** Serialize student writes so an older in-flight save cannot finish after a newer one. */
function enqueueStudentWrite(students: StudentRecord[]): Promise<void> {
  const task = studentsWriteChain.then(() => persistStudentsToDisk(students))
  studentsWriteChain = task.then(
    () => undefined,
    () => undefined,
  )
  return task
}

async function persistProgressToDisk(progress: Record<string, StudentProgressRecord>): Promise<void> {
  await putJson('/api/local-data/student-progress', { progress })
}

function scheduleStudentsPersist(students: StudentRecord[]) {
  pendingStudentsFlush = students
  if (studentsPersistTimer) clearTimeout(studentsPersistTimer)
  studentsPersistTimer = setTimeout(() => {
    studentsPersistTimer = null
    const payload = pendingStudentsFlush
    pendingStudentsFlush = null
    if (!payload) return
    void enqueueStudentWrite(payload).catch((err) => {
      toastSaveError(err, 'Could not save students. Try again.')
    })
  }, PERSIST_DEBOUNCE_MS)
}

function scheduleProgressPersist(progress: Record<string, StudentProgressRecord>) {
  pendingProgressFlush = progress
  if (progressPersistTimer) clearTimeout(progressPersistTimer)
  progressPersistTimer = setTimeout(() => {
    progressPersistTimer = null
    const payload = pendingProgressFlush
    pendingProgressFlush = null
    if (!payload) return
    void persistProgressToDisk(payload).catch((err) => {
      toastSaveError(err, 'Could not save student progress. Try again.')
    })
  }, PERSIST_DEBOUNCE_MS)
}

export function flushStudentRecordsToDisk(): void {
  if (!diskActive) return
  if (studentsPersistTimer) {
    clearTimeout(studentsPersistTimer)
    studentsPersistTimer = null
  }
  if (progressPersistTimer) {
    clearTimeout(progressPersistTimer)
    progressPersistTimer = null
  }
  const students = pendingStudentsFlush ?? studentsCache
  const progress = pendingProgressFlush ?? progressCache
  pendingStudentsFlush = null
  pendingProgressFlush = null
  if (students) {
    void enqueueStudentWrite(students).catch(() => {})
  }
  if (progress) {
    void persistProgressToDisk(progress).catch(() => {})
  }
}

/**
 * Await the student-record save.
 * When durable disk is off, `saveStudent` has already written the browser copy.
 * Does not change the debounced save used by other edits.
 */
export async function persistStudentRecordsNow(): Promise<void> {
  if (!diskActive) return
  if (studentsPersistTimer) {
    clearTimeout(studentsPersistTimer)
    studentsPersistTimer = null
  }
  const students = pendingStudentsFlush ?? studentsCache
  pendingStudentsFlush = null
  if (!students) return
  await enqueueStudentWrite(students)
}

export function setCachedStudents(students: StudentRecord[]): void {
  studentsCache = dedupeStudents(students)
  if (diskActive) scheduleStudentsPersist(studentsCache)
}

export function setCachedStudentProgress(map: Record<string, StudentProgressRecord>): void {
  progressCache = map
  if (diskActive) scheduleProgressPersist(map)
}

/** Load students + progress from disk API; migrate out of localStorage when disk is empty. */
export async function hydrateStudentRecordsFromDisk(): Promise<boolean> {
  if (typeof window === 'undefined') return false
  if (diskActive) return true
  if (hydratePromise) return hydratePromise

  hydratePromise = (async () => {
    try {
      const [studentsRes, progressRes] = await Promise.all([
        fetch('/api/local-data/students', { cache: 'no-store' }),
        fetch('/api/local-data/student-progress', { cache: 'no-store' }),
      ])
      if (!studentsRes.ok || !progressRes.ok) return false

      const studentsPayload = (await studentsRes.json()) as { students?: StudentRecord[]; durableDisk?: unknown }
      const progressPayload = (await progressRes.json()) as {
        progress?: Record<string, StudentProgressRecord>
        durableDisk?: unknown
      }
      if (!responseConfirmsDurableDisk(studentsPayload) || !responseConfirmsDurableDisk(progressPayload)) {
        return false
      }

      let students = dedupeStudents(studentsPayload.students ?? []).map((student) => ({
        ...student,
        avatarUrl: resolveStudentAvatarUrl(student.id, student.avatarUrl),
      }))
      let progress = progressPayload.progress ?? {}
      if (!progress || typeof progress !== 'object' || Array.isArray(progress)) progress = {}

      const lsStudents = readStudentsFromLocalStorage()
      const lsProgress = readProgressFromLocalStorage()
      let migrated = false

      if (students.length === 0 && lsStudents.length > 0) {
        students = lsStudents.map((student) => ({
          ...student,
          avatarUrl: resolveStudentAvatarUrl(student.id, student.avatarUrl),
        }))
        await persistStudentsToDisk(students)
        try {
          localStorage.removeItem(STUDENTS_LS_KEY)
        } catch {
          /* ignore */
        }
        migrated = true
      }

      if (Object.keys(progress).length === 0 && Object.keys(lsProgress).length > 0) {
        progress = lsProgress
        await persistProgressToDisk(progress)
        try {
          localStorage.removeItem(PROGRESS_LS_KEY)
        } catch {
          /* ignore */
        }
        migrated = true
      }

      studentsCache = students
      progressCache = progress
      diskActive = true
      notifyStudentRecordsHydrated()

      if (!avatarBackfillStarted && students.length > 0) {
        avatarBackfillStarted = true
        void import('@/lib/students/student-avatar-client').then(({ backfillStudentAvatarsOnServer }) => {
          void backfillStudentAvatarsOnServer().then(() => {
            notifyStudentRecordsHydrated()
          })
        })
      }

      if (migrated) {
        toast.success('Student data is now saved on this PC (not in browser storage).')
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

export async function ensureStudentRecordsHydrated(): Promise<boolean> {
  return hydrateStudentRecordsFromDisk()
}

export function __resetStudentRecordsDiskClientForTests(): void {
  diskActive = false
  studentsCache = null
  progressCache = null
  hydratePromise = null
  avatarBackfillStarted = false
  if (studentsPersistTimer) clearTimeout(studentsPersistTimer)
  if (progressPersistTimer) clearTimeout(progressPersistTimer)
  studentsPersistTimer = null
  progressPersistTimer = null
  pendingStudentsFlush = null
  pendingProgressFlush = null
}

/** Test-only: mark the roster loaded without hydrating from the network. */
export function __activateStudentRecordsDiskForTests(students: StudentRecord[]): void {
  studentsCache = dedupeStudents(students)
  progressCache = progressCache ?? {}
  diskActive = true
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => flushStudentRecordsToDisk())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushStudentRecordsToDisk()
  })
}
