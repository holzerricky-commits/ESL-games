import { describe, expect, it } from 'vitest'
import {
  evaluateTeachingAvailability,
  isTeachingAvailabilityOverrideError,
  teachingAvailabilityFailure,
} from '@/lib/schedule/teaching-availability'

describe('evaluateTeachingAvailability', () => {
  it('blocks non-working days', () => {
    const result = evaluateTeachingAvailability({
      dayOfWeek: 0,
      startMinute: 10 * 60,
      durationMinutes: 30,
      workingDays: [1, 2, 3, 4, 5],
      rangeStartMinute: 9 * 60,
      rangeEndMinute: 17 * 60,
    })
    expect(result).toEqual({
      ok: false,
      reason: 'day',
      error: 'Unavailable that day.',
    })
  })

  it('blocks hours that spill past the teaching range', () => {
    const result = evaluateTeachingAvailability({
      dayOfWeek: 1,
      startMinute: 16 * 60 + 30,
      durationMinutes: 60,
      workingDays: [1, 2, 3, 4, 5],
      rangeStartMinute: 9 * 60,
      rangeEndMinute: 17 * 60,
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toBe('hours')
  })

  it('passes in-range slots', () => {
    const result = evaluateTeachingAvailability({
      dayOfWeek: 1,
      startMinute: 10 * 60,
      durationMinutes: 30,
      workingDays: [1, 2, 3, 4, 5],
      rangeStartMinute: 9 * 60,
      rangeEndMinute: 17 * 60,
    })
    expect(result).toEqual({ ok: true })
  })
})

describe('teachingAvailabilityFailure', () => {
  it('marks soft blocks as overridable', () => {
    const failure = teachingAvailabilityFailure({
      ok: false,
      reason: 'hours',
      error: 'Time is outside your configured teaching hours.',
    })
    expect(isTeachingAvailabilityOverrideError(failure)).toBe(true)
    expect(failure.blockReason).toBe('hours')
  })
})
