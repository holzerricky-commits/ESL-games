/** Soft teaching-day / teaching-hours checks that can be overridden as an exception. */

export type TeachingAvailabilityBlockReason = 'day' | 'hours'

export type TeachingAvailabilityCheck =
  | { ok: true }
  | { ok: false; reason: TeachingAvailabilityBlockReason; error: string }

export type ScheduleWriteOptions = {
  /** Allow scheduling outside working days / teaching hours for this write only. */
  allowOutsideTeachingAvailability?: boolean
}

export type TeachingAvailabilityFailure = {
  ok: false
  error: string
  canOverride: true
  blockReason: TeachingAvailabilityBlockReason
}

export function isTeachingAvailabilityOverrideError(
  result: { ok: false; canOverride?: boolean },
): result is TeachingAvailabilityFailure {
  return result.canOverride === true
}

export function evaluateTeachingAvailability(input: {
  dayOfWeek: number
  startMinute: number
  durationMinutes: number
  workingDays: number[]
  rangeStartMinute: number
  rangeEndMinute: number
  /** Wording for hours failures — one-off vs weekly slot. */
  hoursError?: string
}): TeachingAvailabilityCheck {
  if (!input.workingDays.includes(input.dayOfWeek)) {
    return { ok: false, reason: 'day', error: 'Unavailable that day.' }
  }
  const endMinute = input.startMinute + input.durationMinutes
  if (input.startMinute < input.rangeStartMinute || endMinute > input.rangeEndMinute) {
    return {
      ok: false,
      reason: 'hours',
      error: input.hoursError ?? 'Time is outside your configured teaching hours.',
    }
  }
  return { ok: true }
}

export function teachingAvailabilityFailure(
  check: Extract<TeachingAvailabilityCheck, { ok: false }>,
): TeachingAvailabilityFailure {
  return {
    ok: false,
    error: check.error,
    canOverride: true,
    blockReason: check.reason,
  }
}
