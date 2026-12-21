import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import {
  __resetHomeworkClientForTests,
  commitHomeworkWrap,
  getHomeworkStore,
  HOMEWORK_BROWSER_KEY,
  hydrateHomeworkFromDisk,
  isHomeworkDiskActive,
} from '@/lib/local-data/homework-disk-client'
import { HOMEWORK_ERRORS } from '@/lib/students/homework'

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

function assignBody() {
  return {
    action: 'wrap',
    studentId: 'stu_a',
    sessionId: 'class-14',
    policy: 'optional',
    choice: 'assigned',
    description: 'Read the story',
  }
}

describe('homework browser fallback', () => {
  beforeEach(() => {
    storage.clear()
    mockBrowser()
    __resetHomeworkClientForTests()
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    __resetHomeworkClientForTests()
    storage.clear()
    vi.unstubAllGlobals()
  })

  it('stores an assignment in the browser when the disk API is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline')
      }),
    )

    expect(await hydrateHomeworkFromDisk()).toBe(false)
    const saved = await commitHomeworkWrap(assignBody())
    expect(saved.ok).toBe(true)
    expect(isHomeworkDiskActive()).toBe(false)
    expect(storage.get(HOMEWORK_BROWSER_KEY)).toContain('hwa_class-14')
    expect(getHomeworkStore().byStudent.stu_a?.assignments['hwa_class-14']?.description).toBe('Read the story')
  })

  it('copies browser homework onto an empty disk once', async () => {
    const browserStore = {
      version: 1,
      byStudent: {
        stu_a: {
          assignments: {
            'hwa_class-14': {
              id: 'hwa_class-14',
              studentId: 'stu_a',
              assignedInSessionId: 'class-14',
              description: 'Story',
              status: 'assigned',
              assignedAt: '2026-12-17T15:00:00.000Z',
            },
          },
        },
      },
    }
    storage.set(HOMEWORK_BROWSER_KEY, JSON.stringify(browserStore))
    const posts: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'POST') {
          posts.push(JSON.parse(String(init?.body ?? '{}')))
          return jsonResponse({ ok: true, ...browserStore })
        }
        return jsonResponse({ ok: true, version: 1, byStudent: {} })
      }),
    )

    expect(await hydrateHomeworkFromDisk()).toBe(true)
    expect(isHomeworkDiskActive()).toBe(true)
    expect(storage.has(HOMEWORK_BROWSER_KEY)).toBe(false)
    expect(posts).toEqual([{ action: 'seed', confirmed: true, store: browserStore }])
    expect(getHomeworkStore().byStudent.stu_a?.assignments['hwa_class-14']?.description).toBe('Story')
  })

  it('does not replace a corrupt disk file or a corrupt browser value', async () => {
    storage.set(HOMEWORK_BROWSER_KEY, '{ not json')
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ ok: false, error: HOMEWORK_ERRORS.unreadable }, 409)))

    expect(await hydrateHomeworkFromDisk()).toBe(false)
    const saved = await commitHomeworkWrap(assignBody())
    expect(saved).toMatchObject({ ok: false, error: HOMEWORK_ERRORS.unreadable })
    expect(storage.get(HOMEWORK_BROWSER_KEY)).toBe('{ not json')

    __resetHomeworkClientForTests()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline')
      }),
    )
    storage.set(HOMEWORK_BROWSER_KEY, '{ still corrupt')
    expect(await hydrateHomeworkFromDisk()).toBe(false)
    const browserSave = await commitHomeworkWrap(assignBody())
    expect(browserSave).toMatchObject({ ok: false, httpStatus: 409 })
    expect(storage.get(HOMEWORK_BROWSER_KEY)).toBe('{ still corrupt')
  })

  it('keeps the browser copy when disk storage is unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        plainResponse({ ok: false, durableDisk: false, error: 'Durable disk storage is not configured.' }, 503),
      ),
    )

    expect(await hydrateHomeworkFromDisk()).toBe(false)
    expect(isHomeworkDiskActive()).toBe(false)
    const saved = await commitHomeworkWrap(assignBody())
    expect(saved.ok).toBe(true)
    expect(storage.get(HOMEWORK_BROWSER_KEY)).toContain('Read the story')
  })
})
