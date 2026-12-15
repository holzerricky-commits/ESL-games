'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import {
  Ban,
  CalendarClock,
  Check,
  ChevronDown,
  Gift,
  MoreHorizontal,
  Pencil,
  Play,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SlotFormFields,
  formatSessionDateTime,
  type SlotFormValues,
} from '@/components/schedule/slot-form-fields'
import {
  ClassChargeControls,
  classChargeCentsFromControls,
  classChargeModeFromCents,
  discountTextFromCents,
  type ClassChargeMode,
} from '@/components/schedule/class-charge-controls'
import { MoveClassDialog } from '@/components/schedule/move-class-dialog'
import { OutsideTeachingAvailabilityDialog } from '@/components/schedule/outside-teaching-availability-dialog'
import { dateInWeekForDayOfWeek, isSessionToday } from '@/lib/schedule/week-view-layout'
import { normalizeClassDurationMinutes } from '@/lib/schedule/class-duration'
import { canMoveClassSessionStatus } from '@/lib/schedule/move-class-targets'
import type { PendingRecurringScheduleChange } from '@/lib/schedule/recurring-change-types'
import {
  isTeachingAvailabilityOverrideError,
  type TeachingAvailabilityBlockReason,
} from '@/lib/schedule/teaching-availability'
import { ensureStudentRecordsHydrated } from '@/lib/local-data/student-records-client'
import { resolveStudentPaymentAgreement } from '@/lib/students/payment-agreement'
import { getStudents } from '@/lib/storage'
import { coveredClassIdsFromInvoices, resolveStudentPaymentInvoices } from '@/lib/students/payment-invoice'
import {
  cancelClassOccurrence,
  eraseClassOccurrence,
  getWeeklySlotAssignments,
  isCompletedClassScheduledInFuture,
  markMissedClassTaughtAnyway,
  moveClassOccurrence,
  removeWeeklySlotAssignment,
  reopenFutureCompletedClassSession,
  setStudentClassCharge,
  startStudentClassSession,
  transitionStudentClassStatus,
  type TodaysClassSessionRow,
} from '@/lib/students/selectors'
import { DEFAULT_STUDENT_TIME_ZONE } from '@/lib/schedule/zoned-time'
import type { StudentClassStatus, TeacherWeeklyScheduleConfig } from '@/lib/types'
import { teacherFocusRingClass } from '@/components/teacher-chrome'
import {
  scheduleDialogContentClass,
  scheduleDialogDescriptionClass,
  scheduleDialogOverlayClass,
  scheduleDialogTitleClass,
  scheduleGhostBtnClass,
  scheduleMenuContentClass,
  schedulePrimaryBtnClass,
  scheduleQuietBtnClass,
} from '@/components/schedule/schedule-sheet-chrome'

const CORRECTION_STATUSES: ReadonlyArray<{
  value: StudentClassStatus
  label: string
  swatch: string
}> = [
  { value: 'completed', label: 'Completed', swatch: 'bg-[var(--status-ok)]' },
  { value: 'missed', label: 'No show', swatch: 'bg-[var(--ink)]' },
  { value: 'cancelled', label: 'Cancelled', swatch: 'bg-[var(--status-bad)]' },
]

interface EventDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  eventRow: TodaysClassSessionRow | null
  config: TeacherWeeklyScheduleConfig
  students: Array<{ id: string; name: string; timeZone?: string }>
  onChanged: () => void
  onPendingRecurringChange: (change: PendingRecurringScheduleChange) => void
}

const STATUS_LABELS: Record<string, string> = {
  planned: 'Planned',
  prepared: 'Prepared',
  in_progress: 'Live',
  completed: 'Completed',
  cancelled: 'Cancelled',
  missed: 'No show',
}

