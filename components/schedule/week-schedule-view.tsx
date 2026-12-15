'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ensureStudentRecordsHydrated } from '@/lib/local-data/student-records-client'
import { hydrateWeeklyScheduleFromDisk } from '@/lib/local-data/weekly-schedule-disk-client'
import {
  clearScheduledClassesInDateRange,
  getClassSessionsForDateRange,
  getStudentProfileView,
  getStudentsListView,
  getTeacherWeeklyScheduleConfig,
  getStudentClassSessionById,
  getWeeklySlotAssignments,
  markStudentFormer,
  putStudentOnBreak,
  removeStudentFromCalendar,
  resetTeacherCalendar,
  saveTeacherWeeklyScheduleConfig,
  STUDENT_LOCAL_DATA_CHANGED_EVENT,
} from '@/lib/students/selectors'
import { applyRecurringScheduleChange } from '@/lib/schedule/apply-recurring-schedule-change'
import {
  shouldOfferRecurringSeriesChoice,
  type PendingRecurringScheduleChange,
  type RecurringChangeScope,
} from '@/lib/schedule/recurring-change-types'
import {
  addMonths,
  daysAheadToCover,
  formatMonthLabel,
  getMonthGridDays,
  getMonthStart,
} from '@/lib/schedule/month-view-layout'
import { addWeeks, formatWeekRangeLabel, getWeekDays, getWeekStart } from '@/lib/schedule/week-view-layout'
import {
  ScheduleWeekHeader,
  type ScheduleViewMode,
} from '@/components/schedule/schedule-week-header'
import { ScheduleTimeGrid } from '@/components/schedule/schedule-time-grid'
import { ScheduleMonthGrid } from '@/components/schedule/schedule-month-grid'
import { ScheduleStudentCardRail } from '@/components/schedule/schedule-student-card-rail'
import { ScheduleStudentFocusStrip } from '@/components/schedule/schedule-student-focus-strip'
import { TeachingHoursSheet } from '@/components/schedule/teaching-hours-sheet'
import { CreateSlotDialog } from '@/components/schedule/create-slot-dialog'
import { DemoClassDialog } from '@/components/schedule/demo-class-dialog'
import { EventDetailDialog } from '@/components/schedule/event-detail-dialog'
import { RecurringChangeDialog } from '@/components/schedule/recurring-change-dialog'
import { OutsideTeachingAvailabilityDialog } from '@/components/schedule/outside-teaching-availability-dialog'
import {
  isTeachingAvailabilityOverrideError,
  type TeachingAvailabilityBlockReason,
} from '@/lib/schedule/teaching-availability'
import {
  buildSchedulePeriodStats,
  buildScheduleStudentPeriodStats,
  countUniqueStudentsInSessions,
} from '@/lib/schedule/schedule-student-period-stats'
import { SchedulePeriodOverview } from '@/components/schedule/schedule-period-overview'
import { useScheduleKeyboardShortcuts } from '@/lib/schedule/use-schedule-keyboard-shortcuts'
import {
  DEFAULT_SCHEDULE_RAIL_TIME_ZONE,
  readScheduleRailTimeZone,
  writeScheduleRailTimeZone,
} from '@/lib/schedule/schedule-rail-zone-pref'
import { buildScheduleStudentHref } from '@/lib/schedule/schedule-student-link'
import {
  defaultScheduleStatusFilters,
  sessionMatchesStatusFilter,
  type ScheduleStatusFilterKey,
} from '@/lib/schedule/schedule-status-filter'
import type { TodaysClassSessionRow } from '@/lib/students/selectors'
import type { TeacherWeeklyScheduleConfig } from '@/lib/types'

/** Matches the server default from `sanitizeWeeklyScheduleConfig(null)`. */
const SCHEDULE_CONFIG_BEFORE_HYDRATION: TeacherWeeklyScheduleConfig = {
  workingDays: [1, 2, 3, 4, 5],
  startMinute: 9 * 60,
  endMinute: 17 * 60,
  slotMinutes: 30,
}

