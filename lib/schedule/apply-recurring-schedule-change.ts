import {
  moveClassOccurrence,
  updateWeeklySlotAssignment,
  validateWeeklySlotUpdate,
  type ScheduleMutationResult,
} from '@/lib/students/selectors'
import type { RecurringChangeScope, PendingRecurringScheduleChange } from '@/lib/schedule/recurring-change-types'
import type { ScheduleWriteOptions } from '@/lib/schedule/teaching-availability'

export function applyRecurringScheduleChange(
  change: PendingRecurringScheduleChange,
  scope: RecurringChangeScope,
  options?: ScheduleWriteOptions,
): ScheduleMutationResult {
  if (scope === 'occurrence') {
    const moved = moveClassOccurrence(
      change.studentId,
      change.sessionId,
      change.targetDate,
      change.startMinute,
      change.durationMinutes,
      options,
    )
    if (!moved.ok) return moved
    return { ok: true } satisfies ScheduleMutationResult
  }

  const input = {
    dayOfWeek: change.dayOfWeek,
    startMinute: change.startMinute,
    durationMinutes: change.durationMinutes,
    studentId: change.studentId,
    allowOutsideTeachingAvailability: options?.allowOutsideTeachingAvailability,
  }
  const validated = validateWeeklySlotUpdate(change.slotId, input)
  if (!validated.ok) return validated

  const updated = updateWeeklySlotAssignment(change.slotId, input)
  if (!updated.ok) return updated
  return { ok: true }
}
