'use client'

import { toast } from 'sonner'
import { ensureStudentRecordsHydrated } from '@/lib/local-data/student-records-client'
import {
  emptyWeeklyScheduleDiskPayload,
  isWeeklyScheduleDiskPayloadEmpty,
  mergeWeeklyScheduleDiskPayload,
  normalizeWeeklyScheduleDiskPayload,
  type WeeklyScheduleDiskPayload,
} from '@/lib/local-data/weekly-schedule-disk-types'

export const WEEKLY_SCHEDULE_CONFIG_KEY = 'esl_weekly_schedule_config'
export const WEEKLY_SLOT_ASSIGNMENTS_KEY = 'esl_weekly_slot_assignments'
export const WEEKLY_SLOT_EXCEPTIONS_KEY = 'esl_weekly_slot_exceptions'

const PERSIST_DEBOUNCE_MS = 300

let diskActive = false
let cache: WeeklyScheduleDiskPayload | null = null
let hydratePromise: Promise<boolean> | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null
let pendingPayload: WeeklyScheduleDiskPayload | null = null
let persistGeneration = 0
let persistQueue: Promise<void> = Promise.resolve()

export function isWeeklyScheduleDiskActive(): boolean {
  return diskActive
}

export function getWeeklyScheduleDiskCache(): WeeklyScheduleDiskPayload | null {
  return cache
}

function readBrowserPayload(): WeeklyScheduleDiskPayload {
  if (typeof window === 'undefined') return emptyWeeklyScheduleDiskPayload()
  let config: Record<string, unknown> | null = null
  let assignments: unknown[] = []
  let exceptions: unknown[] = []
  try {
    const configRaw = localStorage.getItem(WEEKLY_SCHEDULE_CONFIG_KEY)
    if (configRaw) {
      const parsed = JSON.parse(configRaw) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        config = parsed as Record<string, unknown>
      }
    }
  } catch {
    /* ignore */
  }
  try {
    const assignmentsRaw = localStorage.getItem(WEEKLY_SLOT_ASSIGNMENTS_KEY)
    if (assignmentsRaw) {
      const parsed = JSON.parse(assignmentsRaw) as unknown
      if (Array.isArray(parsed)) assignments = parsed
    }
  } catch {
    /* ignore */
  }
  try {
    const exceptionsRaw = localStorage.getItem(WEEKLY_SLOT_EXCEPTIONS_KEY)
    if (exceptionsRaw) {
      const parsed = JSON.parse(exceptionsRaw) as unknown
      if (Array.isArray(parsed)) exceptions = parsed
    }
  } catch {
    /* ignore */
  }
  return { config, assignments, exceptions }
}

function clearBrowserKeys(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(WEEKLY_SCHEDULE_CONFIG_KEY)
    localStorage.removeItem(WEEKLY_SLOT_ASSIGNMENTS_KEY)
    localStorage.removeItem(WEEKLY_SLOT_EXCEPTIONS_KEY)
  } catch {
    /* ignore */
  }
}

async function persistPayloadToDisk(
  payload: WeeklyScheduleDiskPayload,
  options?: { keepalive?: boolean },
): Promise<void> {
  const res = await fetch('/api/local-data/weekly-schedule', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: options?.keepalive === true,
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error ?? `Save failed (${res.status})`)
  }
}

/** Only the newest payload is written. An older in-flight save cannot land after it. */
function enqueuePersist(payload: WeeklyScheduleDiskPayload, keepalive: boolean): Promise<void> {
  const generation = ++persistGeneration
  const run = persistQueue.then(async () => {
    if (generation !== persistGeneration) return
    await persistPayloadToDisk(payload, { keepalive })
  })
  persistQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

function schedulePersist(payload: WeeklyScheduleDiskPayload): void {
  pendingPayload = payload
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = null
    const next = pendingPayload
    pendingPayload = null
    if (!next) return
    void enqueuePersist(next, false).catch((err) => {
      const msg = err instanceof Error ? err.message : 'Could not save weekly schedule to disk.'
      toast.error(msg)
    })
  }, PERSIST_DEBOUNCE_MS)
}

