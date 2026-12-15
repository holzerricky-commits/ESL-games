'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  PX_PER_MINUTE,
  SNAP_MINUTES,
  assignOverlapLanes,
  durationToHeightPx,
  formatDayColumnHeader,
  gridHeightPx,
  hourAxisLabelsForRange,
  hourLabelsForRange,
  isScheduleGridSlotOccupied,
  minuteToTopPx,
  nowLineTopPx,
  sessionToBlockLayout,
  snapMinuteFromClick,
  isSameLocalDay,
  type ScheduleEventBlockLayout,
} from '@/lib/schedule/week-view-layout'
import {
  ScheduleEventBlock,
  ScheduleEventGhost,
} from '@/components/schedule/schedule-event-block'
import { OutsideTeachingAvailabilityDialog } from '@/components/schedule/outside-teaching-availability-dialog'
import {
  canDragScheduleEvent,
  useScheduleEventDrag,
  type OneOffScheduleReschedule,
} from '@/components/schedule/use-schedule-event-drag'
import {
  isTeachingAvailabilityOverrideError,
  type TeachingAvailabilityBlockReason,
} from '@/lib/schedule/teaching-availability'
import { formatClassSessionAriaLabel, formatDayColumnAriaLabel } from '@/lib/schedule/schedule-a11y-labels'
import {
  keyboardMoveChanged,
  nudgeKeyboardMove,
  type KeyboardMoveState,
} from '@/lib/schedule/schedule-keyboard-move'
import { fmtScheduleMinute } from '@/lib/schedule/schedule-time-labels'
import { formatStudentZoneForDeviceMinute } from '@/lib/schedule/zoned-time'
import { DEFAULT_SCHEDULE_RAIL_TIME_ZONE } from '@/lib/schedule/schedule-rail-zone-pref'
import { sessionMatchesStatusFilter, type ScheduleStatusFilterKey } from '@/lib/schedule/schedule-status-filter'
import {
  moveClassOccurrence,
  validateSingleOccurrenceReschedule,
} from '@/lib/students/selectors'
import { normalizeClassDurationMinutes } from '@/lib/schedule/class-duration'
import type { TeacherWeeklyScheduleConfig } from '@/lib/types'
import type { TodaysClassSessionRow } from '@/lib/students/selectors'

interface ScheduleTimeGridProps {
  weekDays: Date[]
  config: TeacherWeeklyScheduleConfig
  sessions: TodaysClassSessionRow[]
  onEmptyClick: (date: Date, startMinute: number) => void
  onEventClick: (row: TodaysClassSessionRow) => void
  onPendingRecurringChange: (change: import('@/lib/schedule/recurring-change-types').PendingRecurringScheduleChange) => void
  onAnnounce?: (message: string) => void
  highlightStudentId?: string | null
  statusFilters?: ReadonlySet<ScheduleStatusFilterKey>
  focusedDay?: Date | null
  onClearFocusedDay?: () => void
  /** Secondary timezone shown under local hour labels on the time rail. */
  railTimeZone?: string
}

function sessionDurationMinutes(durationMin: number): number {
  return normalizeClassDurationMinutes(durationMin, 30)
}

function canKeyboardMoveEvent(layout: ScheduleEventBlockLayout): boolean {
  return canDragScheduleEvent(layout)
}

function originForLayout(layout: ScheduleEventBlockLayout): {
  dayIndex: number
  startMinute: number
  durationMinutes: number
} {
  const when = new Date(layout.row.session.scheduledFor)
  const startMinute = Number.isFinite(when.getTime())
    ? when.getHours() * 60 + when.getMinutes()
    : layout.topPx / PX_PER_MINUTE + 0
  return {
    dayIndex: layout.dayIndex,
    startMinute,
    durationMinutes: sessionDurationMinutes(layout.row.session.durationMin),
  }
}

