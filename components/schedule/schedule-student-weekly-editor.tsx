'use client'

import { useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { OutsideTeachingAvailabilityDialog } from '@/components/schedule/outside-teaching-availability-dialog'
import { SlotFormFields, type SlotFormValues } from '@/components/schedule/slot-form-fields'
import {
  scheduleGhostBtnClass,
  schedulePrimaryBtnClass,
  scheduleQuietBtnClass,
} from '@/components/schedule/schedule-sheet-chrome'
import { teacherFocusRingClass } from '@/components/teacher-chrome'
import { DAY_LABELS, fmtScheduleMinute, scheduleMinuteOptions } from '@/lib/schedule/schedule-time-labels'
import { resolveStudentTimeZone, studentWeeklyPatternToDeviceZone } from '@/lib/schedule/zoned-time'
import {
  isTeachingAvailabilityOverrideError,
  type TeachingAvailabilityBlockReason,
} from '@/lib/schedule/teaching-availability'
import {
  removeWeeklySlotAssignment,
  updateWeeklySlotAssignment,
  upsertWeeklySlotAssignment,
} from '@/lib/students/selectors'
import type { TeacherWeeklyScheduleConfig } from '@/lib/types'
import { cn } from '@/lib/utils'

export interface ScheduleStudentWeeklySlotRow {
  id: string
  dayOfWeek: number
  startMinute: number
  durationMinutes: number
}

interface ScheduleStudentWeeklyEditorProps {
  studentId: string
  studentName: string
  timeZone?: string
  slots: ScheduleStudentWeeklySlotRow[]
  config: TeacherWeeklyScheduleConfig
  disabled?: boolean
  onChanged: () => void
}

type EditorMode = { type: 'idle' } | { type: 'add' } | { type: 'edit'; slotId: string }

/** Stored slots are in the student zone. The form and its labels use the teacher’s clock. */
function deviceFieldsForStoredSlot(
  slot: Pick<ScheduleStudentWeeklySlotRow, 'dayOfWeek' | 'startMinute'>,
  timeZone: string | undefined,
): { dayOfWeek: number; startMinute: number } {
  const device = studentWeeklyPatternToDeviceZone({
    dayOfWeek: slot.dayOfWeek,
    startMinute: slot.startMinute,
    studentTimeZone: resolveStudentTimeZone({ timeZone }),
  })
  return device ?? { dayOfWeek: slot.dayOfWeek, startMinute: slot.startMinute }
}

function formatDeviceSlotLabel(
  slot: Pick<ScheduleStudentWeeklySlotRow, 'dayOfWeek' | 'startMinute' | 'durationMinutes'>,
): string {
  const day = DAY_LABELS[slot.dayOfWeek] ?? 'Day'
  return `${day} ${fmtScheduleMinute(slot.startMinute)} · ${slot.durationMinutes} min`
}

function formatStoredSlotLabel(
  slot: Pick<ScheduleStudentWeeklySlotRow, 'dayOfWeek' | 'startMinute' | 'durationMinutes'>,
  timeZone: string | undefined,
): string {
  return formatDeviceSlotLabel({ ...slot, ...deviceFieldsForStoredSlot(slot, timeZone) })
}

function defaultFormValues(
  studentId: string,
  config: TeacherWeeklyScheduleConfig,
  timeZone: string | undefined,
  slot?: ScheduleStudentWeeklySlotRow,
): SlotFormValues {
  if (slot) {
    const device = deviceFieldsForStoredSlot(slot, timeZone)
    return {
      dayOfWeek: device.dayOfWeek,
      startMinute: device.startMinute,
      durationMinutes: slot.durationMinutes,
      studentId,
    }
  }
  const workingDays = config.workingDays.length > 0 ? config.workingDays : [1, 2, 3, 4, 5]
  const minuteOptions = scheduleMinuteOptions(config.startMinute, config.endMinute)
  return {
    dayOfWeek: workingDays[0] ?? 1,
    startMinute: minuteOptions[0]?.value ?? config.startMinute,
    durationMinutes: 30,
    studentId,
  }
}

export function ScheduleStudentWeeklyEditor({
  studentId,
  studentName,
  timeZone,
  slots,
  config,
  disabled = false,
  onChanged,
}: ScheduleStudentWeeklyEditorProps) {
  const [mode, setMode] = useState<EditorMode>({ type: 'idle' })
  const [values, setValues] = useState<SlotFormValues>(() => defaultFormValues(studentId, config, timeZone))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [overridePrompt, setOverridePrompt] = useState<{
    message: string
    blockReason?: TeachingAvailabilityBlockReason
  } | null>(null)

  const studentsForForm = useMemo(
    () => [{ id: studentId, name: studentName, timeZone }],
    [studentId, studentName, timeZone],
  )

  useEffect(() => {
    setMode({ type: 'idle' })
    setError(null)
    setValues(defaultFormValues(studentId, config, timeZone))
  }, [studentId, config, timeZone])

  function closeEditor() {
    setMode({ type: 'idle' })
    setError(null)
    setSaving(false)
  }

  function startAdd() {
    if (disabled) return
    setValues(defaultFormValues(studentId, config, timeZone))
    setError(null)
    setMode({ type: 'add' })
  }

  function startEdit(slot: ScheduleStudentWeeklySlotRow) {
    if (disabled) return
    setValues(defaultFormValues(studentId, config, timeZone, slot))
    setError(null)
    setMode({ type: 'edit', slotId: slot.id })
  }

  function handleRemove(slot: ScheduleStudentWeeklySlotRow) {
    if (disabled) return
    if (
      !window.confirm(
        `Remove ${formatStoredSlotLabel(slot, timeZone)} for ${studentName}? Upcoming classes from this weekly time will be removed from the calendar.`,
      )
    ) {
      return
    }
    const result = removeWeeklySlotAssignment(slot.id)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`Removed weekly time · ${formatStoredSlotLabel(slot, timeZone)}`)
    if (mode.type === 'edit' && mode.slotId === slot.id) closeEditor()
    onChanged()
  }

  function handleSave(allowOutsideTeachingAvailability = false) {
    setSaving(true)
    setError(null)

    if (mode.type === 'add') {
      const result = upsertWeeklySlotAssignment({
        dayOfWeek: values.dayOfWeek,
        startMinute: values.startMinute,
        durationMinutes: values.durationMinutes,
        studentId,
        allowOutsideTeachingAvailability,
      })
      setSaving(false)
      if (!result.ok) {
        if (!allowOutsideTeachingAvailability && isTeachingAvailabilityOverrideError(result)) {
          setOverridePrompt({ message: result.error, blockReason: result.blockReason })
          return
        }
        setError(result.error)
        return
      }
      setOverridePrompt(null)
      toast.success(`Weekly time set · ${formatDeviceSlotLabel(values)}`)
      closeEditor()
      onChanged()
      return
    }

    if (mode.type === 'edit') {
      if (
        !allowOutsideTeachingAvailability &&
        !window.confirm(
          `Update this weekly time for ${studentName}? Upcoming classes from this slot will move to the new day and time.`,
        )
      ) {
        setSaving(false)
        return
      }
      const result = updateWeeklySlotAssignment(mode.slotId, {
        dayOfWeek: values.dayOfWeek,
        startMinute: values.startMinute,
        durationMinutes: values.durationMinutes,
        studentId,
        allowOutsideTeachingAvailability,
      })
      setSaving(false)
      if (!result.ok) {
        if (!allowOutsideTeachingAvailability && isTeachingAvailabilityOverrideError(result)) {
          setOverridePrompt({ message: result.error, blockReason: result.blockReason })
          return
        }
        setError(result.error)
        return
      }
      setOverridePrompt(null)
      toast.success(`Weekly time updated · ${formatDeviceSlotLabel(values)}`)
      closeEditor()
      onChanged()
    }
  }

  const editing = mode.type !== 'idle'

  return (
    <>
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium tracking-tight text-muted-foreground">Weekly</p>
        {!disabled && !editing ? (
          <button
            type="button"
            className={cn(
              'inline-flex items-center gap-1 text-[12px] font-medium tracking-tight text-foreground hover:underline',
              teacherFocusRingClass,
            )}
            onClick={startAdd}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            Add time
          </button>
        ) : null}
      </div>

      {slots.length === 0 && !editing ? (
        <p className="text-[12px] tracking-tight text-muted-foreground">No weekly time</p>
      ) : null}

      {slots.length > 0 ? (
        <ul className="space-y-1">
          {slots.map((slot) => {
            const isEditingThis = mode.type === 'edit' && mode.slotId === slot.id
            return (
              <li
                key={slot.id}
                className={cn(
                  'flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2 py-1.5',
                  isEditingThis && 'border-[var(--brand-blue)]',
                )}
              >
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium tracking-tight text-foreground">
                  {formatStoredSlotLabel(slot, timeZone)}
                </span>
                {!disabled && !editing ? (
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      className={cn(
                        'inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-[var(--surface-3)] hover:text-foreground',
                        teacherFocusRingClass,
                      )}
                      aria-label={`Edit ${formatStoredSlotLabel(slot, timeZone)}`}
                      onClick={() => startEdit(slot)}
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                    </button>
                    <button
                      type="button"
                      className={cn(
                        'inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-[var(--surface-3)] hover:text-[var(--brand-red)]',
                        teacherFocusRingClass,
                      )}
                      aria-label={`Remove ${formatStoredSlotLabel(slot, timeZone)}`}
                      onClick={() => handleRemove(slot)}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                    </button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}

      {editing ? (
        <div className="space-y-2.5 rounded-md border border-[var(--line)] bg-[var(--surface-3)]/40 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-semibold tracking-tight text-foreground">
              {mode.type === 'add' ? 'Add weekly time' : 'Edit weekly time'}
            </p>
            <button
              type="button"
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground',
                teacherFocusRingClass,
              )}
              aria-label="Cancel"
              onClick={closeEditor}
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            </button>
          </div>
          <SlotFormFields
            values={{ ...values, studentId }}
            onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
            students={studentsForForm}
            config={config}
            studentIdLocked
            hideStudentField
            showRecurringHint
          />
          {error ? <p className="text-[12px] text-[var(--brand-red)]">{error}</p> : null}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className={cn(schedulePrimaryBtnClass, 'h-8 px-3 text-[12px]')}
              onClick={() => handleSave(false)}
              disabled={saving}
            >
              {saving ? 'Saving…' : mode.type === 'add' ? 'Save weekly time' : 'Update weekly time'}
            </button>
            <button
              type="button"
              className={cn(scheduleGhostBtnClass, 'h-8 px-3 text-[12px]')}
              onClick={closeEditor}
              disabled={saving}
            >
              Cancel
            </button>
            {mode.type === 'edit' ? (
              <button
                type="button"
                className={cn(scheduleQuietBtnClass, 'h-8 px-3 text-[12px] text-[var(--brand-red)]')}
                onClick={() => {
                  const slot = slots.find((row) => row.id === mode.slotId)
                  if (slot) handleRemove(slot)
                }}
                disabled={saving}
              >
                Remove
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>

    <OutsideTeachingAvailabilityDialog
      open={Boolean(overridePrompt)}
      onOpenChange={(next) => {
        if (!next) setOverridePrompt(null)
      }}
      message={overridePrompt?.message ?? ''}
      blockReason={overridePrompt?.blockReason}
      onConfirm={() => handleSave(true)}
    />
    </>
  )
}
