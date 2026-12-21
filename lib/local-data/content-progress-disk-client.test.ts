import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import {
  __resetContentProgressClientForTests,
  commitContentProgress,
  CONTENT_PROGRESS_BROWSER_KEY,
  getContentProgressStore,
  hydrateContentProgressFromDisk,
  isContentProgressDiskActive,
} from '@/lib/local-data/content-progress-disk-client'
import { CONTENT_PROGRESS_ERRORS } from '@/lib/students/content-progress'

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

function jsonResponse(body: unknown, status = 200): Response {
  const payload =
    status >= 200 && status < 300 && body && typeof body === 'object' && !Array.isArray(body)
      ? { ...(body as Record<string, unknown>), durableDisk: true }
      : body
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function plainResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const part = { bookId: 'wonders', unitId: 'u3', lessonId: 'lesson-1', partId: 'part-story' }

function confirmBody() {
  return {
    action: 'confirm',
    confirmed: true,
    studentId: 'stu_a',
    part,
    status: 'completed',
    source: 'end_class',
    confirmedInSessionId: 'session-14',
  }
}

describe('content progress browser fallback', () => {
  beforeEach(() => {
    storage.clear()
    mockBrowser()
    __resetContentProgressClientForTests()
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    __resetContentProgressClientForTests()
    storage.clear()
    vi.unstubAllGlobals()
  })

  it('stores an explicit confirmation in the browser when the disk API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('offline')
    }))

    expect(await hydrateContentProgressFromDisk()).toBe(false)
    const saved = await commitContentProgress(confirmBody())
    expect(saved.ok).toBe(true)
    expect(isContentProgressDiskActive()).toBe(false)
    expect(storage.get(CONTENT_PROGRESS_BROWSER_KEY)).toContain('part-story')
    expect(getContentProgressStore().byStudent.stu_a?.parts['wonders::u3::lesson-1::part-story']?.status).toBe(
      'completed',
    )
  })

  it('copies browser confirmations onto an empty disk once, then stops reading the browser', async () => {
    const browserStore = {
      version: 1,
      byStudent: {
        stu_a: {
          parts: {
            'wonders::u3::lesson-1::part-story': {
              status: 'in_progress',
              updatedAt: '2026-12-15T20:00:00.000Z',
              source: 'end_class',
              part,
            },
          },
        },
      },
    }
    storage.set(CONTENT_PROGRESS_BROWSER_KEY, JSON.stringify(browserStore))
    const posts: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'POST') {
          posts.push(JSON.parse(String(init?.body ?? '{}')))
          return jsonResponse({ ok: true, ...browserStore })
        }
        return jsonResponse({ ok: true, version: 1, byStudent: {} })
      }),
    )

    expect(await hydrateContentProgressFromDisk()).toBe(true)
    expect(isContentProgressDiskActive()).toBe(true)
    expect(storage.has(CONTENT_PROGRESS_BROWSER_KEY)).toBe(false)
    expect(posts).toEqual([{ action: 'seed', confirmed: true, store: browserStore }])
    expect(getContentProgressStore().byStudent.stu_a?.parts['wonders::u3::lesson-1::part-story']?.status).toBe(
      'in_progress',
    )
  })

  it('does not replace a corrupt disk file or a corrupt browser value', async () => {
    storage.set(CONTENT_PROGRESS_BROWSER_KEY, '{ not json')
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable }, 409)))

    expect(await hydrateContentProgressFromDisk()).toBe(false)
    const saved = await commitContentProgress(confirmBody())
    expect(saved).toMatchObject({ ok: false, error: CONTENT_PROGRESS_ERRORS.unreadable })
    expect(storage.get(CONTENT_PROGRESS_BROWSER_KEY)).toBe('{ not json')
    const fetchMock = vi.mocked(fetch)
    expect(fetchMock.mock.calls.some((call) => (call[1] as RequestInit | undefined)?.method === 'POST')).toBe(false)

    __resetContentProgressClientForTests()
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('offline')
    }))
    storage.set(CONTENT_PROGRESS_BROWSER_KEY, '{ still corrupt')
    expect(await hydrateContentProgressFromDisk()).toBe(false)
    const browserSave = await commitContentProgress(confirmBody())
    expect(browserSave).toMatchObject({ ok: false, httpStatus: 409 })
    expect(storage.get(CONTENT_PROGRESS_BROWSER_KEY)).toBe('{ still corrupt')
  })

  it('keeps the browser copy when disk storage is unavailable', async () => {
    storage.set(CONTENT_PROGRESS_BROWSER_KEY, JSON.stringify({ version: 1, byStudent: {} }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => plainResponse({ ok: false, durableDisk: false, error: 'Durable disk storage is not configured.' }, 503)),
    )

    expect(await hydrateContentProgressFromDisk()).toBe(false)
    expect(isContentProgressDiskActive()).toBe(false)
    const saved = await commitContentProgress(confirmBody())
    expect(saved.ok).toBe(true)
    expect(storage.get(CONTENT_PROGRESS_BROWSER_KEY)).toContain('part-story')
  })

  it('keeps the browser copy when HTTP success does not confirm durable disk', async () => {
    const browserStore = {
      version: 1,
      byStudent: {
        stu_a: {
          parts: {
            'wonders::u3::lesson-1::part-story': {
              status: 'completed',
              updatedAt: '2026-12-15T20:00:00.000Z',
              source: 'end_class',
              part,
            },
          },
        },
      },
    }
    storage.set(CONTENT_PROGRESS_BROWSER_KEY, JSON.stringify(browserStore))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => plainResponse({ ok: true, version: 1, byStudent: {} })),
    )

    expect(await hydrateContentProgressFromDisk()).toBe(false)
    expect(isContentProgressDiskActive()).toBe(false)
    expect(storage.get(CONTENT_PROGRESS_BROWSER_KEY)).toBe(JSON.stringify(browserStore))
    expect(vi.mocked(fetch).mock.calls.some((call) => (call[1] as RequestInit | undefined)?.method === 'POST')).toBe(false)
  })

  it('keeps the browser copy when the durable migration write fails', async () => {
    const browserStore = {
      version: 1,
      byStudent: {
        stu_a: {
          parts: {
            'wonders::u3::lesson-1::part-story': {
              status: 'completed',
              updatedAt: '2026-12-15T20:00:00.000Z',
              source: 'end_class',
              part,
            },
          },
        },
      },
    }
    storage.set(CONTENT_PROGRESS_BROWSER_KEY, JSON.stringify(browserStore))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'POST') return plainResponse({ ok: false, error: 'disk full' }, 500)
        return jsonResponse({ ok: true, version: 1, byStudent: {} })
      }),
    )

    expect(await hydrateContentProgressFromDisk()).toBe(false)
    expect(isContentProgressDiskActive()).toBe(false)
    expect(storage.get(CONTENT_PROGRESS_BROWSER_KEY)).toBe(JSON.stringify(browserStore))
  })
})
