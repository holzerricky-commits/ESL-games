import { describe, expect, it } from 'vitest'
import {
  LOCAL_DATA_BACKUP_KIND,
  resolveWeeklyScheduleRestore,
  validateBackupPayload,
  WEEKLY_SLOT_EXCEPTIONS_BACKUP_KEY,
  weeklyScheduleFieldsForBackup,
} from '@/lib/local-data-backup'

describe('validateBackupPayload', () => {
  it('accepts minimal valid payload', () => {
    const p = validateBackupPayload({
      kind: LOCAL_DATA_BACKUP_KIND,
      version: 1,
      exportedAt: '2026-05-02T12:00:00.000Z',
      localStorage: { esl_quizzes: '[]', esl_students: null },
    })
    expect(p).not.toBeNull()
    expect(p!.localStorage['esl_quizzes']).toBe('[]')
    expect(p!.localStorage['esl_students']).toBeNull()
  })

  it('rejects bad keys', () => {
    expect(
      validateBackupPayload({
        version: 1,
        localStorage: { evil: '{}' },
      }),
    ).toBeNull()
  })

  it('rejects non-string values', () => {
    expect(
      validateBackupPayload({
        version: 1,
        localStorage: { esl_quizzes: 123 },
      }),
    ).toBeNull()
  })
})

describe('weekly schedule backup', () => {
  const moved = { id: 'ex-1', slotId: 'slot-1', localDate: '2026-12-08', type: 'rescheduled' }

  it('stores one-off cancels and moves with the weekly pattern', () => {
    const fields = weeklyScheduleFieldsForBackup({
      config: { workingDays: [1] },
      assignments: [{ id: 'slot-1' }],
      exceptions: [moved],
    })
    expect(JSON.parse(fields[WEEKLY_SLOT_EXCEPTIONS_BACKUP_KEY]!)).toEqual([moved])
    expect(JSON.parse(fields.esl_weekly_slot_assignments!)).toEqual([{ id: 'slot-1' }])
  })

  it('writes an empty exception list when nothing was cancelled or moved', () => {
    const fields = weeklyScheduleFieldsForBackup({
      assignments: [],
      exceptions: [],
    })
    expect(fields[WEEKLY_SLOT_EXCEPTIONS_BACKUP_KEY]).toBe('[]')
  })

  it('restores a moved class from the backup instead of the time still on disk', () => {
    const restored = resolveWeeklyScheduleRestore({
      localStorage: weeklyScheduleFieldsForBackup({
        config: { workingDays: [2] },
        assignments: [{ id: 'slot-1' }],
        exceptions: [moved],
      }),
      current: {
        config: { workingDays: [1] },
        assignments: [{ id: 'slot-old' }],
        exceptions: [],
      },
    })
    expect(restored).toEqual({
      config: { workingDays: [2] },
      assignments: [{ id: 'slot-1' }],
      exceptions: [moved],
    })
  })

  it('keeps one-off changes on this PC when the backup never recorded them', () => {
    const restored = resolveWeeklyScheduleRestore({
      localStorage: {
        esl_weekly_schedule_config: JSON.stringify({ workingDays: [1] }),
        esl_weekly_slot_assignments: JSON.stringify([{ id: 'slot-1' }]),
      },
      current: {
        config: null,
        assignments: [],
        exceptions: [moved],
      },
    })
    expect(restored?.exceptions).toEqual([moved])
    expect(restored?.assignments).toEqual([{ id: 'slot-1' }])
  })
})
