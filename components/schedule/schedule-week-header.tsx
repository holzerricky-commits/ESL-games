'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, MoreHorizontal, Search, Settings2, X } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatMonthLabel } from '@/lib/schedule/month-view-layout'
import { formatWeekRangeLabel, SESSION_STATUS_LEGEND } from '@/lib/schedule/week-view-layout'
import { scheduleRailTimeZoneOptions } from '@/lib/schedule/schedule-rail-zone-pref'
import type { ScheduleStatusFilterKey } from '@/lib/schedule/schedule-status-filter'
import {
  scheduleFieldClass,
  scheduleMenuContentClass,
} from '@/components/schedule/schedule-sheet-chrome'
import { teacherFocusRingClass } from '@/components/teacher-chrome'
import { cn } from '@/lib/utils'

export type ScheduleViewMode = 'week' | 'month'

interface ScheduleWeekHeaderProps {
  viewMode: ScheduleViewMode
  onViewModeChange: (mode: ScheduleViewMode) => void
  periodLabel: string
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  onOpenHours: () => void
  onClearWeek?: () => void
  onResetCalendar?: () => void
  onOpenDemo?: () => void
  highlightStudentId?: string | null
  highlightStudentName?: string | null
  students?: Array<{ id: string; name: string }>
  onHighlightStudentChange?: (studentId: string | null) => void
  statusFilters?: ReadonlySet<ScheduleStatusFilterKey>
  onToggleStatusFilter?: (key: ScheduleStatusFilterKey) => void
  railTimeZone?: string
  onRailTimeZoneChange?: (timeZone: string) => void
}

