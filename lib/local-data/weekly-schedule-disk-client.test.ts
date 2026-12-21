import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import {
  __activateStudentRecordsDiskForTests,
  __resetStudentRecordsDiskClientForTests,
} from '@/lib/local-data/student-records-client'
import {
  __activateWeeklyScheduleDiskForTests,
  __resetWeeklyScheduleDiskClientForTests,
  hydrateWeeklyScheduleFromDisk,
  isWeeklyScheduleDiskActive,
  WEEKLY_SLOT_ASSIGNMENTS_KEY,
} from '@/lib/local-data/weekly-schedule-disk-client'
import {
  getWeeklySlotAssignments,
  pruneOrphanWeeklySlots,
  upsertWeeklySlotAssignment,
} from '@/lib/students/selectors'
import type { StudentRecord } from '@/lib/types'

const storage = new Map<string, string>()

function mockBrowserStorage() {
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
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: ls,
  })
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: ls,
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    },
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

function seedStudent(id = 'student-1'): StudentRecord {
  const timeZone =
    typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' : 'UTC'
  return {
    id,
    name: 'Lina',
    createdAt: '2026-04-20T10:00:00.000Z',
    updatedAt: '2026-04-20T10:00:00.000Z',
    assignedQuizIds: [],
    timeZone,
  }
}

function slot(id: string, studentId: string, updatedAt: string) {
  return {
    id,
    dayOfWeek: 1,
    startMinute: 10 * 60,
    durationMinutes: 30,
    studentId,
    createdAt: updatedAt,
    updatedAt,
  }
}