const STATUS_CHIP_CLASS: Record<string, string> = {
  planned: 'bg-[var(--status-info)] text-white border-transparent',
  prepared: 'bg-[var(--status-info)] text-white border-transparent',
  in_progress: 'bg-[var(--status-live)] text-white border-transparent',
  completed: 'bg-[var(--status-ok)] text-white border-transparent',
  cancelled: 'bg-[var(--status-bad)] text-white border-transparent',
  missed: 'bg-[var(--ink)] text-white border-transparent',
}

const actionChipClass = cn(
  scheduleQuietBtnClass,
  teacherFocusRingClass,
  'inline-flex h-9 items-center gap-1.5 px-3',
)

export function EventDetailDialog({
  open,
  onOpenChange,
  eventRow,
  config,
  students,
  onChanged,
  onPendingRecurringChange,
}: EventDetailDialogProps) {
  const router = useRouter()
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [values, setValues] = useState<SlotFormValues>({
    dayOfWeek: 1,
    startMinute: 9 * 60,
    durationMinutes: 30,
    studentId: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [overridePrompt, setOverridePrompt] = useState<{
    message: string
    blockReason?: TeachingAvailabilityBlockReason
  } | null>(null)
  const [moveOpen, setMoveOpen] = useState(false)
  const [moveTarget, setMoveTarget] = useState<{
    studentId: string
    studentName: string
    session: TodaysClassSessionRow['session']
  } | null>(null)
  const [chargeMode, setChargeMode] = useState<ClassChargeMode>('full')
  const [discountText, setDiscountText] = useState('')

  const slot = useMemo(() => {
    if (!eventRow?.session.sourceSlotId) return null
    return getWeeklySlotAssignments().find((row) => row.id === eventRow.session.sourceSlotId) ?? null
  }, [eventRow, open])

  const isOneOff = Boolean(eventRow && !eventRow.session.sourceSlotId?.trim())

  const studentBilling = useMemo(() => {
    if (!eventRow) return { rateUsdCents: null as number | null, covered: false }
    const student = getStudents().find((row) => row.id === eventRow.studentId)
    if (!student) return { rateUsdCents: null, covered: false }
    const covered = coveredClassIdsFromInvoices(
      resolveStudentPaymentInvoices(student.paymentInvoices),
    ).has(eventRow.session.id)
    return {
      rateUsdCents: resolveStudentPaymentAgreement(student.paymentAgreement).rateUsdCents,
      covered,
    }
  }, [eventRow, open])

  useEffect(() => {
    if (!open || !eventRow) return
    setMode('view')
    setError(null)
    setMoveOpen(false)
    setMoveTarget(null)
    setChargeMode(classChargeModeFromCents(eventRow.session.chargeUsdCents))
    setDiscountText(discountTextFromCents(eventRow.session.chargeUsdCents))
    // Form values are always device-local; slot storage is student-anchored.
    const sessionDate = new Date(eventRow.session.scheduledFor)
    if (Number.isFinite(sessionDate.getTime())) {
      setValues({
        dayOfWeek: sessionDate.getDay(),
        startMinute: sessionDate.getHours() * 60 + sessionDate.getMinutes(),
        durationMinutes: normalizeClassDurationMinutes(
          slot?.durationMinutes ?? eventRow.session.durationMin,
          30,
        ),
        studentId: slot?.studentId ?? eventRow.studentId,
      })
    }
  }, [open, eventRow, slot])

  const sessionAnchorDate = useMemo(() => {
    if (!eventRow) return null
    const d = new Date(eventRow.session.scheduledFor)
    return Number.isFinite(d.getTime()) ? d : null
  }, [eventRow])

  if (!eventRow) return null

  const { studentId, studentName, session } = eventRow
  const isMissed = session.status === 'missed'
  const isClosed =
    session.status === 'completed' || session.status === 'cancelled'
  const canReopenFutureCompleted = isCompletedClassScheduledInFuture(session)
  const canStart =
    isSessionToday(session.scheduledFor) &&
    !isClosed &&
    session.status !== 'missed'
  const isLive = session.status === 'in_progress'
  const sessionEndMs = (() => {
    const start = new Date(session.scheduledFor).getTime()
    if (!Number.isFinite(start)) return null
    return start + Math.max(0, session.durationMin) * 60_000
  })()
  const isPast = sessionEndMs != null && sessionEndMs < Date.now()
  const canCorrectStatus =
    !isLive && (isPast || isClosed || isMissed)
  const canMove = canMoveClassSessionStatus(session.status)
  // Day / time / duration — not while live; past completed stays history.
  const canEditClass =
    !isLive &&
    (Boolean(slot) || isOneOff) &&
    (session.status !== 'completed' || canReopenFutureCompleted)
  const canCancel =
    session.status === 'planned' ||
    session.status === 'prepared' ||
    session.status === 'in_progress' ||
    session.status === 'missed'
  const moveLabel = isMissed ? 'Reschedule' : isLive ? 'Move instead' : 'Move'
  const showPrimary = canStart || isMissed || canReopenFutureCompleted
  const chargeLocked = studentBilling.covered || session.status === 'cancelled'
  const currentChargeMode = classChargeModeFromCents(session.chargeUsdCents)
  const chargeDirty =
    !chargeLocked &&
    (chargeMode !== currentChargeMode ||
      (chargeMode === 'discount' &&
        discountTextFromCents(session.chargeUsdCents) !== discountText.trim().replace(/^\$/, '')))

  function handleSaveCharge() {
    if (chargeLocked || busy) return
    const parsed = classChargeCentsFromControls(chargeMode, discountText)
    if (!parsed.ok) {
      setError(parsed.error)
      toast.error(parsed.error)
      return
    }
    setBusy(true)
    setError(null)
    const result = setStudentClassCharge(studentId, session.id, parsed.chargeUsdCents)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      toast.error(result.error)
      return
    }
    toast.success(
      parsed.chargeUsdCents === 0
        ? 'Marked as free'
        : parsed.chargeUsdCents === null
          ? 'Back to full price'
          : 'Discount saved',
    )
    onChanged()
  }

  function handleReopenFutureCompleted() {
    if (!canReopenFutureCompleted || busy) return
    setBusy(true)
    setError(null)
    const result = reopenFutureCompletedClassSession(studentId, session.id)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      toast.error(result.error)
      return
    }
    toast.success('Class is upcoming again')
    onChanged()
  }

  async function handleMarkTaught() {
    setBusy(true)
    try {
      await ensureStudentRecordsHydrated()
      const result = markMissedClassTaughtAnyway(studentId, session.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success('Marked as taught')
      onChanged()
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update class.')
    } finally {
      setBusy(false)
    }
  }

  async function handleStart() {
    setBusy(true)
    try {
      await ensureStudentRecordsHydrated()
      if (session.status !== 'in_progress') {
        const started = startStudentClassSession(studentId, session.id)
        if (!started.ok) {
          toast.error(started.error)
          return
        }
        onChanged()
      }
      router.push(`/students/${studentId}/map?classSession=${encodeURIComponent(session.id)}`)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start class.')
    } finally {
      setBusy(false)
    }
  }

  function handleSaveEdit(allowOutsideTeachingAvailability = false) {
    if (!canEditClass) return

    if (canReopenFutureCompleted) {
      const reopened = reopenFutureCompletedClassSession(studentId, session.id)
      if (!reopened.ok) {
        setError(reopened.error)
        toast.error(reopened.error)
        return
      }
    }

    if (slot) {
      const sessionDate = new Date(session.scheduledFor)
      const currentDay = Number.isFinite(sessionDate.getTime()) ? sessionDate.getDay() : slot.dayOfWeek
      const currentStart = Number.isFinite(sessionDate.getTime())
        ? sessionDate.getHours() * 60 + sessionDate.getMinutes()
        : slot.startMinute
      const currentDuration = normalizeClassDurationMinutes(session.durationMin, slot.durationMinutes)
      const unchanged =
        values.dayOfWeek === currentDay &&
        values.startMinute === currentStart &&
        values.durationMinutes === currentDuration &&
        values.studentId === (slot.studentId ?? studentId)
      if (unchanged) {
        if (canReopenFutureCompleted) {
          toast.success('Class is upcoming again')
          onChanged()
        }
        setMode('view')
        return
      }

      const targetDate = Number.isFinite(sessionDate.getTime())
        ? dateInWeekForDayOfWeek(sessionDate, values.dayOfWeek)
        : new Date()

      onPendingRecurringChange({
        studentId: values.studentId,
        studentName,
        sessionId: session.id,
        slotId: slot.id,
        targetDate,
        startMinute: values.startMinute,
        durationMinutes: values.durationMinutes,
        dayOfWeek: values.dayOfWeek,
      })
      onOpenChange(false)
      setMode('view')
      return
    }

    if (!isOneOff || !sessionAnchorDate) return

    setBusy(true)
    setError(null)
    const targetDate = dateInWeekForDayOfWeek(sessionAnchorDate, values.dayOfWeek)
    const result = moveClassOccurrence(
      studentId,
      session.id,
      targetDate,
      values.startMinute,
      values.durationMinutes,
      { allowOutsideTeachingAvailability },
    )
    setBusy(false)
    if (!result.ok) {
      if (!allowOutsideTeachingAvailability && isTeachingAvailabilityOverrideError(result)) {
        setOverridePrompt({ message: result.error, blockReason: result.blockReason })
        return
      }
      setError(result.error)
      return
    }
    setOverridePrompt(null)
    toast.success('Class updated')
    onChanged()
    setMode('view')
  }

  async function handleCancelClass() {
    if (!canCancel || busy) return
    const ok = window.confirm(
      `Cancel this class for ${studentName}? It won’t happen. Prep and board stay; this slot won’t count as taught.`,
    )
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      await ensureStudentRecordsHydrated()
      const result = cancelClassOccurrence(studentId, session.id)
      if (!result.ok) {
        setError(result.error)
        toast.error(result.error)
        return
      }
      toast.success('Class cancelled')
      onChanged()
      onOpenChange(false)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not cancel class.'
      setError(msg)
      toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  function handleRemoveWeeklyTime() {
    if (!slot) return
    if (
      !window.confirm(
        `Remove this weekly time for ${studentName}? Upcoming classes from this slot will be removed from the calendar.`,
      )
    ) {
      return
    }
    setBusy(true)
    const result = removeWeeklySlotAssignment(slot.id)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success('Weekly time removed')
    onChanged()
    onOpenChange(false)
  }

  function handleDeleteClass() {
    if (
      !window.confirm(
        `Delete this class for ${studentName}? It will be removed permanently.`,
      )
    ) {
      return
    }
    setBusy(true)
    const result = eraseClassOccurrence(studentId, session.id)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success('Class deleted')
    onChanged()
    onOpenChange(false)
  }

  function handleCorrectStatus(nextStatus: StudentClassStatus) {
    if (nextStatus === session.status) return
    setBusy(true)
    setError(null)
    const result = transitionStudentClassStatus(studentId, session.id, nextStatus)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      toast.error(result.error)
      return
    }
    toast.success(`Marked as ${STATUS_LABELS[nextStatus] ?? nextStatus}`)
    onChanged()
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          overlayClassName={scheduleDialogOverlayClass}
          className={cn(scheduleDialogContentClass, 'gap-3 p-4 sm:max-w-sm')}
        >
          {mode === 'view' ? (
            <>
              <DialogHeader className="space-y-1 pr-10 text-left">
                <DialogTitle className={scheduleDialogTitleClass}>{studentName}</DialogTitle>
                {canEditClass ? (
                  <button
                    type="button"
                    className={cn(
                      scheduleDialogDescriptionClass,
                      teacherFocusRingClass,
                      'rounded-md text-left underline-offset-2 hover:underline',
                    )}
                    onClick={() => setMode('edit')}
                    disabled={busy}
                  >
                    {formatSessionDateTime(
                      session.scheduledFor,
                      eventRow.studentTimeZone ?? DEFAULT_STUDENT_TIME_ZONE,
                    )}{' '}
                    · {session.durationMin} min
                    <span className="ml-1 text-[11px] font-medium text-[var(--brand-blue)]">Edit</span>
                  </button>
                ) : (
                  <DialogDescription className={scheduleDialogDescriptionClass}>
                    {formatSessionDateTime(
                      session.scheduledFor,
                      eventRow.studentTimeZone ?? DEFAULT_STUDENT_TIME_ZONE,
                    )}{' '}
                    · {session.durationMin} min
                  </DialogDescription>
                )}
              </DialogHeader>

              <div className="flex flex-wrap items-center gap-1.5">
                {canCorrectStatus ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        disabled={busy}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[12px] font-semibold tracking-tight',
                          teacherFocusRingClass,
                          STATUS_CHIP_CLASS[session.status] ??
                            'border-[var(--line)] bg-[var(--paper)] text-foreground',
                        )}
                        aria-label={`Status: ${STATUS_LABELS[session.status] ?? session.status}. Change status`}
                      >
                        {STATUS_LABELS[session.status] ?? session.status}
                        <ChevronDown className="h-3.5 w-3.5 opacity-80" strokeWidth={2} aria-hidden />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className={cn('min-w-[11rem]', scheduleMenuContentClass)}>
                      {CORRECTION_STATUSES.map((row) => {
                        const selected = session.status === row.value
                        return (
                          <DropdownMenuItem
                            key={row.value}
                            disabled={busy || selected}
                            onSelect={() => {
                              handleCorrectStatus(row.value)
                            }}
                          >
                            <span className={cn('mr-2 h-2.5 w-2.5 shrink-0 rounded-sm', row.swatch)} aria-hidden />
                            <span className="flex-1">{row.label}</span>
                            {selected ? <Check className="h-3.5 w-3.5 opacity-70" aria-hidden /> : null}
                          </DropdownMenuItem>
                        )
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <span
                    className={cn(
                      'inline-flex rounded-md border px-2.5 py-1 text-[12px] font-semibold tracking-tight',
                      STATUS_CHIP_CLASS[session.status] ??
                        'border-[var(--line)] bg-[var(--paper)] text-foreground',
                    )}
                  >
                    {STATUS_LABELS[session.status] ?? session.status}
                  </span>
                )}
                {slot ? (
                  <span className="inline-flex rounded-md border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-[12px] font-medium tracking-tight text-muted-foreground">
                    Repeats weekly
                  </span>
                ) : isOneOff ? (
                  <span className="inline-flex rounded-md border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-[12px] font-medium tracking-tight text-muted-foreground">
                    One-time class
                  </span>
                ) : null}
                {session.demo ? (
                  <span className="inline-flex rounded-md border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-[12px] font-medium tracking-tight text-muted-foreground">
                    Demo
                  </span>
                ) : null}
                {session.chargeUsdCents === 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-[12px] font-medium tracking-tight text-muted-foreground">
                    <Gift className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                    Gift
                  </span>
                ) : null}
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5">
                <ClassChargeControls
                  mode={chargeMode}
                  onModeChange={setChargeMode}
                  discountText={discountText}
                  onDiscountTextChange={setDiscountText}
                  rateUsdCents={studentBilling.rateUsdCents}
                  disabled={chargeLocked}
                  disabledReason={
                    studentBilling.covered
                      ? 'Already on an invoice.'
                      : session.status === 'cancelled'
                        ? 'Cancelled classes are not billed.'
                        : null
                  }
                />
                {chargeDirty ? (
                  <Button
                    type="button"
                    className={cn(schedulePrimaryBtnClass, 'w-full')}
                    onClick={handleSaveCharge}
                    disabled={busy}
                  >
                    Save price
                  </Button>
                ) : null}
              </div>

              {error ? <p className="text-[13px] text-[var(--brand-red)]">{error}</p> : null}

              {showPrimary ? (
                <div>
                  {canStart ? (
                    <Button
                      type="button"
                      className={cn(schedulePrimaryBtnClass, 'w-full gap-1.5')}
                      onClick={handleStart}
                      disabled={busy}
                    >
                      <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                      Enter
                    </Button>
                  ) : null}
                  {isMissed ? (
                    <Button
                      type="button"
                      className={cn(schedulePrimaryBtnClass, 'w-full gap-1.5')}
                      onClick={() => void handleMarkTaught()}
                      disabled={busy}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                      Mark taught
                    </Button>
                  ) : null}
                  {canReopenFutureCompleted ? (
                    <Button
                      type="button"
                      className={cn(schedulePrimaryBtnClass, 'w-full gap-1.5')}
                      onClick={handleReopenFutureCompleted}
                      disabled={busy}
                    >
                      Reopen as upcoming
                    </Button>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {canMove ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className={actionChipClass}
                    disabled={busy}
                    onClick={() => {
                      setMoveTarget({ studentId, studentName, session })
                      setMoveOpen(true)
                      onOpenChange(false)
                    }}
                  >
                    <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                    {moveLabel}
                  </Button>
                ) : null}
                {canEditClass ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className={actionChipClass}
                    onClick={() => setMode('edit')}
                    disabled={busy}
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                    Edit
                  </Button>
                ) : null}
                {canCancel ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className={cn(actionChipClass, 'text-[var(--brand-red)]')}
                    disabled={busy}
                    onClick={() => void handleCancelClass()}
                  >
                    <Ban className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                    Cancel
                  </Button>
                ) : null}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn('chrome-icon-btn ml-auto h-8 w-8', teacherFocusRingClass)}
                      aria-label="More class options"
                      disabled={busy}
                    >
                      <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className={scheduleMenuContentClass}>
                    {slot ? (
                      <DropdownMenuItem
                        onSelect={() => {
                          handleRemoveWeeklyTime()
                        }}
                      >
                        Stop weekly time
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem
                      className="text-[var(--brand-red)] focus:text-[var(--brand-red)]"
                      onSelect={() => {
                        handleDeleteClass()
                      }}
                    >
                      Delete permanently
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className={scheduleDialogTitleClass}>Edit class</DialogTitle>
                <DialogDescription className={scheduleDialogDescriptionClass}>
                  {studentName} — day, time, and length
                </DialogDescription>
              </DialogHeader>

              {canEditClass ? (
                <SlotFormFields
                  values={values}
                  onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
                  students={students}
                  config={config}
                  hideStudentField={isOneOff}
                  showRecurringHint={Boolean(slot)}
                  anchorDate={isOneOff ? sessionAnchorDate : null}
                />
              ) : null}

              {error ? <p className="text-[13px] text-[var(--brand-red)]">{error}</p> : null}

              <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  className={scheduleGhostBtnClass}
                  onClick={() => setMode('view')}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  className={schedulePrimaryBtnClass}
                  onClick={() => handleSaveEdit(false)}
                  disabled={busy}
                >
                  {slot ? 'Continue' : 'Save'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <MoveClassDialog
        open={moveOpen}
        onOpenChange={(next) => {
          setMoveOpen(next)
          if (!next) setMoveTarget(null)
        }}
        studentId={moveTarget?.studentId ?? ''}
        studentName={moveTarget?.studentName ?? ''}
        session={moveTarget?.session ?? null}
        onMoved={() => {
          setMoveOpen(false)
          setMoveTarget(null)
          onChanged()
        }}
      />

      <OutsideTeachingAvailabilityDialog
        open={Boolean(overridePrompt)}
        onOpenChange={(next) => {
          if (!next) setOverridePrompt(null)
        }}
        message={overridePrompt?.message ?? ''}
        blockReason={overridePrompt?.blockReason}
        confirmLabel="Save anyway"
        onConfirm={() => handleSaveEdit(true)}
      />
    </>
  )
}
