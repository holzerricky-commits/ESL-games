import { describe, expect, it } from 'vitest'
import {
  emptyWeeklyScheduleDiskPayload,
  mergeWeeklyScheduleDiskPayload,
} from '@/lib/local-data/weekly-schedule-disk-types'

const NOW = Date.parse('2026-12-02T16:00:00.000Z')

function slot(id: string, updatedAt: string, studentId = 'student-1') {
  return {
    id,
    dayOfWeek: 1,
    startMinute: 600,
    durationMinutes: 30,
    studentId,
    createdAt: updatedAt,
    updatedAt,
  }
}

describe('mergeWeeklyScheduleDiskPayload', () => {
  it('keeps a weekly time written in this page load when the disk file already has other data', () => {
    const disk = {
      ...emptyWeeklyScheduleDiskPayload(),
      config: { workingDays: [1, 2, 3, 4, 5] },
      assignments: [slot('disk-slot', '2026-11-01T00:00:00.000Z', 'student-2')],
    }
    const browser = {
      ...emptyWeeklyScheduleDiskPayload(),
      assignments: [slot('fresh-slot', '2026-12-02T16:00:01.000Z')],
    }
    const merged = mergeWeeklyScheduleDiskPayload(disk, browser, NOW - 5000)
    expect(merged.changed).toBe(true)
    expect(merged.payload.assignments.map((row) => (row as { id: string }).id)).toEqual([
      'disk-slot',
      'fresh-slot',
    ])
  })

  it('does not bring back a weekly time that only exists in an old browser copy', () => {
    const disk = {
      ...emptyWeeklyScheduleDiskPayload(),
      assignments: [slot('disk-slot', '2026-11-01T00:00:00.000Z')],
    }
    const browser = {
      ...emptyWeeklyScheduleDiskPayload(),
      assignments: [slot('deleted-slot', '2026-01-01T00:00:00.000Z')],
    }
    const merged = mergeWeeklyScheduleDiskPayload(disk, browser, NOW - 5000)
    expect(merged.changed).toBe(false)
    expect(merged.payload.assignments.map((row) => (row as { id: string }).id)).toEqual(['disk-slot'])
  })

  it('keeps the newer copy when the same weekly time is in both places', () => {
    const disk = {
      ...emptyWeeklyScheduleDiskPayload(),
      assignments: [slot('slot-1', '2026-11-01T00:00:00.000Z')],
    }
    const newer = slot('slot-1', '2026-12-02T16:00:01.000Z')
    newer.startMinute = 660
    const browser = {
      ...emptyWeeklyScheduleDiskPayload(),
      assignments: [newer],
    }
    const merged = mergeWeeklyScheduleDiskPayload(disk, browser, NOW - 5000)
    expect(merged.changed).toBe(true)
    expect(merged.payload.assignments).toEqual([newer])
  })
})
