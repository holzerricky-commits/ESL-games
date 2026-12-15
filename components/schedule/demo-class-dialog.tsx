'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  ClassChargeControls,
  classChargeCentsFromControls,
  type ClassChargeMode,
} from '@/components/schedule/class-charge-controls'
import { OutsideTeachingAvailabilityDialog } from '@/components/schedule/outside-teaching-availability-dialog'
import { fmtScheduleMinute } from '@/lib/schedule/schedule-time-labels'
import { DAY_LABELS } from '@/lib/schedule/schedule-time-labels'
import { normalizeClassDurationMinutes } from '@/lib/schedule/class-duration'
import {
  isTeachingAvailabilityOverrideError,
  type TeachingAvailabilityBlockReason,
} from '@/lib/schedule/teaching-availability'
import {
  addStudentRecord,
  createOneOffClassSession,
} from '@/lib/students/selectors'
import type { TeacherWeeklyScheduleConfig } from '@/lib/types'
import {
  scheduleDialogContentClass,
  scheduleDialogDescriptionClass,
  scheduleDialogOverlayClass,
  scheduleDialogTitleClass,
  scheduleFieldClass,
  scheduleGhostBtnClass,
  schedulePrimaryBtnClass,
} from '@/components/schedule/schedule-sheet-chrome'

const DURATION_OPTIONS = [25, 30, 45, 50, 60] as const

interface DemoClassDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  date: Date | null
  startMinute: number | null
  config: TeacherWeeklyScheduleConfig
  onSaved: () => void
}

export function DemoClassDialog({
  open,
  onOpenChange,
  date,
  startMinute,
  config,
  onSaved,
}: DemoClassDialogProps) {
  const [name, setName] = useState('')
  const [dayOfWeek, setDayOfWeek] = useState(1)
  const [minute, setMinute] = useState(config.startMinute)
  const [durationMinutes, setDurationMinutes] = useState(30)
  const [chargeMode, setChargeMode] = useState<ClassChargeMode>('free')
  const [discountText, setDiscountText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [pendingStudentId, setPendingStudentId] = useState<string | null>(null)
  const [overridePrompt, setOverridePrompt] = useState<{
    message: string
    blockReason?: TeachingAvailabilityBlockReason
  } | null>(null)

  useEffect(() => {
    if (!open) return
    setName('')
    setChargeMode('free')
    setDiscountText('')
    setError(null)
    setDurationMinutes(30)
    setPendingStudentId(null)
    setOverridePrompt(null)
    if (date) setDayOfWeek(date.getDay())
    if (startMinute != null) setMinute(startMinute)
    else setMinute(config.startMinute)
  }, [open, date, startMinute, config.startMinute])

  const targetDate = useMemo(() => {
    if (!date) return null
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const delta = (dayOfWeek - next.getDay() + 7) % 7
    next.setDate(next.getDate() + delta)
    return next
  }, [date, dayOfWeek])

  function handleSave(allowOutsideTeachingAvailability = false) {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Enter the student’s name.')
      return
    }
    if (!targetDate) {
      setError('Pick a day on the calendar first.')
      return
    }

    const charge = classChargeCentsFromControls(chargeMode, discountText)
    if (!charge.ok) {
      setError(charge.error)
      return
    }
    // Paid demos for new students have no standing rate — allow any positive amount.
    // Free is charge 0. Full price with no rate is not useful for a brand-new demo student.
    if (charge.chargeUsdCents === null) {
      setError('Pick Free or enter a demo price.')
      return
    }

    setSaving(true)
    setError(null)

    let studentId = pendingStudentId
    if (!studentId) {
      const added = addStudentRecord({ name: trimmed, firstClassWelcome: true })
      if (!added.ok) {
        setSaving(false)
        setError(added.error)
        return
      }
      studentId = added.studentId
      setPendingStudentId(studentId)
    }

    const created = createOneOffClassSession(
      studentId,
      targetDate,
      minute,
      normalizeClassDurationMinutes(durationMinutes, 30),
      {
        chargeUsdCents: charge.chargeUsdCents,
        demo: true,
        allowOutsideTeachingAvailability,
      },
    )
    setSaving(false)
    if (!created.ok) {
      if (!allowOutsideTeachingAvailability && isTeachingAvailabilityOverrideError(created)) {
        setOverridePrompt({ message: created.error, blockReason: created.blockReason })
        return
      }
      setError(created.error)
      return
    }

    setOverridePrompt(null)
    onSaved()
    onOpenChange(false)
  }

  const titleDay = DAY_LABELS[dayOfWeek] ?? DAY_LABELS[1]
  const titleTime = fmtScheduleMinute(minute)

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          overlayClassName={scheduleDialogOverlayClass}
          className={scheduleDialogContentClass}
        >
          <DialogHeader>
            <DialogTitle className={scheduleDialogTitleClass}>Demo class</DialogTitle>
            <DialogDescription className={scheduleDialogDescriptionClass}>
              New student · {titleDay} at {titleTime}
            </DialogDescription>
          </DialogHeader>

          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-muted-foreground">Student name</span>
            <input
              type="text"
              className={scheduleFieldClass}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Name"
              autoFocus
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-muted-foreground">Day</span>
              <select
                className={scheduleFieldClass}
                value={dayOfWeek}
                onChange={(event) => setDayOfWeek(Number(event.target.value))}
              >
                {DAY_LABELS.map((label, index) => (
                  <option key={label} value={index}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-muted-foreground">Start</span>
              <select
                className={scheduleFieldClass}
                value={minute}
                onChange={(event) => setMinute(Number(event.target.value))}
              >
                {Array.from(
                  { length: Math.floor((config.endMinute - config.startMinute) / config.slotMinutes) },
                  (_, index) => config.startMinute + index * config.slotMinutes,
                ).map((value) => (
                  <option key={value} value={value}>
                    {fmtScheduleMinute(value)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-muted-foreground">Length</span>
            <select
              className={scheduleFieldClass}
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(Number(event.target.value))}
            >
              {DURATION_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value} min
                </option>
              ))}
            </select>
          </label>

          <ClassChargeControls
            mode={chargeMode}
            onModeChange={setChargeMode}
            discountText={discountText}
            onDiscountTextChange={setDiscountText}
            label="Demo price"
            modes={['free', 'discount']}
            amountLabel="Demo price (USD)"
          />

          {error ? <p className="text-[13px] text-[var(--brand-red)]">{error}</p> : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              className={scheduleGhostBtnClass}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className={schedulePrimaryBtnClass}
              onClick={() => handleSave(false)}
              disabled={saving || !name.trim()}
            >
              {saving ? 'Saving…' : 'Save demo class'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
