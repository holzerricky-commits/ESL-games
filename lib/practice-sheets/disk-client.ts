'use client'

import { assertDurableDiskWrite, readDurableDiskJson } from '@/lib/local-data/durable-disk-response'
import {
  clearPracticeSheetResultForStudent,
  emptyPracticeSheetsDiskPayload,
  getPracticeSheetResultForStudent,
  mergePracticeSheetItemMark,
  normalizePracticeSheetsDiskPayload,
  prunePracticeSheetResults,
  removePracticeSheet,
  removePracticeSheetResults,
  setPracticeSheetResultForStudent,
  upsertPracticeSheet,
  type PracticeItemResult,
  type PracticeSheet,
  type PracticeSheetResult,
  type PracticeSheetsDiskPayload,
} from '@/lib/practice-sheets/types'

const PERSIST_DEBOUNCE_MS = 300

/** Stable empty list so `useSyncExternalStore` snapshots stay referentially equal. */
export const EMPTY_PRACTICE_SHEETS: PracticeSheet[] = []

type PersistErrorHandler = (message: string) => void

let cache: PracticeSheetsDiskPayload = emptyPracticeSheetsDiskPayload()
let hydrated = false
let hydratePromise: Promise<boolean> | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null
let pendingPayload: PracticeSheetsDiskPayload | null = null
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) listener()
}

export function subscribePracticeSheets(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function isPracticeSheetsHydrated(): boolean {
  return hydrated
}

async function persistPayloadToDisk(payload: PracticeSheetsDiskPayload): Promise<void> {
  const res = await fetch('/api/local-data/practice-sheets', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  await assertDurableDiskWrite(res)
}

function schedulePersist(payload: PracticeSheetsDiskPayload, onError?: PersistErrorHandler): void {
  pendingPayload = payload
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = null
    const next = pendingPayload
    pendingPayload = null
    if (!next) return
    void persistPayloadToDisk(next).catch((err) => {
      onError?.(err instanceof Error ? err.message : 'Could not save practice sheets to disk.')
    })
  }, PERSIST_DEBOUNCE_MS)
}

export function flushPracticeSheetsToDisk(): void {
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  const payload = pendingPayload
  pendingPayload = null
  if (!payload) return
  void persistPayloadToDisk(payload).catch(() => {})
}

export async function hydratePracticeSheetsFromDisk(): Promise<boolean> {
  if (typeof window === 'undefined') return false
  if (hydrated) return true
  if (hydratePromise) return hydratePromise
  hydratePromise = (async () => {
    try {
      const res = await fetch('/api/local-data/practice-sheets', { cache: 'no-store' })
      const body = await readDurableDiskJson(res)
      if (!body) return false
      cache = normalizePracticeSheetsDiskPayload(body)
      hydrated = true
      notify()
      return true
    } catch {
      return false
    } finally {
      if (!hydrated) hydratePromise = null
    }
  })()
  return hydratePromise
}

export function getPracticeSheets(): PracticeSheet[] {
  return cache.sheets.length > 0 ? cache.sheets : EMPTY_PRACTICE_SHEETS
}

export function getPracticeSheetById(sheetId: string): PracticeSheet | null {
  const id = sheetId.trim()
  if (!id) return null
  return cache.sheets.find((sheet) => sheet.id === id) ?? null
}

function commit(next: PracticeSheetsDiskPayload, onError?: PersistErrorHandler): void {
  // Always a new sheets array so useSyncExternalStore re-renders when only results change.
  cache = {
    sheets: [...next.sheets],
    resultsByStudent: prunePracticeSheetResults(next.sheets, next.resultsByStudent),
  }
  notify()
  schedulePersist(cache, onError)
}

export function savePracticeSheet(
  sheet: PracticeSheet,
  onPersistError?: PersistErrorHandler,
): PracticeSheet | null {
  if (!hydrated) return null
  const sheets = upsertPracticeSheet(cache.sheets, sheet)
  commit(
    {
      sheets,
      resultsByStudent: prunePracticeSheetResults(sheets, cache.resultsByStudent),
    },
    onPersistError,
  )
  return sheet
}

export function deletePracticeSheet(
  sheetId: string,
  onPersistError?: PersistErrorHandler,
): boolean {
  if (!hydrated) return false
  const id = sheetId.trim()
  if (!id) return false
  if (!cache.sheets.some((sheet) => sheet.id === id)) return false
  commit(
    {
      sheets: removePracticeSheet(cache.sheets, id),
      resultsByStudent: removePracticeSheetResults(cache.resultsByStudent, id),
    },
    onPersistError,
  )
  return true
}

export function getPracticeSheetResult(
  studentId: string,
  sheetId: string,
): PracticeSheetResult | null {
  return getPracticeSheetResultForStudent(cache.resultsByStudent, studentId, sheetId)
}

export function savePracticeSheetResult(
  studentId: string,
  result: PracticeSheetResult,
  onPersistError?: PersistErrorHandler,
): PracticeSheetResult | null {
  if (!hydrated) return null
  const sid = studentId.trim()
  if (!sid) return null
  const sheet = getPracticeSheetById(result.sheetId)
  if (!sheet) return null
  const known = new Set(sheet.items.map((item) => item.id))
  const byItem: PracticeSheetResult['byItem'] = {}
  for (const [itemId, mark] of Object.entries(result.byItem)) {
    if (!known.has(itemId)) continue
    if (mark === 'hit' || mark === 'miss') byItem[itemId] = mark
  }
  if (Object.keys(byItem).length === 0) return null
  const cleaned: PracticeSheetResult = {
    sheetId: sheet.id,
    byItem,
    updatedAt: result.updatedAt || new Date().toISOString(),
  }
  commit(
    {
      sheets: cache.sheets,
      resultsByStudent: setPracticeSheetResultForStudent(cache.resultsByStudent, sid, cleaned),
    },
    onPersistError,
  )
  return cleaned
}

/** Merge one item mark (Give the form Right/Again) and persist. */
export function markPracticeSheetItem(
  studentId: string,
  sheetId: string,
  itemId: string,
  mark: PracticeItemResult,
  onPersistError?: PersistErrorHandler,
): PracticeSheetResult | null {
  if (!hydrated) return null
  const sheet = getPracticeSheetById(sheetId)
  if (!sheet) return null
  const prev = getPracticeSheetResult(studentId, sheet.id)
  const next = mergePracticeSheetItemMark(sheet, prev, itemId, mark)
  if (!next) return null
  return savePracticeSheetResult(studentId, next, onPersistError)
}

/** Clear one student’s result for one sheet (Give the form Try again). */
export function clearPracticeSheetResult(
  studentId: string,
  sheetId: string,
  onPersistError?: PersistErrorHandler,
): boolean {
  if (!hydrated) return false
  const sid = studentId.trim()
  const id = sheetId.trim()
  if (!sid || !id) return false
  if (!getPracticeSheetResult(sid, id)) return true
  commit(
    {
      sheets: cache.sheets,
      resultsByStudent: clearPracticeSheetResultForStudent(cache.resultsByStudent, sid, id),
    },
    onPersistError,
  )
  return true
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => flushPracticeSheetsToDisk())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPracticeSheetsToDisk()
  })
}