describe('weekly schedule durability', () => {
  beforeEach(() => {
    storage.clear()
    mockBrowserStorage()
    __resetWeeklyScheduleDiskClientForTests()
    __resetStudentRecordsDiskClientForTests()
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    __resetWeeklyScheduleDiskClientForTests()
    __resetStudentRecordsDiskClientForTests()
    storage.clear()
    vi.unstubAllGlobals()
  })

  it('does not delete saved weekly times when the roster is still loading', async () => {
    let releaseStudents: () => void = () => {}
    const studentsGate = new Promise<void>((resolve) => {
      releaseStudents = resolve
    })
    const puts: unknown[] = []
    const kept = slot('slot-1', 'student-1', '2026-11-01T00:00:00.000Z')

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const href = String(url)
        const method = init?.method ?? 'GET'
        if (href.includes('/api/local-data/students') && method === 'GET') {
          await studentsGate
          return jsonResponse({ students: [seedStudent()] })
        }
        if (href.includes('/api/local-data/student-progress')) {
          return jsonResponse({ progress: {} })
        }
        if (href.includes('/api/local-data/weekly-schedule') && method === 'PUT') {
          puts.push(JSON.parse(String(init?.body ?? '{}')))
          return jsonResponse({ ok: true })
        }
        if (href.includes('/api/local-data/weekly-schedule')) {
          return jsonResponse({
            ok: true,
            config: null,
            assignments: [kept],
            exceptions: [],
          })
        }
        return jsonResponse({ ok: false }, 404)
      }),
    )

    const hydratePromise = hydrateWeeklyScheduleFromDisk()
    await Promise.resolve()
    expect(pruneOrphanWeeklySlots()).toBe(0)
    releaseStudents()
    await hydratePromise

    expect(getWeeklySlotAssignments().map((row) => row.id)).toEqual(['slot-1'])
    expect(puts.some((body) => Array.isArray((body as { assignments?: unknown[] }).assignments) && (body as { assignments: unknown[] }).assignments.length === 0)).toBe(false)
  })

  it('keeps a weekly time set before disk mode turns on', async () => {
    const fresh = slot('fresh-slot', 'student-1', new Date().toISOString())
    localStorage.setItem(WEEKLY_SLOT_ASSIGNMENTS_KEY, JSON.stringify([fresh]))
    const puts: unknown[] = []

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const href = String(url)
        const method = init?.method ?? 'GET'
        if (href.includes('/api/local-data/students') && method === 'GET') {
          return jsonResponse({ students: [seedStudent()] })
        }
        if (href.includes('/api/local-data/student-progress')) {
          return jsonResponse({ progress: {} })
        }
        if (href.includes('/api/local-data/weekly-schedule') && method === 'PUT') {
          puts.push(JSON.parse(String(init?.body ?? '{}')))
          return jsonResponse({ ok: true })
        }
        if (href.includes('/api/local-data/weekly-schedule')) {
          return jsonResponse({
            ok: true,
            config: { workingDays: [1, 2, 3, 4, 5], startMinute: 9 * 60, endMinute: 17 * 60 },
            assignments: [],
            exceptions: [],
          })
        }
        return jsonResponse({ ok: false }, 404)
      }),
    )

    await hydrateWeeklyScheduleFromDisk()

    expect(getWeeklySlotAssignments().map((row) => row.id)).toEqual(['fresh-slot'])
    expect(localStorage.getItem(WEEKLY_SLOT_ASSIGNMENTS_KEY)).toBeNull()
    expect(puts.some((body) => JSON.stringify(body).includes('fresh-slot'))).toBe(true)
  })

  it('keeps the browser weekly time when the disk write does not confirm durable storage', async () => {
    const fresh = slot('fresh-slot', 'student-1', new Date().toISOString())
    const raw = JSON.stringify([fresh])
    localStorage.setItem(WEEKLY_SLOT_ASSIGNMENTS_KEY, raw)

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const href = String(url)
        const method = init?.method ?? 'GET'
        if (href.includes('/api/local-data/weekly-schedule') && method === 'PUT') {
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (href.includes('/api/local-data/students') && method === 'GET') {
          return jsonResponse({ students: [seedStudent()] })
        }
        if (href.includes('/api/local-data/student-progress')) {
          return jsonResponse({ progress: {} })
        }
        if (href.includes('/api/local-data/weekly-schedule')) {
          return jsonResponse({ ok: true, config: null, assignments: [], exceptions: [] })
        }
        return jsonResponse({ ok: false }, 404)
      }),
    )

    expect(await hydrateWeeklyScheduleFromDisk()).toBe(false)
    expect(isWeeklyScheduleDiskActive()).toBe(false)
    expect(localStorage.getItem(WEEKLY_SLOT_ASSIGNMENTS_KEY)).toBe(raw)
  })

  it('does not prune weekly times until the roster has loaded', () => {
    __activateWeeklyScheduleDiskForTests({
      config: null,
      assignments: [slot('slot-1', 'student-1', '2026-11-01T00:00:00.000Z')],
      exceptions: [],
    })

    expect(pruneOrphanWeeklySlots()).toBe(0)
    expect(getWeeklySlotAssignments()).toHaveLength(1)

    __activateStudentRecordsDiskForTests([seedStudent()])
    expect(pruneOrphanWeeklySlots()).toBe(0)
    expect(getWeeklySlotAssignments()).toHaveLength(1)

    __activateStudentRecordsDiskForTests([])
    expect(pruneOrphanWeeklySlots()).toBe(1)
    expect(getWeeklySlotAssignments()).toHaveLength(0)
  })

  it('writes a newly set weekly time immediately, without waiting for the debounce', async () => {
    __activateStudentRecordsDiskForTests([seedStudent()])
    __activateWeeklyScheduleDiskForTests({
      config: {
        workingDays: [1, 2, 3, 4, 5],
        startMinute: 9 * 60,
        endMinute: 17 * 60,
        slotMinutes: 30,
        slotTimesAnchoredToStudentTz: true,
      },
      assignments: [],
      exceptions: [],
    })

    const calls: Array<{ url: string; keepalive?: boolean; body: string }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({
          url: String(url),
          keepalive: init?.keepalive,
          body: String(init?.body ?? ''),
        })
        return jsonResponse({ ok: true })
      }),
    )

    const result = upsertWeeklySlotAssignment({
      dayOfWeek: 1,
      startMinute: 10 * 60,
      durationMinutes: 30,
      studentId: 'student-1',
    })
    expect(result.ok).toBe(true)
    await Promise.resolve()

    const weeklyPuts = calls.filter(
      (call) => call.url.includes('/api/local-data/weekly-schedule') && call.body.includes('student-1'),
    )
    expect(weeklyPuts.length).toBeGreaterThan(0)
    expect(weeklyPuts.every((call) => call.keepalive === true)).toBe(true)
  })
})