export function ScheduleWeekHeader({
  viewMode,
  onViewModeChange,
  periodLabel,
  onPrev,
  onNext,
  onToday,
  onOpenHours,
  onClearWeek,
  onResetCalendar,
  onOpenDemo,
  highlightStudentId,
  highlightStudentName,
  students = [],
  onHighlightStudentChange,
  statusFilters,
  onToggleStatusFilter,
  railTimeZone,
  onRailTimeZoneChange,
}: ScheduleWeekHeaderProps) {
  const railZoneOptions = scheduleRailTimeZoneOptions()
  const prevLabel = viewMode === 'week' ? 'Previous week' : 'Previous month'
  const nextLabel = viewMode === 'week' ? 'Next week' : 'Next month'
  const showToolsMenu =
    Boolean(onOpenHours) ||
    (viewMode === 'week' && Boolean(onClearWeek)) ||
    Boolean(onResetCalendar)

  const [studentQuery, setStudentQuery] = useState('')
  const [studentMenuOpen, setStudentMenuOpen] = useState(false)
  const [studentFieldFocused, setStudentFieldFocused] = useState(false)
  const studentSearchRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (studentFieldFocused) return
    setStudentQuery(highlightStudentName ?? '')
  }, [highlightStudentId, highlightStudentName, studentFieldFocused])

  function selectStudent(studentId: string, name: string) {
    setStudentQuery(name)
    setStudentMenuOpen(false)
    onHighlightStudentChange?.(studentId)
  }

  function clearStudent() {
    setStudentQuery('')
    setStudentMenuOpen(false)
    onHighlightStudentChange?.(null)
  }

  useEffect(() => {
    if (!studentMenuOpen) return
    function onPointerDown(event: PointerEvent) {
      if (studentSearchRef.current?.contains(event.target as Node)) return
      setStudentMenuOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [studentMenuOpen])

  const studentMatches = useMemo(() => {
    const q = studentQuery.trim().toLowerCase()
    if (!q) return students.slice(0, 8)
    return students
      .filter((row) => row.name.toLowerCase().includes(q) || row.id.toLowerCase().includes(q))
      .slice(0, 8)
  }, [studentQuery, students])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToday}
            className="chrome-nav-pill px-3.5 py-1.5 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
          >
            Today
          </button>
          <div className="flex items-center">
            <button
              type="button"
              className="chrome-icon-btn h-9 w-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
              onClick={onPrev}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              <span className="sr-only">{prevLabel}</span>
            </button>
            <button
              type="button"
              className="chrome-icon-btn h-9 w-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
              onClick={onNext}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              <span className="sr-only">{nextLabel}</span>
            </button>
          </div>
          <h2 className="truncate text-[17px] font-semibold tracking-tight text-foreground sm:text-[22px]">
            {periodLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {onRailTimeZoneChange && railTimeZone ? (
            <label className="inline-flex items-center gap-1.5">
              <span className="sr-only">Secondary timeline timezone</span>
              <select
                className={cn(scheduleFieldClass, 'h-9 w-auto min-w-[10.5rem] py-1.5 text-[13px]')}
                value={railTimeZone}
                onChange={(event) => onRailTimeZoneChange(event.target.value)}
                aria-label="Secondary timeline timezone"
              >
                {railZoneOptions.map((row) => (
                  <option key={row.value} value={row.value}>
                    {row.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {onOpenDemo ? (
            <button
              type="button"
              onClick={onOpenDemo}
              className="chrome-nav-pill px-3.5 py-1.5 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
            >
              Demo
            </button>
          ) : null}
          <div className="flex items-center" role="radiogroup" aria-label="Calendar view">
            <button
              type="button"
              role="radio"
              aria-checked={viewMode === 'week'}
              data-active={viewMode === 'week'}
              className="chrome-nav-pill px-3.5 py-1.5 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
              onClick={() => onViewModeChange('week')}
            >
              Week
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={viewMode === 'month'}
              data-active={viewMode === 'month'}
              className="chrome-nav-pill px-3.5 py-1.5 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
              onClick={() => onViewModeChange('month')}
            >
              Month
            </button>
          </div>

          {showToolsMenu ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="chrome-icon-btn h-9 w-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
                  aria-label="Calendar tools"
                >
                  <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={cn('min-w-[12rem]', scheduleMenuContentClass)}>
                <DropdownMenuItem onSelect={() => onOpenHours()}>
                  <Settings2 className="mr-2 h-4 w-4" aria-hidden />
                  Working hours
                </DropdownMenuItem>
                {viewMode === 'week' && onClearWeek ? (
                  <DropdownMenuItem onSelect={() => onClearWeek()}>Clear this week…</DropdownMenuItem>
                ) : null}
                {onResetCalendar ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => onResetCalendar()}>
                      Reset calendar…
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      {onHighlightStudentChange || onToggleStatusFilter ? (
        <div className="flex flex-wrap items-center gap-2">
          {onHighlightStudentChange ? (
            <div ref={studentSearchRef} className="relative min-w-[12rem] flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden
              />
              <input
                type="text"
                value={studentQuery}
                placeholder="Find student…"
                aria-label="Filter schedule by student"
                aria-expanded={studentMenuOpen}
                aria-controls="schedule-student-filter-list"
                autoComplete="off"
                className={cn(
                  scheduleFieldClass,
                  'h-9 py-1.5 pl-8 pr-8 text-[13px]',
                  teacherFocusRingClass,
                )}
                onChange={(event) => {
                  const next = event.target.value
                  setStudentQuery(next)
                  setStudentMenuOpen(true)
                  if (!next.trim() && highlightStudentId) {
                    onHighlightStudentChange(null)
                  }
                }}
                onFocus={() => {
                  setStudentFieldFocused(true)
                  setStudentMenuOpen(true)
                }}
                onBlur={() => {
                  setStudentFieldFocused(false)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setStudentMenuOpen(false)
                    if (highlightStudentId) clearStudent()
                    return
                  }
                  if (event.key === 'Enter' && studentMatches[0]) {
                    event.preventDefault()
                    selectStudent(studentMatches[0].id, studentMatches[0].name)
                  }
                }}
              />
              {studentQuery || highlightStudentId ? (
                <button
                  type="button"
                  className={cn(
                    'absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground',
                    teacherFocusRingClass,
                  )}
                  aria-label="Clear student filter"
                  onClick={clearStudent}
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                </button>
              ) : null}
              {studentMenuOpen && studentMatches.length > 0 ? (
                <ul
                  id="schedule-student-filter-list"
                  role="listbox"
                  className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-md border border-[var(--border)] bg-[var(--card)] p-1 shadow-none"
                >
                  {studentMatches.map((row) => (
                    <li key={row.id} role="option" aria-selected={row.id === highlightStudentId}>
                      <button
                        type="button"
                        className={cn(
                          'flex w-full rounded-md px-2.5 py-1.5 text-left text-[13px] tracking-tight hover:bg-[var(--surface-3)]',
                          row.id === highlightStudentId && 'bg-[var(--surface-3)] font-semibold',
                        )}
                        onPointerDown={(event) => {
                          event.preventDefault()
                          selectStudent(row.id, row.name)
                        }}
                      >
                        {row.name}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {onToggleStatusFilter && statusFilters ? (
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Filter by class status"
            >
              {SESSION_STATUS_LEGEND.map((item) => {
                const active = statusFilters.has(item.key)
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-medium tracking-tight',
                      teacherFocusRingClass,
                      active
                        ? 'border-[var(--line)] bg-[var(--paper)] text-foreground'
                        : 'border-transparent bg-transparent text-muted-foreground/55',
                    )}
                    onClick={() => onToggleStatusFilter(item.key)}
                  >
                    <span
                      className={cn(
                        'inline-block h-2.5 w-2.5 shrink-0 rounded-sm',
                        item.colors.bg,
                        !active && 'opacity-40',
                      )}
                      aria-hidden
                    />
                    {item.label}
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export { formatMonthLabel, formatWeekRangeLabel }