interface WeekScheduleViewProps {
  highlightStudentId?: string | null
}

export function WeekScheduleView({ highlightStudentId = null }: WeekScheduleViewProps) {
  const router = useRouter()
  const [version, setVersion] = useState(0)
  const [scheduleReady, setScheduleReady] = useState(false)
  const [viewMode, setViewMode] = useState<ScheduleViewMode>('week')
  const [weekAnchor, setWeekAnchor] = useState(() => getWeekStart(new Date()))
  const [monthAnchor, setMonthAnchor] = useState(() => getMonthStart(new Date()))
  const [hoursOpen, setHoursOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [createDate, setCreateDate] = useState<Date | null>(null)
  const [createMinute, setCreateMinute] = useState<number | null>(null)
  const [demoOpen, setDemoOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState<TodaysClassSessionRow | null>(null)
  const [pendingChange, setPendingChange] = useState<PendingRecurringScheduleChange | null>(null)
  const [recurringDialogOpen, setRecurringDialogOpen] = useState(false)
  const [overridePrompt, setOverridePrompt] = useState<{
    message: string
    blockReason?: TeachingAvailabilityBlockReason
    change: PendingRecurringScheduleChange
    scope: RecurringChangeScope
  } | null>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const [focusedDay, setFocusedDay] = useState<Date | null>(null)
  const [railTimeZone, setRailTimeZone] = useState(DEFAULT_SCHEDULE_RAIL_TIME_ZONE)
  const [statusFilters, setStatusFilters] = useState(() => defaultScheduleStatusFilters())

  useEffect(() => {
    setRailTimeZone(readScheduleRailTimeZone())
  }, [])

  const handleRailTimeZoneChange = useCallback((timeZone: string) => {
    setRailTimeZone(timeZone)
    writeScheduleRailTimeZone(timeZone)
  }, [])

  const handleHighlightStudentChange = useCallback(
    (studentId: string | null) => {
      router.push(studentId ? buildScheduleStudentHref(studentId) : '/schedule')
    },
    [router],
  )

  const handleToggleStatusFilter = useCallback((key: ScheduleStatusFilterKey) => {
    setStatusFilters((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const announce = useCallback((message: string) => {
    setLiveMessage(message)
  }, [])

  const shortcutsEnabled =
    !createOpen && !demoOpen && !detailOpen && !hoursOpen && !recurringDialogOpen

  const config = useMemo(
    () => (scheduleReady ? getTeacherWeeklyScheduleConfig() : SCHEDULE_CONFIG_BEFORE_HYDRATION),
    [version, scheduleReady],
  )
  const students = useMemo(
    () => (scheduleReady ? getStudentsListView(undefined, { includeOnBreak: true }) : []),
    [version, scheduleReady],
  )
  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor])
  const weekEnd = weekDays[6] ?? weekAnchor
  const monthGridDays = useMemo(() => getMonthGridDays(monthAnchor), [monthAnchor])
  const monthGridEnd = monthGridDays[monthGridDays.length - 1] ?? monthAnchor

  const highlightStudent = useMemo(() => {
    if (!scheduleReady || !highlightStudentId) return null
    return (
      students.find((student) => student.id === highlightStudentId) ??
      getStudentProfileView(highlightStudentId)
    )
  }, [scheduleReady, highlightStudentId, students, version])

  const weekSessions = useMemo(() => {
    if (!scheduleReady) return []
    return getClassSessionsForDateRange(weekDays[0] ?? weekAnchor, weekEnd, {
      daysAhead: daysAheadToCover(weekEnd),
      includeClosedStatuses: true,
    })
  }, [scheduleReady, weekDays, weekAnchor, weekEnd, version])

  const monthSessions = useMemo(() => {
    if (!scheduleReady) return []
    const rangeStart = monthGridDays[0] ?? monthAnchor
    const rangeEnd = monthGridEnd
    return getClassSessionsForDateRange(rangeStart, rangeEnd, {
      daysAhead: daysAheadToCover(rangeEnd),
      includeClosedStatuses: true,
    })
  }, [scheduleReady, monthGridDays, monthAnchor, monthGridEnd, version])

  const sessions = viewMode === 'week' ? weekSessions : monthSessions
  const matchingStatusCount = useMemo(
    () => sessions.filter((row) => sessionMatchesStatusFilter(row.session.status, statusFilters)).length,
    [sessions, statusFilters],
  )
  const highlightStudentStats = useMemo(
    () => buildScheduleStudentPeriodStats(sessions, highlightStudentId),
    [sessions, highlightStudentId],
  )
  const periodOverviewStats = useMemo(() => buildSchedulePeriodStats(sessions), [sessions])
  const periodStudentCount = useMemo(() => countUniqueStudentsInSessions(sessions), [sessions])
  const highlightWeeklySlots = useMemo(() => {
    if (!scheduleReady || !highlightStudentId) return []
    return getWeeklySlotAssignments()
      .filter((slot) => slot.studentId === highlightStudentId)
      .slice()
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute)
      .map((slot) => ({
        id: slot.id,
        dayOfWeek: slot.dayOfWeek,
        startMinute: slot.startMinute,
        durationMinutes: slot.durationMinutes,
      }))
  }, [scheduleReady, highlightStudentId, version])
  const periodLabel =
    viewMode === 'week' ? formatWeekRangeLabel(weekAnchor) : formatMonthLabel(monthAnchor)
  const filterStudents = useMemo(
    () => students.map((row) => ({ id: row.id, name: row.name })),
    [students],
  )
  const rosterStudents = useMemo(
    () =>
      students.map((row) => ({
        id: row.id,
        name: row.name,
        avatarUrl: row.avatarUrl,
        isOnBreak: row.isOnBreak,
        nextClassLabel: row.nextClassLabel,
      })),
    [students],
  )
  const bookableStudents = useMemo(
    () => students.filter((row) => !row.isOnBreak),
    [students],
  )

  useEffect(() => {
    if (!selectedEvent) return
    const next = sessions.find((row) => row.session.id === selectedEvent.session.id)
    if (!next) {
      setDetailOpen(false)
      setSelectedEvent(null)
      return
    }
    if (
      next.session.status !== selectedEvent.session.status ||
      next.session.updatedAt !== selectedEvent.session.updatedAt
    ) {
      setSelectedEvent(next)
    }
  }, [sessions, selectedEvent])

  function refresh() {
    setVersion((v) => v + 1)
  }

  useEffect(() => {
    let cancelled = false
    void Promise.all([ensureStudentRecordsHydrated(), hydrateWeeklyScheduleFromDisk()]).then(() => {
      if (cancelled) return
      setScheduleReady(true)
      setVersion((v) => v + 1)
    })
    const bump = () => refresh()
    window.addEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, bump)
    window.addEventListener('focus', bump)
    return () => {
      cancelled = true
      window.removeEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, bump)
      window.removeEventListener('focus', bump)
    }
  }, [])

  function saveConfig(next: Partial<TeacherWeeklyScheduleConfig>) {
    saveTeacherWeeklyScheduleConfig({
      workingDays: next.workingDays ?? config.workingDays,
      startMinute: next.startMinute ?? config.startMinute,
      endMinute: next.endMinute ?? config.endMinute,
      slotMinutes: 30,
    })
    refresh()
  }

  function handleMonthDayZoom(date: Date) {
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    setWeekAnchor(getWeekStart(day))
    setFocusedDay(day)
    setViewMode('week')
    const label = day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    announce(`Showing week view for ${label}.`)
  }

  function handleEmptyClick(date: Date, startMinute: number) {
    setFocusedDay(null)
    setCreateDate(date)
    setCreateMinute(startMinute)
    setCreateOpen(true)
  }

  function handleEventClick(row: TodaysClassSessionRow) {
    setFocusedDay(null)
    setSelectedEvent(row)
    setDetailOpen(true)
  }

  function handleClearUpcomingForHighlight() {
    if (!highlightStudentId || !highlightStudent) return
    if (
      !window.confirm(
        `Clear ${highlightStudent.name} from the calendar? This removes their weekly times and cancels upcoming/live classes so they do not regenerate. Completed history stays.`,
      )
    ) {
      return
    }
    const result = removeStudentFromCalendar(highlightStudentId)
    if (!result.ok) {
      toast.error(result.error)
      announce(result.error)
      return
    }
    toast.success(
      `Cleared ${highlightStudent.name} · removed ${result.removedSlots} weekly time${result.removedSlots === 1 ? '' : 's'}, cancelled ${result.cancelledSessions} class${result.cancelledSessions === 1 ? '' : 'es'}`,
    )
    announce(`Cleared ${highlightStudent.name} from the calendar.`)
    refresh()
  }

  function handlePutHighlightOnBreak() {
    if (!highlightStudentId || !highlightStudent) return
    if (
      !window.confirm(
        `Put ${highlightStudent.name} on break? They leave the active roster, weekly times are freed, and upcoming classes are cancelled.`,
      )
    ) {
      return
    }
    const result = putStudentOnBreak(highlightStudentId)
    if (!result.ok) {
      toast.error(result.error)
      announce(result.error)
      return
    }
    toast.success(`${highlightStudent.name} is on break`)
    announce(`${highlightStudent.name} is on break.`)
    router.push('/schedule')
    refresh()
  }

  function handleMoveHighlightToFormer() {
    if (!highlightStudentId || !highlightStudent) return
    if (
      !window.confirm(
        `Move ${highlightStudent.name} to former? They leave the schedule and everyday lists. History stays under Former.`,
      )
    ) {
      return
    }
    const result = markStudentFormer(highlightStudentId)
    if (!result.ok) {
      toast.error(result.error)
      announce(result.error)
      return
    }
    toast.success(`${highlightStudent.name} is former`)
    announce(`${highlightStudent.name} is former.`)
    router.push('/schedule')
    refresh()
  }

  const commitRecurringChange = useCallback(
    (
      change: PendingRecurringScheduleChange,
      scope: RecurringChangeScope,
      allowOutsideTeachingAvailability = false,
    ) => {
      const result = applyRecurringScheduleChange(change, scope, {
        allowOutsideTeachingAvailability,
      })
      if (!result.ok) {
        if (!allowOutsideTeachingAvailability && isTeachingAvailabilityOverrideError(result)) {
          setOverridePrompt({
            message: result.error,
            blockReason: result.blockReason,
            change,
            scope,
          })
          return
        }
        toast.error(result.error)
        announce(result.error)
        return
      }
      setOverridePrompt(null)
      const message = scope === 'occurrence' ? 'This class was updated' : 'Weekly time updated'
      toast.success(message)
      announce(message)
      setRecurringDialogOpen(false)
      setPendingChange(null)
      refresh()
    },
    [announce],
  )

  const handlePendingRecurringChange = useCallback((change: PendingRecurringScheduleChange) => {
    const session = getStudentClassSessionById(change.studentId, change.sessionId)
    if (session && !shouldOfferRecurringSeriesChoice(session)) {
      commitRecurringChange(change, 'occurrence', false)
      return
    }

    setPendingChange(change)
    setRecurringDialogOpen(true)
    announce('Choose whether to update only this class or every week.')
  }, [announce, commitRecurringChange])

  const handleViewModeChange = useCallback((mode: ScheduleViewMode) => {
    if (mode === viewMode) return
    if (mode === 'month') {
      setMonthAnchor(getMonthStart(weekAnchor))
      setFocusedDay(null)
    } else {
      setWeekAnchor(getWeekStart(monthAnchor))
    }
    setViewMode(mode)
  }, [viewMode, weekAnchor, monthAnchor])

  const handleToday = useCallback(() => {
    const today = new Date()
    setFocusedDay(null)
    if (viewMode === 'week') {
      setWeekAnchor(getWeekStart(today))
    } else {
      setMonthAnchor(getMonthStart(today))
    }
  }, [viewMode])

  const handlePrev = useCallback(() => {
    setFocusedDay(null)
    if (viewMode === 'week') {
      setWeekAnchor((prev) => addWeeks(prev, -1))
    } else {
      setMonthAnchor((prev) => addMonths(prev, -1))
    }
  }, [viewMode])

  const handleNext = useCallback(() => {
    setFocusedDay(null)
    if (viewMode === 'week') {
      setWeekAnchor((prev) => addWeeks(prev, 1))
    } else {
      setMonthAnchor((prev) => addMonths(prev, 1))
    }
  }, [viewMode])

  useScheduleKeyboardShortcuts({
    enabled: shortcutsEnabled,
    viewMode,
    onToday: handleToday,
    onPrev: handlePrev,
    onNext: handleNext,
    onViewModeChange: handleViewModeChange,
  })

  function handleRecurringChoice(scope: RecurringChangeScope) {
    if (!pendingChange) return
    commitRecurringChange(pendingChange, scope, false)
  }

  function handleClearWeek() {
    const weekStart = weekDays[0] ?? weekAnchor
    const weekEndDay = weekDays[6] ?? weekAnchor
    if (
      !window.confirm(
        'Cancel all planned/prepared classes in this week? Weekly times stay; you can remove those from a class card.',
      )
    ) {
      return
    }
    const result = clearScheduledClassesInDateRange(weekStart, weekEndDay)
    if (result.cancelledCount === 0) {
      toast.message('Nothing to clear in this week.')
      announce('Nothing to clear in this week.')
    } else {
      toast.success(
        result.cancelledCount === 1
          ? 'Cancelled 1 class this week'
          : `Cancelled ${result.cancelledCount} classes this week`,
      )
      announce(`Cancelled ${result.cancelledCount} classes.`)
    }
    refresh()
  }

  function handleResetCalendar() {
    if (
      !window.confirm(
        'Reset the whole calendar? This removes every weekly time and cancels all upcoming/live classes. Students and completed class history stay. You cannot undo this.',
      )
    ) {
      return
    }
    if (
      !window.confirm(
        'Really reset? The schedule grid will be empty so you can book classes again from scratch.',
      )
    ) {
      return
    }
    const result = resetTeacherCalendar()
    if (result.removedSlots === 0 && result.cancelledSessions === 0) {
      toast.message('Calendar was already empty.')
      announce('Calendar was already empty.')
    } else {
      toast.success(
        `Calendar reset · removed ${result.removedSlots} weekly time${result.removedSlots === 1 ? '' : 's'}, cancelled ${result.cancelledSessions} class${result.cancelledSessions === 1 ? '' : 'es'}`,
      )
      announce('Calendar reset.')
    }
    refresh()
  }

  return (
    <div className="space-y-4">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </div>
      <ScheduleWeekHeader
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        periodLabel={periodLabel}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        onOpenHours={() => setHoursOpen(true)}
        onClearWeek={handleClearWeek}
        onResetCalendar={handleResetCalendar}
        onOpenDemo={() => setDemoOpen(true)}
        highlightStudentId={highlightStudentId}
        highlightStudentName={highlightStudent?.name ?? null}
        students={filterStudents}
        onHighlightStudentChange={handleHighlightStudentChange}
        statusFilters={statusFilters}
        onToggleStatusFilter={handleToggleStatusFilter}
        railTimeZone={railTimeZone}
        onRailTimeZoneChange={handleRailTimeZoneChange}
      />

      {!scheduleReady ? (
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          Loading schedule…
        </p>
      ) : (
        <>
          <ScheduleStudentCardRail
            students={rosterStudents}
            selectedStudentId={highlightStudentId}
            onSelectStudent={handleHighlightStudentChange}
          />

          {sessions.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {viewMode === 'week'
                ? 'No classes this week. Tap an empty time to add one.'
                : 'No classes this month. Open a week to add times.'}
            </p>
          ) : statusFilters.size === 0 || matchingStatusCount === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {statusFilters.size === 0
                ? 'No status filters selected — all classes are dimmed. Turn a status back on to focus.'
                : 'No classes match the current status filters — others stay dimmed on the calendar.'}
            </p>
          ) : null}

          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <div
              key={viewMode}
              className="min-w-0 flex-1 animate-in fade-in duration-200 motion-reduce:animate-none"
            >
              {viewMode === 'week' ? (
                <ScheduleTimeGrid
                  weekDays={weekDays}
                  config={config}
                  sessions={sessions}
                  focusedDay={focusedDay}
                  onClearFocusedDay={() => setFocusedDay(null)}
                  onEmptyClick={handleEmptyClick}
                  onEventClick={handleEventClick}
                  onPendingRecurringChange={handlePendingRecurringChange}
                  onAnnounce={announce}
                  highlightStudentId={highlightStudentId}
                  statusFilters={statusFilters}
                  railTimeZone={railTimeZone}
                />
              ) : (
                <ScheduleMonthGrid
                  monthAnchor={monthAnchor}
                  sessions={sessions}
                  onDayZoom={handleMonthDayZoom}
                  onEventClick={handleEventClick}
                  highlightStudentId={highlightStudentId}
                  statusFilters={statusFilters}
                  workingDays={config.workingDays}
                />
              )}
            </div>

            <aside className="w-full shrink-0 lg:w-[24rem]">
              {highlightStudentId && highlightStudent ? (
                <ScheduleStudentFocusStrip
                  key={highlightStudentId}
                  studentId={highlightStudentId}
                  studentName={highlightStudent.name}
                  avatarUrl={highlightStudent.avatarUrl}
                  timeZone={highlightStudent.timeZone}
                  weeklySlots={highlightWeeklySlots}
                  scheduleConfig={config}
                  isOnBreak={highlightStudent.isOnBreak}
                  viewMode={viewMode}
                  stats={highlightStudentStats}
                  onEventClick={handleEventClick}
                  onClearFromCalendar={handleClearUpcomingForHighlight}
                  onPutOnBreak={handlePutHighlightOnBreak}
                  onMoveToFormer={handleMoveHighlightToFormer}
                  onWeeklyChanged={refresh}
                />
              ) : (
                <SchedulePeriodOverview
                  viewMode={viewMode}
                  periodLabel={periodLabel}
                  stats={periodOverviewStats}
                  studentCount={periodStudentCount}
                />
              )}
            </aside>
          </div>
        </>
      )}

      <TeachingHoursSheet
        open={hoursOpen}
        onOpenChange={setHoursOpen}
        config={config}
        onSave={saveConfig}
      />

      <CreateSlotDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        date={createDate}
        startMinute={createMinute}
        config={config}
        students={bookableStudents}
        defaultStudentId={highlightStudentId ?? ''}
        onSaved={refresh}
      />

      <DemoClassDialog
        open={demoOpen}
        onOpenChange={setDemoOpen}
        date={createDate ?? weekDays[0] ?? weekAnchor}
        startMinute={createMinute}
        config={config}
        onSaved={refresh}
      />

      <EventDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        eventRow={selectedEvent}
        config={config}
        students={bookableStudents}
        onChanged={refresh}
        onPendingRecurringChange={handlePendingRecurringChange}
      />

      <RecurringChangeDialog
        open={recurringDialogOpen}
        onOpenChange={(open) => {
          setRecurringDialogOpen(open)
          if (!open) setPendingChange(null)
        }}
        change={pendingChange}
        onChoose={handleRecurringChoice}
      />

      <OutsideTeachingAvailabilityDialog
        open={Boolean(overridePrompt)}
        onOpenChange={(next) => {
          if (!next) setOverridePrompt(null)
        }}
        message={overridePrompt?.message ?? ''}
        blockReason={overridePrompt?.blockReason}
        confirmLabel="Save anyway"
        onConfirm={() => {
          if (!overridePrompt) return
          commitRecurringChange(overridePrompt.change, overridePrompt.scope, true)
        }}
      />
    </div>
  )
}
