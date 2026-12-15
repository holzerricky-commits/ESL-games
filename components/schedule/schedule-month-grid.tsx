'use client'

import { useMemo } from 'react'
import { Gift } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmtScheduleMinute } from '@/lib/schedule/schedule-time-labels'
import {
  getMonthGridDays,
  groupSessionsByDay,
  isDateInMonth,
  isToday,
  localDayKey,
  MONTH_WEEKDAY_LABELS,
} from '@/lib/schedule/month-view-layout'
import { getSessionStatusColors } from '@/lib/schedule/week-view-layout'
import { sessionMatchesStatusFilter, type ScheduleStatusFilterKey } from '@/lib/schedule/schedule-status-filter'
import { formatClassSessionAriaLabel } from '@/lib/schedule/schedule-a11y-labels'
import type { TodaysClassSessionRow } from '@/lib/students/selectors'

const MAX_VISIBLE_EVENTS = 3

interface ScheduleMonthGridProps {
  monthAnchor: Date
  sessions: TodaysClassSessionRow[]
  onDayZoom: (date: Date) => void
  onEventClick: (row: TodaysClassSessionRow) => void
  highlightStudentId?: string | null
  statusFilters?: ReadonlySet<ScheduleStatusFilterKey>
  workingDays?: number[]
}

export function ScheduleMonthGrid({
  monthAnchor,
  sessions,
  onDayZoom,
  onEventClick,
  highlightStudentId,
  statusFilters,
  workingDays,
}: ScheduleMonthGridProps) {
  const gridDays = useMemo(() => getMonthGridDays(monthAnchor), [monthAnchor])
  const sessionsByDay = useMemo(() => groupSessionsByDay(sessions), [sessions])
  const rowCount = gridDays.length / 7
  const teachDays = workingDays && workingDays.length > 0 ? workingDays : [1, 2, 3, 4, 5]

  function dayLabel(day: Date): string {
    return day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  }

  return (
    <div className="overflow-hidden" role="grid" aria-label="Monthly schedule">
      <div className="grid grid-cols-7 border-b border-[var(--chrome-frost-border)]">
        {MONTH_WEEKDAY_LABELS.map((label, index) => {
          const dayOfWeek = (index + 1) % 7
          const isOff = !teachDays.includes(dayOfWeek)
          return (
            <div
              key={label}
              className={cn(
                'px-2 py-2.5 text-center text-[11px] font-medium tracking-tight',
                isOff ? 'text-muted-foreground/55' : 'text-muted-foreground',
              )}
            >
              {label}
            </div>
          )
        })}
      </div>

      <div
        className="grid grid-cols-7"
        style={{ gridTemplateRows: `repeat(${rowCount}, minmax(6.5rem, 1fr))` }}
      >
        {gridDays.map((day) => {
          const key = localDayKey(day)
          const dayEvents = sessionsByDay.get(key) ?? []
          const inMonth = isDateInMonth(day, monthAnchor)
          const today = isToday(day)
          const working = teachDays.includes(day.getDay())
          const visible = dayEvents
          const hiddenCount = Math.max(0, visible.length - MAX_VISIBLE_EVENTS)

          return (
            <div
              key={key}
              role="gridcell"
              className={cn(
                'flex min-h-[6.5rem] flex-col border-b border-r border-[var(--chrome-frost-border)] p-1.5 last:border-r-0',
                inMonth && !working && 'bg-[var(--surface-3)]/70',
                today && 'bg-[var(--brand-blue)]/[0.04]',
              )}
            >
              <button
                type="button"
                className={cn(
                  'chrome-motion mb-1 inline-flex h-7 w-7 shrink-0 items-center justify-center self-end rounded-full text-[15px] font-semibold tracking-tight',
                  today && 'bg-[var(--brand-blue)] text-white',
                  !today && inMonth && working && 'text-foreground hover:bg-[var(--chrome-pill-hover)]',
                  !today && inMonth && !working && 'text-muted-foreground/55 hover:bg-[var(--chrome-pill-hover)]',
                  !today && !inMonth && 'text-muted-foreground hover:bg-[var(--chrome-pill-hover)]',
                )}
                onClick={() => onDayZoom(day)}
                aria-label={`Open week view for ${dayLabel(day)}`}
              >
                {day.getDate()}
              </button>

              <div
                role="button"
                tabIndex={0}
                aria-label={`Open week view for ${dayLabel(day)}`}
                className="flex min-h-0 flex-1 cursor-pointer flex-col gap-0.5 overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-blue)]/50"
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest('[data-month-event]')) return
                  onDayZoom(day)
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  if ((event.target as HTMLElement).closest('[data-month-event]')) return
                  event.preventDefault()
                  onDayZoom(day)
                }}
              >
                {visible.slice(0, MAX_VISIBLE_EVENTS).map((row) => {
                  const start = new Date(row.session.scheduledFor)
                  const startMinute = Number.isFinite(start.getTime())
                    ? start.getHours() * 60 + start.getMinutes()
                    : 0
                  const primaryTime = fmtScheduleMinute(startMinute)
                  const colors = getSessionStatusColors(row.session.status)
                  const isLive = row.session.status === 'in_progress'
                  const isCancelled = row.session.status === 'cancelled'
                  const isMissed = row.session.status === 'missed'
                  const isGift = row.session.chargeUsdCents === 0
                  const isDemo = row.session.demo === true
                  const statusShort = isLive
                    ? 'Live'
                    : isMissed
                      ? 'No show'
                      : isDemo
                        ? 'Demo'
                        : null
                  const dimmed =
                    Boolean(highlightStudentId && row.studentId !== highlightStudentId) ||
                    (statusFilters != null &&
                      !sessionMatchesStatusFilter(row.session.status, statusFilters))
                  const highlighted = Boolean(highlightStudentId && row.studentId === highlightStudentId)

                  return (
                    <button
                      key={row.session.id}
                      type="button"
                      data-month-event
                      title={primaryTime}
                      aria-label={formatClassSessionAriaLabel(row)}
                      className={cn(
                        'flex w-full min-w-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-left text-[11px] leading-tight tracking-tight',
                        colors.bg,
                        colors.border,
                        colors.fg,
                        highlighted && 'ring-2 ring-[var(--brand-blue)] ring-offset-1 ring-offset-[var(--paper)]',
                        dimmed ? 'opacity-40' : null,
                      )}
                      onClick={(event) => {
                        event.stopPropagation()
                        onEventClick(row)
                      }}
                    >
                      <span
                        className={cn(
                          'flex min-w-0 items-center gap-0.5 truncate font-medium',
                          isCancelled && 'line-through decoration-white/70',
                        )}
                      >
                        {isGift ? (
                          <Gift className="h-3 w-3 shrink-0" strokeWidth={2} aria-label="Gift" />
                        ) : null}
                        <span className="truncate">
                          {primaryTime} {row.studentName}
                          {statusShort ? ` · ${statusShort}` : ''}
                        </span>
                      </span>
                    </button>
                  )
                })}
                {hiddenCount > 0 ? (
                  <button
                    type="button"
                    className="truncate px-1.5 text-left text-[11px] font-medium tracking-tight text-muted-foreground hover:text-foreground"
                    onClick={(event) => {
                      event.stopPropagation()
                      onDayZoom(day)
                    }}
                  >
                    +{hiddenCount} more
                  </button>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