export function ScheduleTimeGrid({
  weekDays,
  config,
  sessions,
  onEmptyClick,
  onEventClick,
  onPendingRecurringChange,
  onAnnounce,
  highlightStudentId,
  statusFilters,
  focusedDay = null,
  onClearFocusedDay,
  railTimeZone = DEFAULT_SCHEDULE_RAIL_TIME_ZONE,
}: ScheduleTimeGridProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const heightPx = gridHeightPx(config, PX_PER_MINUTE)
  const hourLineMarks = hourLabelsForRange(config.startMinute, config.endMinute)
  const hourAxisLabels = hourAxisLabelsForRange(config.startMinute, config.endMinute)
  const nowTop = nowLineTopPx(config, PX_PER_MINUTE)
  const todayIndex = weekDays.findIndex((day) => formatDayColumnHeader(day).isToday)
  const zoneRefDay = useMemo(() => {
    const today = weekDays.find((day) => formatDayColumnHeader(day).isToday)
    return today ?? weekDays[0] ?? new Date()
  }, [weekDays])
  /** Fixed gutter — China labels nest under local time without shifting columns. */
  const timeGutterWidth = '3.5rem'
  const [keyboardMove, setKeyboardMove] = useState<KeyboardMoveState | null>(null)
  const [emptyHover, setEmptyHover] = useState<{ dayIndex: number; startMinute: number } | null>(
    null,
  )
  const [overridePrompt, setOverridePrompt] = useState<{
    message: string
    blockReason?: TeachingAvailabilityBlockReason
    change: OneOffScheduleReschedule
  } | null>(null)

  const applyOneOffReschedule = useCallback(
    (change: OneOffScheduleReschedule, allowOutsideTeachingAvailability = false) => {
      const result = moveClassOccurrence(
        change.studentId,
        change.sessionId,
        change.targetDate,
        change.startMinute,
        change.durationMinutes,
        { allowOutsideTeachingAvailability },
      )
      if (!result.ok) {
        if (!allowOutsideTeachingAvailability && isTeachingAvailabilityOverrideError(result)) {
          setOverridePrompt({
            message: result.error,
            blockReason: result.blockReason,
            change,
          })
          return
        }
        toast.error(result.error)
        onAnnounce?.(result.error)
        return
      }
      setOverridePrompt(null)
      onAnnounce?.(`${change.studentName} moved.`)
    },
    [onAnnounce],
  )

  const handleOneOffReschedule = useCallback(
    (change: OneOffScheduleReschedule) => {
      applyOneOffReschedule(change, false)
    },
    [applyOneOffReschedule],
  )

  const {
    columnsAreaRef,
    setColumnRef,
    preview,
    beginDrag,
    shouldSuppressClick,
    isDragging,
  } = useScheduleEventDrag({
    weekDays,
    config,
    onPendingRecurringChange,
    onOneOffReschedule: handleOneOffReschedule,
  })

  useEffect(() => {
    if (isDragging) setEmptyHover(null)
  }, [isDragging])

  useEffect(() => {
    if (!focusedDay) return
    const column = columnsAreaRef.current?.querySelector('[data-schedule-day-focused="true"]')
    column?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }, [focusedDay, weekDays])

  const blocks = useMemo(() => {
    const layouts: ScheduleEventBlockLayout[] = []
    for (const row of sessions) {
      const layout = sessionToBlockLayout(row, weekDays, config, PX_PER_MINUTE)
      if (layout) layouts.push(layout)
    }
    return assignOverlapLanes(layouts)
  }, [sessions, weekDays, config])

  const blockBySessionId = useMemo(() => {
    const map = new Map<string, ScheduleEventBlockLayout>()
    for (const block of blocks) {
      map.set(block.row.session.id, block)
    }
    return map
  }, [blocks])

  const displayLayoutForBlock = useCallback(
    (block: ScheduleEventBlockLayout): ScheduleEventBlockLayout => {
      if (!keyboardMove || keyboardMove.sessionId !== block.row.session.id) return block
      return {
        ...block,
        dayIndex: keyboardMove.dayIndex,
        topPx: minuteToTopPx(keyboardMove.startMinute, config.startMinute, PX_PER_MINUTE),
        heightPx: durationToHeightPx(keyboardMove.durationMinutes, PX_PER_MINUTE),
      }
    },
    [keyboardMove, config.startMinute],
  )

  const keyboardPreviewValid = useMemo(() => {
    if (!keyboardMove) return true
    const block = blockBySessionId.get(keyboardMove.sessionId)
    if (!block) return true
    const targetDate = weekDays[keyboardMove.dayIndex]
    if (!targetDate) return false
    const validated = validateSingleOccurrenceReschedule(
      block.row.studentId,
      block.row.session.id,
      targetDate,
      keyboardMove.startMinute,
      keyboardMove.durationMinutes,
    )
    return validated.ok || validated.canOverride === true
  }, [keyboardMove, blockBySessionId, weekDays])

  function isWorkingDay(date: Date): boolean {
    return config.workingDays.includes(date.getDay())
  }

  function handleColumnClick(date: Date, event: React.MouseEvent<HTMLDivElement>) {
    if (shouldSuppressClick()) return
    if (isDragging) return
    if ((event.target as HTMLElement).closest('[data-schedule-event-block]')) return
    const column = event.currentTarget
    const rect = column.getBoundingClientRect()
    const offsetY = event.clientY - rect.top
    const startMinute = snapMinuteFromClick(offsetY, PX_PER_MINUTE, config.startMinute, config.endMinute)
    const dayIndex = weekDays.findIndex((day) => isSameLocalDay(day, date))
    if (
      dayIndex >= 0 &&
      isScheduleGridSlotOccupied(dayIndex, startMinute, blocks, SNAP_MINUTES)
    ) {
      toast.message('That time is already booked')
      onAnnounce?.('That time already has a class.')
      return
    }
    onEmptyClick(date, startMinute)
  }

  function handleColumnMouseMove(dayIndex: number, date: Date, event: React.MouseEvent<HTMLDivElement>) {
    if (isDragging) return
    if ((event.target as HTMLElement).closest('[data-schedule-event-block]')) {
      setEmptyHover(null)
      return
    }
    const column = event.currentTarget
    const rect = column.getBoundingClientRect()
    const offsetY = event.clientY - rect.top
    const startMinute = snapMinuteFromClick(offsetY, PX_PER_MINUTE, config.startMinute, config.endMinute)
    if (isScheduleGridSlotOccupied(dayIndex, startMinute, blocks, SNAP_MINUTES)) {
      setEmptyHover(null)
      return
    }
    setEmptyHover((prev) => {
      if (prev && prev.dayIndex === dayIndex && prev.startMinute === startMinute) return prev
      return { dayIndex, startMinute }
    })
  }

  function handleColumnMouseLeave() {
    setEmptyHover(null)
  }

  function handleColumnKeyDown(date: Date, event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    const dayIndex = weekDays.findIndex((day) => isSameLocalDay(day, date))
    if (
      dayIndex >= 0 &&
      isScheduleGridSlotOccupied(dayIndex, config.startMinute, blocks, SNAP_MINUTES)
    ) {
      toast.message('That time is already booked')
      onAnnounce?.('That time already has a class.')
      return
    }
    onEmptyClick(date, config.startMinute)
  }

  function handleEventClick(row: TodaysClassSessionRow) {
    if (shouldSuppressClick()) return
    onEventClick(row)
  }

  function commitKeyboardMove(row: TodaysClassSessionRow, move: KeyboardMoveState) {
    const targetDate = weekDays[move.dayIndex]
    if (!targetDate) {
      onAnnounce?.('Could not save move.')
      return
    }

    const validated = validateSingleOccurrenceReschedule(
      row.studentId,
      row.session.id,
      targetDate,
      move.startMinute,
      move.durationMinutes,
    )
    if (!validated.ok && validated.canOverride !== true) {
      toast.error(validated.error)
      onAnnounce?.(validated.error)
      return
    }

    const slotId = row.session.sourceSlotId?.trim()
    if (slotId) {
      onPendingRecurringChange({
        studentId: row.studentId,
        studentName: row.studentName,
        sessionId: row.session.id,
        slotId,
        targetDate,
        startMinute: move.startMinute,
        durationMinutes: move.durationMinutes,
        dayOfWeek: targetDate.getDay(),
      })
      setKeyboardMove(null)
      return
    }

    applyOneOffReschedule(
      {
        studentId: row.studentId,
        studentName: row.studentName,
        sessionId: row.session.id,
        targetDate,
        startMinute: move.startMinute,
        durationMinutes: move.durationMinutes,
      },
      false,
    )
    setKeyboardMove(null)
  }

  function handleEventKeyDown(
    event: React.KeyboardEvent<HTMLDivElement>,
    row: TodaysClassSessionRow,
  ) {
    const block = blockBySessionId.get(row.session.id)
    if (!block) return
    const origin = originForLayout(block)
    const arrowKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] as const

    if (event.key === 'Escape') {
      if (keyboardMove?.sessionId === row.session.id) {
        event.preventDefault()
        setKeyboardMove(null)
        onAnnounce?.('Move cancelled.')
      }
      return
    }

    if (event.key === 'Enter') {
      const move =
        keyboardMove?.sessionId === row.session.id
          ? keyboardMove
          : null
      if (move && keyboardMoveChanged(move, origin)) {
        event.preventDefault()
        if (!keyboardPreviewValid) {
          onAnnounce?.('That time is not available.')
          return
        }
        commitKeyboardMove(row, move)
      }
      return
    }

    if (!arrowKeys.includes(event.key as (typeof arrowKeys)[number])) return
    if (!canKeyboardMoveEvent(block)) return

    event.preventDefault()
    onClearFocusedDay?.()
    setKeyboardMove((prev) => {
      const base =
        prev?.sessionId === row.session.id
          ? prev
          : {
              sessionId: row.session.id,
              dayIndex: origin.dayIndex,
              startMinute: origin.startMinute,
              durationMinutes: origin.durationMinutes,
            }
      const next = nudgeKeyboardMove(base, event.key as (typeof arrowKeys)[number], {
        minDayIndex: 0,
        maxDayIndex: weekDays.length - 1,
        startMinute: config.startMinute,
        endMinute: config.endMinute,
      })
      const targetDate = weekDays[next.dayIndex]
      if (targetDate) {
        const validated = validateSingleOccurrenceReschedule(
          row.studentId,
          row.session.id,
          targetDate,
          next.startMinute,
          next.durationMinutes,
        )
        onAnnounce?.(
          validated.ok || validated.canOverride
            ? `${row.studentName} moved to ${targetDate.toLocaleDateString('en-US', { weekday: 'long' })} at ${fmtScheduleMinute(next.startMinute)}. Press Enter to save.`
            : validated.error,
        )
      }
      return next
    })
  }

  function startDrag(
    layout: ScheduleEventBlockLayout,
    event: React.PointerEvent<HTMLDivElement>,
  ) {
    setKeyboardMove(null)
    const started = beginDrag({
      layout,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      blockTopPx: layout.topPx,
    })
    if (started) {
      onClearFocusedDay?.()
      // Don't preventDefault — that blocks the click that opens edit on a short press.
      event.stopPropagation()
    }
  }

  return (
    <>
    <div className="overflow-x-auto overflow-y-clip" aria-label="Weekly schedule">
      <div className="min-w-[760px]">
        <div
          className="grid border-b border-[var(--chrome-frost-border)]"
          style={{ gridTemplateColumns: `${timeGutterWidth} repeat(7, 1fr)` }}
        >
          <div className="border-r border-[var(--chrome-frost-border)]" aria-hidden />
          {weekDays.map((day) => {
            const header = formatDayColumnHeader(day)
            const working = isWorkingDay(day)
            const isFocused = focusedDay != null && isSameLocalDay(day, focusedDay)
            return (
              <div
                key={day.toISOString()}
                className="border-r border-[var(--chrome-frost-border)] px-2 py-2.5 text-center last:border-r-0"
              >
                <p
                  className={cn(
                    'text-[11px] font-medium tracking-tight',
                    working ? 'text-muted-foreground' : 'text-muted-foreground/55',
                  )}
                >
                  {header.weekday}
                </p>
                <p
                  className={cn(
                    'mx-auto mt-1 flex h-7 w-7 items-center justify-center rounded-full text-[15px] font-semibold tracking-tight',
                    working && header.isToday && 'bg-[var(--brand-blue)] text-white',
                    working && isFocused && !header.isToday && 'bg-[var(--chrome-pill-active)] text-[var(--chrome-pill-active-fg)]',
                    working && !header.isToday && !isFocused && 'text-foreground',
                    !working && 'text-muted-foreground/55',
                  )}
                >
                  {header.dayNum}
                </p>
              </div>
            )
          })}
        </div>

        <div
          ref={gridRef}
          className="relative flex border-b border-[var(--chrome-frost-border)]"
          style={{ height: heightPx }}
        >
          <div
            className="relative shrink-0 border-r border-[var(--chrome-frost-border)]"
            style={{ width: timeGutterWidth }}
            aria-hidden
          >
            {hourAxisLabels.map(({ minute, label }) => {
              const secondaryLabel = formatStudentZoneForDeviceMinute(
                minute,
                zoneRefDay,
                railTimeZone,
              )
              const isEnd = minute === config.endMinute
              return (
                <div
                  key={minute}
                  className={cn(
                    'absolute right-2 text-right tabular-nums tracking-tight',
                    isEnd ? '-translate-y-full' : '-translate-y-1/2',
                  )}
                  style={{ top: (minute - config.startMinute) * PX_PER_MINUTE }}
                >
                  <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
                  <div className="text-[10px] font-medium text-muted-foreground/65">
                    {secondaryLabel}
                  </div>
                </div>
              )
            })}
          </div>

          <div
            ref={columnsAreaRef}
            className="relative grid min-w-0 flex-1"
            style={{
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              height: heightPx,
            }}
            role="grid"
            aria-label="Class times by day"
          >
            {weekDays.map((day, dayIndex) => {
              const header = formatDayColumnHeader(day)
              const working = isWorkingDay(day)
              const isFocused = focusedDay != null && isSameLocalDay(day, focusedDay)
              return (
              <div
                key={`col-${day.toISOString()}`}
                ref={(node) => setColumnRef(dayIndex, node)}
                data-schedule-day-column
                data-schedule-day-focused={isFocused ? 'true' : undefined}
                data-schedule-day-off={working ? undefined : 'true'}
                role="gridcell"
                tabIndex={0}
                aria-label={formatDayColumnAriaLabel(day, config.startMinute, config.endMinute, {
                  isWorkingDay: working,
                })}
                className={cn(
                  'relative border-r border-[var(--chrome-frost-border)] last:border-r-0',
                  working && header.isToday && 'bg-[var(--brand-blue)]/[0.04]',
                  working && isFocused && !header.isToday && 'bg-[var(--chrome-pill-active)]',
                  !working && 'bg-[var(--surface-3)]/70',
                  isDragging ? 'cursor-grabbing' : working ? 'cursor-pointer' : 'cursor-not-allowed',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-blue)]/50',
                )}
                onClick={(e) => handleColumnClick(day, e)}
                onMouseMove={(e) => handleColumnMouseMove(dayIndex, day, e)}
                onMouseLeave={handleColumnMouseLeave}
                onKeyDown={(e) => handleColumnKeyDown(day, e)}
              >
                {working
                  ? hourLineMarks.map(({ minute }) => (
                      <div
                        key={`line-${minute}`}
                        className="pointer-events-none absolute inset-x-0 border-t border-[var(--chrome-frost-border)]"
                        style={{ top: (minute - config.startMinute) * PX_PER_MINUTE }}
                      />
                    ))
                  : null}
                {working
                  ? hourLineMarks.map(({ minute }) =>
                      minute + 30 < config.endMinute ? (
                        <div
                          key={`half-${minute}`}
                          className="pointer-events-none absolute inset-x-0 border-t border-[color-mix(in_srgb,var(--foreground)_4%,transparent)]"
                          style={{ top: (minute - config.startMinute + 30) * PX_PER_MINUTE }}
                        />
                      ) : null,
                    )
                  : null}

                {emptyHover && emptyHover.dayIndex === dayIndex && !isDragging ? (
                  <div
                    className="pointer-events-none absolute inset-x-1 z-[1] flex items-start rounded-md border border-dashed border-[var(--brand-blue)]/35 bg-[color-mix(in_srgb,var(--brand-blue)_8%,transparent)] px-2 py-1"
                    style={{
                      top: minuteToTopPx(emptyHover.startMinute, config.startMinute, PX_PER_MINUTE),
                      height: SNAP_MINUTES * PX_PER_MINUTE,
                    }}
                    aria-hidden
                  >
                    <span className="truncate text-[11px] font-medium tracking-tight text-[var(--brand-blue)]">
                      {fmtScheduleMinute(emptyHover.startMinute)}
                    </span>
                  </div>
                ) : null}

                {todayIndex === dayIndex && nowTop != null ? (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                    style={{ top: nowTop }}
                    aria-hidden
                  >
                    <div className="h-2 w-2 -translate-x-1 rounded-full bg-[var(--brand-red)]" />
                    <div className="h-0.5 flex-1 bg-[var(--brand-red)]" />
                  </div>
                ) : null}

                {blocks
                  .map((block) => displayLayoutForBlock(block))
                  .filter((block) => block.dayIndex === dayIndex)
                  .map((block) => {
                    const draggable = canDragScheduleEvent(block)
                    const isDraggingSource =
                      preview != null && block.row.session.id === preview.sessionId
                    const original = blockBySessionId.get(block.row.session.id)
                    const isKeyboardAdjusted =
                      keyboardMove?.sessionId === block.row.session.id &&
                      original != null &&
                      keyboardMoveChanged(keyboardMove, originForLayout(original))
                    const keyboardHint =
                      isKeyboardAdjusted && keyboardMove
                        ? keyboardPreviewValid
                          ? 'Enter to save'
                          : 'Time not available'
                        : null

                    return (
                      <ScheduleEventBlock
                        key={block.row.session.id}
                        layout={block}
                        ariaLabel={formatClassSessionAriaLabel(block.row)}
                        onClick={handleEventClick}
                        dimmed={
                          (highlightStudentId != null &&
                            block.row.studentId !== highlightStudentId) ||
                          (statusFilters != null &&
                            !sessionMatchesStatusFilter(block.row.session.status, statusFilters))
                        }
                        highlighted={
                          highlightStudentId != null && block.row.studentId === highlightStudentId
                        }
                        draggable={draggable}
                        isDraggingSource={isDraggingSource}
                        isKeyboardAdjusted={isKeyboardAdjusted}
                        keyboardHint={keyboardHint}
                        onPointerDownMove={(e) => startDrag(block, e)}
                        onKeyDown={handleEventKeyDown}
                      />
                    )
                  })}

                {preview && preview.dayIndex === dayIndex ? (
                  <ScheduleEventGhost
                    studentName={preview.studentName}
                    status={preview.status}
                    topPx={minuteToTopPx(preview.startMinute, config.startMinute, PX_PER_MINUTE)}
                    heightPx={durationToHeightPx(preview.durationMinutes, PX_PER_MINUTE)}
                    valid={preview.valid}
                    label={
                      preview.valid
                        ? preview.slotId
                          ? 'Drop to update weekly time'
                          : 'Drop to move class'
                        : 'Time not available'
                    }
                  />
                ) : null}
              </div>
            )})}
          </div>
        </div>
      </div>
    </div>

    <OutsideTeachingAvailabilityDialog
      open={Boolean(overridePrompt)}
      onOpenChange={(next) => {
        if (!next) setOverridePrompt(null)
      }}
      message={overridePrompt?.message ?? ''}
      blockReason={overridePrompt?.blockReason}
      confirmLabel="Move anyway"
      onConfirm={() => {
        if (!overridePrompt) return
        applyOneOffReschedule(overridePrompt.change, true)
      }}
    />
    </>
  )
}