function ensureCache(): WeeklyScheduleDiskPayload {
  if (!cache) cache = emptyWeeklyScheduleDiskPayload()
  return cache
}

export function setWeeklyScheduleConfigOnDiskCache(config: Record<string, unknown>): void {
  const next = { ...ensureCache(), config }
  cache = next
  if (diskActive) schedulePersist(next)
}

export function setWeeklySlotAssignmentsOnDiskCache(assignments: unknown[]): void {
  const next = { ...ensureCache(), assignments }
  cache = next
  if (diskActive) schedulePersist(next)
}

export function setWeeklySlotExceptionsOnDiskCache(exceptions: unknown[]): void {
  const next = { ...ensureCache(), exceptions }
  cache = next
  if (diskActive) schedulePersist(next)
}

export function setWeeklyScheduleDiskCache(
  payload: WeeklyScheduleDiskPayload,
  options?: { persist?: boolean },
): void {
  cache = normalizeWeeklyScheduleDiskPayload(payload)
  if (diskActive && options?.persist !== false) schedulePersist(cache)
}

export function flushWeeklyScheduleToDisk(): void {
  if (!diskActive) return
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  const payload = pendingPayload ?? cache
  pendingPayload = null
  if (!payload) return
  void enqueuePersist(payload, true).catch((err) => {
    const msg = err instanceof Error ? err.message : 'Could not save weekly schedule to disk.'
    toast.error(msg)
  })
}

export async function hydrateWeeklyScheduleFromDisk(): Promise<boolean> {
  if (typeof window === 'undefined') return false
  if (diskActive) return true
  if (hydratePromise) return hydratePromise

  hydratePromise = (async () => {
    try {
      // Slots written in this page load, before disk mode is on, live in localStorage.
      // Anything older is a leftover copy and must not resurrect a deleted time.
      const adoptBrowserOnlyAfterMs = Date.now() - 5000
      const res = await fetch('/api/local-data/weekly-schedule', { cache: 'no-store' })
      if (!res.ok) return false

      const body = (await res.json()) as WeeklyScheduleDiskPayload & { ok?: boolean }
      const diskPayload = normalizeWeeklyScheduleDiskPayload(body)
      const browser = readBrowserPayload()
      const merged = mergeWeeklyScheduleDiskPayload(diskPayload, browser, adoptBrowserOnlyAfterMs)

      // Roster must be loaded before weekly times become the live cache. Otherwise
      // orphan cleanup sees zero students and deletes every weekly time.
      const studentsReady = await ensureStudentRecordsHydrated()
      if (!studentsReady) return false

      cache = merged.payload
      diskActive = true

      const pruneLoadedSlots = async () => {
        // Dynamic import avoids a circular dependency with selectors.
        const mod = await import('@/lib/students/selectors')
        if (typeof mod.pruneOrphanWeeklySlots === 'function') {
          mod.pruneOrphanWeeklySlots()
        }
      }

      if (merged.changed) {
        try {
          await enqueuePersist(merged.payload, false)
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not save weekly schedule to disk.'
          toast.error(msg)
          await pruneLoadedSlots()
          return true
        }
        if (isWeeklyScheduleDiskPayloadEmpty(diskPayload)) {
          toast.success('Weekly schedule is now saved on this PC (not only in the browser).')
        }
      }
      clearBrowserKeys()
      await pruneLoadedSlots()

      return true
    } catch {
      return false
    } finally {
      if (!diskActive) hydratePromise = null
    }
  })()

  return hydratePromise
}

export function __resetWeeklyScheduleDiskClientForTests(): void {
  diskActive = false
  cache = null
  hydratePromise = null
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = null
  pendingPayload = null
  persistGeneration = 0
  persistQueue = Promise.resolve()
}

/** Test-only: mark disk mode active without hydrating from the network. */
export function __activateWeeklyScheduleDiskForTests(payload?: WeeklyScheduleDiskPayload): void {
  cache = normalizeWeeklyScheduleDiskPayload(payload ?? emptyWeeklyScheduleDiskPayload())
  diskActive = true
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => flushWeeklyScheduleToDisk())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushWeeklyScheduleToDisk()
  })
}
