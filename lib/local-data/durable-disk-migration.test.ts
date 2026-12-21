import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import {
  __resetReaderProgressClientForTests,
  hydrateReaderProgressFromDisk,
  isReaderProgressDiskActive,
  READER_PROGRESS_BROWSER_KEY,
} from '@/lib/local-data/reader-progress-disk-client'
import {
  __resetSavedWordsClientForTests,
  hydrateSavedWordsFromDisk,
  isSavedWordsDiskActive,
  SAVED_WORDS_BROWSER_KEY,
} from '@/lib/local-data/saved-words-disk-client'

const storage = new Map<string, string>()

function mockBrowser() {
  const ls = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value)
    },
    removeItem: (key: string) => {
      storage.delete(key)
    },
    clear: () => storage.clear(),
    key: (index: number) => Array.from(storage.keys())[index] ?? null,
    get length() {
      return storage.size
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: ls })
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: ls, dispatchEvent: () => true, addEventListener: () => {} },
  })
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const readerBrowser = JSON.stringify({
  wonders: { u3: { page: 4, updatedAt: '2026-12-15T20:00:00.000Z' } },
})
const wordsBrowser = JSON.stringify({
  byStudent: { stu_a: [{ word: 'oven' }] },
})

describe('browser migration waits for confirmed durable disk', () => {
  beforeEach(() => {
    storage.clear()
    mockBrowser()
    __resetReaderProgressClientForTests()
    __resetSavedWordsClientForTests()
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    __resetReaderProgressClientForTests()
    __resetSavedWordsClientForTests()
    storage.clear()
    vi.unstubAllGlobals()
  })

  it('keeps reader progress and saved words in the browser when disk storage is off', async () => {
    storage.set(READER_PROGRESS_BROWSER_KEY, readerBrowser)
    storage.set(SAVED_WORDS_BROWSER_KEY, wordsBrowser)
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: false, durableDisk: false }, 503)))

    expect(await hydrateReaderProgressFromDisk()).toBe(false)
    expect(await hydrateSavedWordsFromDisk()).toBe(false)
    expect(isReaderProgressDiskActive()).toBe(false)
    expect(isSavedWordsDiskActive()).toBe(false)
    expect(storage.get(READER_PROGRESS_BROWSER_KEY)).toBe(readerBrowser)
    expect(storage.get(SAVED_WORDS_BROWSER_KEY)).toBe(wordsBrowser)
  })

  it('does not remove browser copies when a 200 response omits durable disk', async () => {
    storage.set(READER_PROGRESS_BROWSER_KEY, readerBrowser)
    storage.set(SAVED_WORDS_BROWSER_KEY, wordsBrowser)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('saved-words')) return json({ ok: true, byStudent: {} })
        return json({ ok: true, progress: {} })
      }),
    )

    expect(await hydrateReaderProgressFromDisk()).toBe(false)
    expect(await hydrateSavedWordsFromDisk()).toBe(false)
    expect(storage.get(READER_PROGRESS_BROWSER_KEY)).toBe(readerBrowser)
    expect(storage.get(SAVED_WORDS_BROWSER_KEY)).toBe(wordsBrowser)
  })

  it('keeps browser copies when the durable write fails', async () => {
    storage.set(READER_PROGRESS_BROWSER_KEY, readerBrowser)
    storage.set(SAVED_WORDS_BROWSER_KEY, wordsBrowser)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'PUT') return json({ ok: false, error: 'disk full' }, 500)
        if (String(url).includes('saved-words')) return json({ ok: true, durableDisk: true, byStudent: {} })
        return json({ ok: true, durableDisk: true, progress: {} })
      }),
    )

    expect(await hydrateReaderProgressFromDisk()).toBe(false)
    expect(await hydrateSavedWordsFromDisk()).toBe(false)
    expect(isReaderProgressDiskActive()).toBe(false)
    expect(isSavedWordsDiskActive()).toBe(false)
    expect(storage.get(READER_PROGRESS_BROWSER_KEY)).toBe(readerBrowser)
    expect(storage.get(SAVED_WORDS_BROWSER_KEY)).toBe(wordsBrowser)
  })

  it('removes browser copies only after a confirmed durable migration', async () => {
    storage.set(READER_PROGRESS_BROWSER_KEY, readerBrowser)
    storage.set(SAVED_WORDS_BROWSER_KEY, wordsBrowser)
    const puts: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const href = String(url)
        if ((init?.method ?? 'GET') === 'PUT') {
          puts.push(href)
          return json({ ok: true, durableDisk: true })
        }
        if (href.includes('saved-words')) return json({ ok: true, durableDisk: true, byStudent: {} })
        return json({ ok: true, durableDisk: true, progress: {} })
      }),
    )

    expect(await hydrateReaderProgressFromDisk()).toBe(true)
    expect(await hydrateSavedWordsFromDisk()).toBe(true)
    expect(isReaderProgressDiskActive()).toBe(true)
    expect(isSavedWordsDiskActive()).toBe(true)
    expect(storage.get(READER_PROGRESS_BROWSER_KEY)).toBeUndefined()
    expect(storage.get(SAVED_WORDS_BROWSER_KEY)).toBeUndefined()
    expect(puts.some((href) => href.includes('reader-progress'))).toBe(true)
    expect(puts.some((href) => href.includes('saved-words'))).toBe(true)
  })

  it('leaves an existing browser copy in place when durable disk already has data', async () => {
    storage.set(READER_PROGRESS_BROWSER_KEY, readerBrowser)
    storage.set(SAVED_WORDS_BROWSER_KEY, wordsBrowser)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'PUT') return json({ ok: false }, 500)
        if (String(url).includes('saved-words')) {
          return json({
            ok: true,
            durableDisk: true,
            byStudent: { stu_a: [{ word: 'already' }] },
          })
        }
        return json({
          ok: true,
          durableDisk: true,
          progress: { wonders: { u3: { page: 2, updatedAt: '2026-12-15T20:00:00.000Z' } } },
        })
      }),
    )

    expect(await hydrateReaderProgressFromDisk()).toBe(true)
    expect(await hydrateSavedWordsFromDisk()).toBe(true)
    expect(storage.get(READER_PROGRESS_BROWSER_KEY)).toBe(readerBrowser)
    expect(storage.get(SAVED_WORDS_BROWSER_KEY)).toBe(wordsBrowser)
  })
})
