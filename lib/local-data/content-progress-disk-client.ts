'use client'

import { toast } from 'sonner'
import { DURABLE_DISK_DISABLED_ERROR, readDurableDiskJson, responseConfirmsDurableDisk } from '@/lib/local-data/durable-disk-response'
import {
  applyContentProgressCommand,
  CONTENT_PROGRESS_BROWSER_KEY,
  CONTENT_PROGRESS_ERRORS,
  emptyContentProgressStore,
  isContentProgressDocument,
  isContentProgressStoreEmpty,
  loadContentProgressText,
  parseContentProgressDocument,
  type ContentProgressCommandResult,
  type ContentProgressLoad,
  type ContentProgressStore,
} from '@/lib/students/content-progress'

export { CONTENT_PROGRESS_BROWSER_KEY }

const API_PATH = '/api/local-data/content-progress'

let diskActive = false
let diskBlocked = false
let blockedError = ''
let cache: ContentProgressStore | null = null
let hydratePromise: Promise<boolean> | null = null

export function isContentProgressDiskActive(): boolean {
  return diskActive
}

export function getContentProgressBlockError(): string | null {
  return diskBlocked ? blockedError : null
}

export function __resetContentProgressClientForTests(): void {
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

function readBrowserStore(): ContentProgressLoad {
  if (typeof window === 'undefined') return { ok: true, store: emptyContentProgressStore() }
  try {
    const raw = localStorage.getItem(CONTENT_PROGRESS_BROWSER_KEY)
    if (raw == null) return { ok: true, store: emptyContentProgressStore() }
    return loadContentProgressText(raw)
  } catch {
    return { ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable }
  }
}

function writeBrowserStore(store: ContentProgressStore): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(CONTENT_PROGRESS_BROWSER_KEY, JSON.stringify(store))
}

export function getContentProgressStore(): ContentProgressStore {
  if (diskActive && cache) return cache
  const browser = readBrowserStore()
  return browser.ok ? browser.store : emptyContentProgressStore()
}

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as { error?: string }
  return payload.error || CONTENT_PROGRESS_ERRORS.unreadable
}

export async function hydrateContentProgressFromDisk(): Promise<boolean> {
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

      if (!isContentProgressDocument(body)) {
        block(CONTENT_PROGRESS_ERRORS.unreadable)
        return false
      }
      const loaded = parseContentProgressDocument(body)
      if (!loaded.ok) {
        block(loaded.error)
        return false
      }

      let store = loaded.store
      const browser = readBrowserStore()
      let migrated = false
      if (browser.ok && isContentProgressStoreEmpty(store) && !isContentProgressStoreEmpty(browser.store)) {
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
        const parsed = parseContentProgressDocument(seededBody)
        if (!parsed.ok) return false
        store = parsed.store
        localStorage.removeItem(CONTENT_PROGRESS_BROWSER_KEY)
        migrated = true
      }

      cache = store
      diskActive = true
      if (migrated) {
        toast.success('Lesson progress is now saved on this PC (not only in the browser).')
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

export async function commitContentProgress(body: unknown): Promise<ContentProgressCommandResult> {
  if (hydratePromise) await hydratePromise
  if (diskBlocked) return { ok: false, error: blockedError, httpStatus: 409 }
  if (diskActive) return commitOnDisk(body)
  return commitInBrowser(body)
}

async function commitOnDisk(body: unknown): Promise<ContentProgressCommandResult> {
  const res = await fetch(API_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string
    studentId?: string
    partKey?: string
    record?: { updatedAt?: string } | null
  }
  if (res.status === 409) {
    const error = payload.error || CONTENT_PROGRESS_ERRORS.unreadable
    block(error)
    return { ok: false, error, httpStatus: 409 }
  }
  if (!res.ok || !responseConfirmsDurableDisk(payload)) {
    return {
      ok: false,
      error: payload.error || (res.ok ? DURABLE_DISK_DISABLED_ERROR : 'Could not save lesson progress.'),
      httpStatus: res.ok ? 503 : 400,
    }
  }
  const updatedAt =
    payload.record && typeof payload.record.updatedAt === 'string' ? payload.record.updatedAt : undefined
  const applied = applyContentProgressCommand(cache ?? emptyContentProgressStore(), body, { now: updatedAt })
  if (applied.ok) cache = applied.store
  return applied
}

function commitInBrowser(body: unknown): ContentProgressCommandResult {
  const loaded = readBrowserStore()
  if (!loaded.ok) return { ok: false, error: loaded.error, httpStatus: 409 }
  const applied = applyContentProgressCommand(loaded.store, body)
  if (!applied.ok) return applied
  try {
    writeBrowserStore(applied.store)
  } catch {
    return { ok: false, error: 'Could not save lesson progress in the browser.', httpStatus: 400 }
  }
  cache = applied.store
  return applied
}
