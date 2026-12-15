'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { MoveClassDialog } from '@/components/schedule/move-class-dialog'
import {
  teacherFocusRingClass,
  teacherGhostBtnClass,
  teacherPrimaryBtnClass,
  teacherQuietBtnClass,
  teacherStatusChipClass,
  teacherStatusChipToneClass,
} from '@/components/teacher-chrome'
import { ensureStudentRecordsHydrated } from '@/lib/local-data/student-records-client'
import { daysAheadToCover, getMonthStart } from '@/lib/schedule/month-view-layout'
import {
  addWeeks,
  getWeekDays,
  getWeekStart,
  isSameLocalDay,
} from '@/lib/schedule/week-view-layout'
import { canMoveClassSessionStatus } from '@/lib/schedule/move-class-targets'
import { fmtScheduleMinute } from '@/lib/schedule/schedule-time-labels'
import { formatDualClassTime } from '@/lib/schedule/zoned-time'
import {
  canOpenClassPrep,
  classEntryActionLabel,
  formatClassCountdown,
  resolveClassEntryAction,
  resolveTodayClassTeachingState,
  todayClassStateLabel,
} from '@/lib/students/class-schedule-lifecycle'
import { computeClassEffectiveEndMs } from '@/lib/students/class-session-timer'
import { clearMapBookOverlayOpenSession } from '@/lib/students/map-book-overlay-session'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import {
  buildPrepareLessonMapHref,
  cancelClassOccurrence,
  eraseClassOccurrence,
  getClassSessionsForDateRange,
  getDashboardDaySessions,
  getDashboardOffDayLeftovers,
  getLocalDayBoundsMs,
  markMissedClassTaughtAnyway,
  startStudentClassSession,
  STUDENT_LOCAL_DATA_CHANGED_EVENT,
  type DashboardDaySessionRow,
  type DashboardOffDayLeftover,
} from '@/lib/students/selectors'
import { cn } from '@/lib/utils'

function rowKey(row: Pick<DashboardDaySessionRow, 'studentId' | 'session'>): string {
  return `${row.studentId}:${row.session.id}`
}

type StatsRange = 'week' | 'month'

type PeriodStats = {
  classes: number
  remaining: number
  completed: number
  cancelled: number
  missed: number
}

const EMPTY_PERIOD_STATS: PeriodStats = {
  classes: 0,
  remaining: 0,
  completed: 0,
  cancelled: 0,
  missed: 0,
}

function daysInLocalMonth(monthStart: Date): Date[] {
  const year = monthStart.getFullYear()
  const month = monthStart.getMonth()
  const lastDay = new Date(year, month + 1, 0).getDate()
  const days: Date[] = []
  for (let day = 1; day <= lastDay; day += 1) {
    days.push(new Date(year, month, day))
  }
  return days
}

function localDayCacheKey(day: Date): string {
  return `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
}

function tallyPeriodStats(
  days: Date[],
  sessionsByDay: Map<string, DashboardDaySessionRow[]>,
): PeriodStats {
  const stats: PeriodStats = { ...EMPTY_PERIOD_STATS }
  for (const day of days) {
    const rows = sessionsByDay.get(localDayCacheKey(day)) ?? []
    for (const row of rows) {
      const status = row.session.status
      if (status === 'cancelled') {
        stats.cancelled += 1
        continue
      }
      stats.classes += 1
      if (status === 'completed') stats.completed += 1
      else if (status === 'missed') stats.missed += 1
      else if (status === 'planned' || status === 'prepared' || status === 'in_progress') {
        stats.remaining += 1
      }
    }
  }
  return stats
}

function startOfLocalDay(day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate())
}

function formatDayTitle(day: Date): string {
  return day.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })
}

function formatClock(d: Date): string {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

function formatWhenLabel(
  session: DashboardDaySessionRow['session'],
  nowMs: number,
  studentTimeZone?: string,
): string {
  const scheduled = new Date(session.scheduledFor)
  if (!Number.isFinite(scheduled.getTime())) return session.scheduledFor
  const displayTime = formatClock(scheduled)
  const today = getLocalDayBoundsMs(new Date(nowMs))
  const yesterday = getLocalDayBoundsMs(new Date(nowMs - 86_400_000))
  const tomorrow = getLocalDayBoundsMs(new Date(nowMs + 86_400_000))
  const ms = scheduled.getTime()
  let primary: string
  if (ms >= today.startMs && ms < today.endMs) primary = `Today · ${displayTime}`
  else if (ms >= yesterday.startMs && ms < yesterday.endMs) primary = `Yesterday · ${displayTime}`
  else if (ms >= tomorrow.startMs && ms < tomorrow.endMs) primary = `Tomorrow · ${displayTime}`
  else {
    const dayLabel = scheduled.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    })
    primary = `${dayLabel} · ${displayTime}`
  }
  if (!studentTimeZone) return primary
  const dual = formatDualClassTime(session.scheduledFor, studentTimeZone)
  if (!dual?.secondary) return primary
  return `${primary} · ${dual.secondary}`
}

function placeLine(row: DashboardDaySessionRow): string {
  const section = row.session.selectedSection?.title?.trim()
  if (section) return section
  return row.session.title?.trim() || 'Class'
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function sessionStartMs(session: DashboardDaySessionRow['session']): number {
  const t = new Date(session.scheduledFor).getTime()
  return Number.isFinite(t) ? t : 0
}

function sessionEndMs(session: DashboardDaySessionRow['session']): number {
  return (
    computeClassEffectiveEndMs(
      session.scheduledFor,
      session.durationMin,
      session.extendedMinutesTotal ?? 0,
    ) ?? sessionStartMs(session) + session.durationMin * 60_000
  )
}

function StudentFace({
  studentId,
  name,
  avatarUrl,
}: {
  studentId: string
  name: string
  avatarUrl?: string
}) {
  const [failed, setFailed] = useState(false)
  const src = resolveStudentAvatarUrl(studentId, avatarUrl)
  return (
    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[var(--surface-3)] ring-2 ring-[var(--surface-2)]">
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <div className="chrome-avatar flex h-full w-full items-center justify-center text-[11px]" aria-hidden>
          {initialsFromName(name)}
        </div>
      )}
    </div>
  )
}

function StatusChip({
  label,
  tone,
}: {
  label: string
  tone: 'live' | 'soon' | 'missed' | 'done' | 'quiet'
}) {
  const toneClass =
    tone === 'live'
      ? teacherStatusChipToneClass.live
      : tone === 'soon'
        ? teacherStatusChipToneClass.info
        : tone === 'missed'
          ? teacherStatusChipToneClass.bad
          : tone === 'done'
            ? teacherStatusChipToneClass.ok
            : teacherStatusChipToneClass.quiet

  return <span className={cn(teacherStatusChipClass, toneClass)}>{label}</span>
}

function statusChipTone(
  state: ReturnType<typeof resolveTodayClassTeachingState>,
): 'live' | 'soon' | 'missed' | 'done' | 'quiet' {
  if (state === 'live' || state === 'grace' || state === 'ending') return 'live'
  if (state === 'starting') return 'soon'
  if (state === 'missed') return 'missed'
  if (state === 'done') return 'done'
  return 'quiet'
}

const LEFTOVER_PREVIEW = 3
const TIMELINE_GRID = 'grid-cols-[4.25rem_0.75rem_minmax(0,1fr)]'
/** Label + gap-x-3 + half spine — keeps the continuous line centered on nodes. */
const TIMELINE_SPINE_LEFT = 'calc(4.25rem + 0.75rem + 0.375rem - 0.5px)'

type AgendaItem =
  | { kind: 'now'; id: string }
  | { kind: 'class'; id: string; row: DashboardDaySessionRow }

function formatMsAsScheduleTime(ms: number): string {
  const d = new Date(ms)
  if (!Number.isFinite(d.getTime())) return '—'
  return fmtScheduleMinute(d.getHours() * 60 + d.getMinutes())
}

function timelineMinHeight(minutes: number): number {
  return Math.max(52, Math.min(160, Math.round(minutes * 1.15)))
}

function buildAgendaItems(
  rows: DashboardDaySessionRow[],
  nowMs: number,
  viewingToday: boolean,
): AgendaItem[] {
  const sorted = [...rows].sort((a, b) => sessionStartMs(a.session) - sessionStartMs(b.session))
  const items: AgendaItem[] = []
  let prevEnd = 0
  let nowPlaced = false

  for (let i = 0; i < sorted.length; i += 1) {
    const row = sorted[i]!
    const start = sessionStartMs(row.session)
    const end = sessionEndMs(row.session)

    if (viewingToday && !nowPlaced && nowMs < start) {
      if (i === 0 || nowMs >= prevEnd) {
        items.push({ kind: 'now', id: 'now' })
        nowPlaced = true
      }
    }

    items.push({ kind: 'class', id: rowKey(row), row })
    prevEnd = Math.max(prevEnd, end)

    if (viewingToday && !nowPlaced && nowMs >= start && nowMs < end) {
      // Now is inside this class — mark after the row via a trailing flag on next iteration; skip
      nowPlaced = true
    }
  }

  if (viewingToday && !nowPlaced && sorted.length > 0) {
    const lastEnd = sessionEndMs(sorted[sorted.length - 1]!.session)
    if (nowMs >= lastEnd) items.push({ kind: 'now', id: 'now' })
  }

  return items
}

function TimelineRow({
  label,
  node,
  children,
  minHeight,
  className,
}: {
  label: ReactNode
  node: 'filled' | 'hollow' | 'now'
  children: ReactNode
  minHeight?: number
  className?: string
}) {
  return (
    <div
      className={cn('grid items-start gap-x-3', TIMELINE_GRID, className)}
      style={minHeight != null ? { minHeight } : undefined}
    >
      <div className="pt-3.5 text-right text-[11px] font-medium tabular-nums leading-none text-muted-foreground">
        {label}
      </div>
      <div className="relative flex justify-center pt-[0.85rem]">
        <span
          className={cn(
            'relative z-[1] h-2.5 w-2.5 shrink-0 rounded-full',
            node === 'filled' && 'bg-[var(--brand-green)]',
            node === 'hollow' && 'border border-[var(--border)] bg-[var(--card)]',
            node === 'now' && 'bg-[var(--brand-red)] ring-2 ring-[color-mix(in_srgb,var(--brand-red)_25%,transparent)]',
          )}
          aria-hidden
        />
      </div>
      <div className="min-w-0 pb-3">{children}</div>
    </div>
  )
}

function TimelineSpine({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute bottom-3 top-4 w-px bg-[var(--border)]', className)}
      style={{ left: TIMELINE_SPINE_LEFT }}
    />
  )
}

export function DashboardOverview() {
  const router = useRouter()
  const [selectedDay, setSelectedDay] = useState(() => startOfLocalDay(new Date()))
  const [dayRows, setDayRows] = useState<DashboardDaySessionRow[]>([])
  const [weekSummaries, setWeekSummaries] = useState<
    Array<{ day: Date; count: number; hasMissed: boolean }>
  >([])
  const [weekStats, setWeekStats] = useState<PeriodStats>(EMPTY_PERIOD_STATS)
  const [monthStats, setMonthStats] = useState<PeriodStats>(EMPTY_PERIOD_STATS)
  const [statsRange, setStatsRange] = useState<StatsRange>('week')
  const [leftovers, setLeftovers] = useState<DashboardOffDayLeftover[]>([])
  const [nextAfterEmpty, setNextAfterEmpty] = useState<DashboardDaySessionRow | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [startBusyId, setStartBusyId] = useState<string | null>(null)
  const [taughtBusyId, setTaughtBusyId] = useState<string | null>(null)
  const [actionBusyId, setActionBusyId] = useState<string | null>(null)
  const [moveRow, setMoveRow] = useState<DashboardDaySessionRow | null>(null)
  const [leftoversExpanded, setLeftoversExpanded] = useState(false)

  const weekStart = useMemo(() => getWeekStart(selectedDay), [selectedDay])
  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart])
  const monthStart = useMemo(() => getMonthStart(selectedDay), [selectedDay])
  const monthDays = useMemo(() => daysInLocalMonth(monthStart), [monthStart])
  const viewingToday = isSameLocalDay(selectedDay, new Date(nowMs))
  const periodStats = statsRange === 'week' ? weekStats : monthStats

  const refreshBoard = useCallback(() => {
    const nextNow = Date.now()
    setNowMs(nextNow)
    const rows = getDashboardDaySessions(selectedDay)
    setDayRows(rows)
    setLeftovers(getDashboardOffDayLeftovers(selectedDay, nextNow))

    const sessionsByDay = new Map<string, DashboardDaySessionRow[]>()
    for (const day of [...weekDays, ...monthDays]) {
      const key = localDayCacheKey(day)
      if (sessionsByDay.has(key)) continue
      sessionsByDay.set(key, getDashboardDaySessions(day))
    }

    const summaries: Array<{ day: Date; count: number; hasMissed: boolean }> = []
    for (const day of weekDays) {
      const daySessions = sessionsByDay.get(localDayCacheKey(day)) ?? []
      summaries.push({
        day,
        count: daySessions.filter((r) => r.session.status !== 'cancelled').length,
        hasMissed: daySessions.some((r) => r.session.status === 'missed'),
      })
    }

    setWeekSummaries(summaries)
    setWeekStats(tallyPeriodStats(weekDays, sessionsByDay))
    setMonthStats(tallyPeriodStats(monthDays, sessionsByDay))

    if (rows.length === 0) {
      const rangeEnd = new Date(selectedDay)
      rangeEnd.setDate(rangeEnd.getDate() + 14)
      const upcoming = getClassSessionsForDateRange(selectedDay, rangeEnd, {
        daysAhead: daysAheadToCover(rangeEnd),
      }).filter((row) => {
        const s = row.session.status
        if (s !== 'planned' && s !== 'prepared') return false
        const t = new Date(row.session.scheduledFor).getTime()
        const { endMs } = getLocalDayBoundsMs(selectedDay)
        return Number.isFinite(t) && t >= endMs
      })
      setNextAfterEmpty(upcoming[0] ?? null)
    } else {
      setNextAfterEmpty(null)
    }
  }, [selectedDay, weekDays, monthDays])

  const needsFastTick = useMemo(
    () =>
      dayRows.some((row) => {
        const state = resolveTodayClassTeachingState(row.session, nowMs)
        return state === 'live' || state === 'grace' || state === 'ending' || state === 'starting'
      }),
    [dayRows, nowMs],
  )

  useEffect(() => {
    let cancelled = false
    void ensureStudentRecordsHydrated().then(() => {
      if (!cancelled) refreshBoard()
    })
    refreshBoard()
    const id = window.setInterval(refreshBoard, needsFastTick ? 15_000 : 60_000)
    const onChanged = () => refreshBoard()
    window.addEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChanged)
    return () => {
      cancelled = true
      window.clearInterval(id)
      window.removeEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChanged)
    }
  }, [refreshBoard, needsFastTick])

  const agenda = useMemo(
    () => buildAgendaItems(dayRows, nowMs, viewingToday),
    [dayRows, nowMs, viewingToday],
  )

  async function handleStartClass(row: DashboardDaySessionRow) {
    const { studentId, session } = row
    if (session.status === 'completed' || session.status === 'cancelled' || session.status === 'missed') {
      toast.error(
        session.status === 'missed'
          ? 'This class was a no show. Reschedule, mark taught, cancel, or delete.'
          : 'This class is already finished.',
      )
      refreshBoard()
      return
    }
    setStartBusyId(session.id)
    try {
      await ensureStudentRecordsHydrated()
      if (session.status !== 'in_progress') {
        const started = startStudentClassSession(studentId, session.id)
        if (!started.ok) {
          toast.error(started.error)
          return
        }
        refreshBoard()
      }
      clearMapBookOverlayOpenSession(studentId)
      router.push(buildPrepareLessonMapHref(studentId, session.id))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start class.')
    } finally {
      setStartBusyId(null)
    }
  }

  async function handleMarkTaught(row: DashboardDaySessionRow) {
    setTaughtBusyId(row.session.id)
    try {
      await ensureStudentRecordsHydrated()
      const result = markMissedClassTaughtAnyway(row.studentId, row.session.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success('Marked as taught')
      refreshBoard()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update class.')
    } finally {
      setTaughtBusyId(null)
    }
  }

  async function handleCancelNoShow(row: DashboardDaySessionRow) {
    const ok = window.confirm(
      `Cancel this class for ${row.studentName}? It won’t happen. Prep and board stay; this slot won’t count as taught.`,
    )
    if (!ok) return
    setActionBusyId(row.session.id)
    try {
      await ensureStudentRecordsHydrated()
      const result = cancelClassOccurrence(row.studentId, row.session.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success('Class cancelled')
      refreshBoard()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel class.')
    } finally {
      setActionBusyId(null)
    }
  }

  async function handleDeleteNoShow(row: DashboardDaySessionRow) {
    const ok = window.confirm(
      `Delete this class for ${row.studentName}? It will be removed permanently.`,
    )
    if (!ok) return
    setActionBusyId(row.session.id)
    try {
      await ensureStudentRecordsHydrated()
      const result = eraseClassOccurrence(row.studentId, row.session.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success('Class deleted')
      refreshBoard()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete class.')
    } finally {
      setActionBusyId(null)
    }
  }

  function goToday() {
    setSelectedDay(startOfLocalDay(new Date()))
  }

  function shiftWeek(delta: number) {
    setSelectedDay(startOfLocalDay(addWeeks(selectedDay, delta)))
  }

  function selectDay(day: Date) {
    setSelectedDay(startOfLocalDay(day))
  }

  function renderNoShowActions(row: DashboardDaySessionRow) {
    const busy = taughtBusyId === row.session.id || actionBusyId === row.session.id
    return (
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        <Button
          type="button"
          className={teacherPrimaryBtnClass}
          disabled={busy}
          onClick={() => setMoveRow(row)}
        >
          Reschedule
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={teacherGhostBtnClass}
          disabled={busy}
          onClick={() => void handleMarkTaught(row)}
        >
          {taughtBusyId === row.session.id ? '…' : 'Mark taught'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={teacherGhostBtnClass}
          disabled={busy}
          onClick={() => void handleCancelNoShow(row)}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={cn(teacherGhostBtnClass, 'text-[var(--brand-red)]')}
          disabled={busy}
          onClick={() => void handleDeleteNoShow(row)}
        >
          Delete
        </Button>
      </div>
    )
  }

  function renderRowActions(row: DashboardDaySessionRow) {
    const state = resolveTodayClassTeachingState(row.session, nowMs)
    const entry = resolveClassEntryAction(row.session, nowMs)
    const canMove = canMoveClassSessionStatus(row.session.status)

    if (state === 'missed' || entry === 'reschedule') {
      return renderNoShowActions(row)
    }

    if (state === 'done' || state === 'cancelled' || entry === 'none') {
      return null
    }

    if (entry === 'enter' || entry === 'continue') {
      const showPrepare = canOpenClassPrep(row.session)
      return (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {canMove ? (
            <Button type="button" variant="ghost" className={teacherGhostBtnClass} onClick={() => setMoveRow(row)}>
              Move
            </Button>
          ) : null}
          {showPrepare ? (
            <Button asChild className={teacherQuietBtnClass}>
              <Link href={buildPrepareLessonMapHref(row.studentId, row.session.id)}>Prepare</Link>
            </Button>
          ) : null}
          <Button
            type="button"
            className={cn(
              teacherPrimaryBtnClass,
              'bg-[var(--brand-green)] text-white hover:bg-[var(--brand-green-bright)]',
            )}
            disabled={startBusyId === row.session.id}
            onClick={() => void handleStartClass(row)}
          >
            {startBusyId === row.session.id ? (
              '…'
            ) : (
              <>
                <Play className="h-3.5 w-3.5" strokeWidth={2.25} />
                {classEntryActionLabel(entry)}
              </>
            )}
          </Button>
        </div>
      )
    }

    return (
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        {canMove ? (
          <Button type="button" variant="ghost" className={teacherGhostBtnClass} onClick={() => setMoveRow(row)}>
            Move
          </Button>
        ) : null}
        <Button asChild className={teacherQuietBtnClass}>
          <Link href={buildPrepareLessonMapHref(row.studentId, row.session.id)}>Prepare</Link>
        </Button>
      </div>
    )
  }

  function renderClassRow(row: DashboardDaySessionRow) {
    const state = resolveTodayClassTeachingState(row.session, nowMs)
    const start = new Date(row.session.scheduledFor)
    const startLabel = Number.isFinite(start.getTime())
      ? fmtScheduleMinute(start.getHours() * 60 + start.getMinutes())
      : '—'
    const countdown = formatClassCountdown(row.session.scheduledFor, nowMs)
    const status = todayClassStateLabel(state)
    const isCancelled = state === 'cancelled'
    const chipTone = statusChipTone(state)
    const place = placeLine(row)

    return (
      <article
        className={cn(
          'rounded-md border border-[var(--border)] bg-[var(--surface-2)]',
          isCancelled && 'opacity-55',
        )}
      >
        <div className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <StudentFace studentId={row.studentId} name={row.studentName} avatarUrl={row.avatarUrl} />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Link
                  href={`/students/${row.studentId}`}
                  className={cn(
                    'truncate text-[15px] font-semibold tracking-tight text-foreground hover:underline',
                    isCancelled && 'line-through decoration-foreground/30',
                  )}
                >
                  {row.studentName}
                </Link>
                <StatusChip label={status} tone={chipTone} />
              </div>
              <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                <span className="font-medium tabular-nums text-foreground/80">{startLabel}</span>
                <span className="text-muted-foreground/80"> · {row.session.durationMin}m</span>
                {` · ${place}`}
                {countdown ? ` · ${countdown}` : ''}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 justify-end sm:pl-2">{renderRowActions(row)}</div>
        </div>
      </article>
    )
  }

  function renderLeftoverCard(item: DashboardOffDayLeftover) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <StudentFace studentId={item.studentId} name={item.studentName} avatarUrl={item.avatarUrl} />
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p className="truncate text-[15px] font-semibold tracking-tight text-foreground">{item.studentName}</p>
              <StatusChip label="No show" tone="missed" />
            </div>
            <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
              {formatWhenLabel(item.session, nowMs, item.studentTimeZone)}
              {item.session.title ? ` · ${item.session.title}` : ''}
            </p>
          </div>
        </div>
        {renderNoShowActions(item)}
      </div>
    )
  }

  const visibleLeftovers = leftoversExpanded ? leftovers : leftovers.slice(0, LEFTOVER_PREVIEW)
  const showDayTimeline = dayRows.length > 0
  const showHistoryTimeline = leftovers.length > 0
  const showCombinedTimeline = showHistoryTimeline || showDayTimeline

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={goToday}
            data-active={viewingToday}
            className="chrome-nav-pill px-2.5 py-1 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
          >
            Today
          </button>
          <div className="flex items-center">
            <button
              type="button"
              className={cn('chrome-icon-btn h-7 w-7', teacherFocusRingClass)}
              aria-label="Previous week"
              onClick={() => shiftWeek(-1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            </button>
            <button
              type="button"
              className={cn('chrome-icon-btn h-7 w-7', teacherFocusRingClass)}
              aria-label="Next week"
              onClick={() => shiftWeek(1)}
            >
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            </button>
          </div>
          <div className="min-w-0 pl-0.5">
            <h1 className="truncate text-[22px] font-semibold tracking-tight text-foreground sm:text-[28px]">
              {formatDayTitle(selectedDay)}
            </h1>
          </div>
        </div>
        <Link
          href="/schedule"
          className="chrome-nav-pill px-2.5 py-1 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
        >
          Full schedule
        </Link>
      </div>

      {/* Horizontal week date strip — selected circle + event dots (common calendar-strip pattern). */}
      <div
        role="listbox"
        aria-label="Week"
        className="flex w-full items-stretch justify-between gap-0.5 sm:gap-1"
      >
        {weekSummaries.map(({ day, count, hasMissed }) => {
          const isSelected = isSameLocalDay(day, selectedDay)
          const isToday = isSameLocalDay(day, new Date(nowMs))
          const weekday = day.toLocaleDateString('en-US', { weekday: 'short' })
          const weekdayFull = day.toLocaleDateString('en-US', { weekday: 'long' })
          const eventDots = Math.min(count, 3)
          return (
            <button
              key={day.toISOString()}
              type="button"
              role="option"
              aria-selected={isSelected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={`${weekdayFull} ${day.getDate()}${count > 0 ? `, ${count} ${count === 1 ? 'class' : 'classes'}` : ''}${hasMissed ? ', has no-show class' : ''}`}
              onClick={() => selectDay(day)}
              className={cn(
                'group flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-0.5 py-1.5 text-center chrome-motion',
                teacherFocusRingClass,
                !isSelected && 'hover:bg-[var(--chrome-pill-hover)]',
              )}
            >
              <span
                className={cn(
                  'text-[10px] font-medium uppercase leading-none tracking-wide',
                  isSelected ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {weekday}
              </span>
              <span
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full text-[14px] font-semibold tabular-nums leading-none tracking-tight chrome-motion',
                  isSelected &&
                    'bg-[var(--chrome-pill-active)] text-[var(--chrome-pill-active-fg)] shadow-sm',
                  !isSelected && isToday && 'text-[var(--status-info)] ring-1 ring-[var(--status-info)]/45',
                  !isSelected && !isToday && 'text-foreground',
                )}
              >
                {day.getDate()}
              </span>
              <span className="flex h-1.5 items-center justify-center gap-0.5" aria-hidden>
                {eventDots > 0
                  ? Array.from({ length: eventDots }, (_, i) => (
                      <span
                        key={i}
                        className={cn(
                          'h-1 w-1 rounded-full',
                          hasMissed && !isSelected
                            ? 'bg-[var(--brand-red)]'
                            : isSelected
                              ? 'bg-[var(--chrome-pill-active)]'
                              : 'bg-[var(--brand-green)]',
                        )}
                      />
                    ))
                  : isToday && !isSelected
                    ? (
                        <span className="h-1 w-1 rounded-full bg-[var(--status-info)]" />
                      )
                    : (
                        <span className="h-1 w-1 rounded-full bg-transparent" />
                      )}
              </span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {showCombinedTimeline ? (
            <div className="relative">
              <TimelineSpine />

              {showHistoryTimeline
                ? visibleLeftovers.map((item, index) => (
                    <TimelineRow
                      key={`off-${item.kind}-${rowKey(item)}`}
                      label={index === 0 ? 'History' : '\u00a0'}
                      node="filled"
                    >
                      {renderLeftoverCard(item)}
                    </TimelineRow>
                  ))
                : null}

              {showHistoryTimeline && leftovers.length > LEFTOVER_PREVIEW ? (
                <div className={cn('grid items-start gap-x-3 pb-2', TIMELINE_GRID)}>
                  <div />
                  <div />
                  <button
                    type="button"
                    className="text-left text-sm text-muted-foreground hover:text-foreground"
                    onClick={() => setLeftoversExpanded((v) => !v)}
                  >
                    {leftoversExpanded
                      ? 'Show less'
                      : `Show ${leftovers.length - LEFTOVER_PREVIEW} more`}
                  </button>
                </div>
              ) : null}

              {showDayTimeline
                ? agenda.map((item) => {
                    if (item.kind === 'now') {
                      return (
                        <TimelineRow key={item.id} label={formatClock(new Date(nowMs))} node="now">
                          <div className="flex h-8 items-center">
                            <span className="h-px w-full bg-[var(--brand-red)]/70" />
                          </div>
                        </TimelineRow>
                      )
                    }
                    return (
                      <TimelineRow
                        key={item.id}
                        label={formatMsAsScheduleTime(sessionStartMs(item.row.session))}
                        node="filled"
                        minHeight={timelineMinHeight(item.row.session.durationMin)}
                      >
                        {renderClassRow(item.row)}
                      </TimelineRow>
                    )
                  })
                : null}
            </div>
          ) : null}

          {!showDayTimeline ? (
            <div className="rounded-md border border-dashed border-border/80 bg-[var(--card)]/60 px-5 py-12 text-center">
              <p className="text-sm font-medium text-foreground">No classes this day</p>
              {nextAfterEmpty ? (
                <div className="mt-3 space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Next: {nextAfterEmpty.studentName} ·{' '}
                    {formatWhenLabel(
                      nextAfterEmpty.session,
                      nowMs,
                      nextAfterEmpty.studentTimeZone,
                    )}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const when = new Date(nextAfterEmpty.session.scheduledFor)
                      if (!Number.isFinite(when.getTime())) return
                      const target = startOfLocalDay(when)
                      const inStrip = weekSummaries.find((s) => isSameLocalDay(s.day, target))
                      selectDay(inStrip?.day ?? target)
                    }}
                  >
                    Open that day
                  </Button>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  Add classes on{' '}
                  <Link href="/schedule" className="underline underline-offset-2">
                    Schedule
                  </Link>
                  .
                </p>
              )}
            </div>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-3">
          <section
            aria-label={statsRange === 'week' ? 'This week' : 'This month'}
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-4 pb-4 pt-3.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[40px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                  {periodStats.classes}
                </p>
                <p className="mt-1.5 text-[13px] text-muted-foreground">
                  {periodStats.classes === 1 ? 'class' : 'classes'}
                </p>
              </div>
              <div
                role="group"
                aria-label="Stats range"
                className="-mr-1 -mt-0.5 flex shrink-0 items-center"
              >
                <button
                  type="button"
                  data-active={statsRange === 'week'}
                  aria-pressed={statsRange === 'week'}
                  onClick={() => setStatsRange('week')}
                  className="chrome-nav-pill px-2 py-1 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
                >
                  Week
                </button>
                <button
                  type="button"
                  data-active={statsRange === 'month'}
                  aria-pressed={statsRange === 'month'}
                  onClick={() => setStatsRange('month')}
                  className="chrome-nav-pill px-2 py-1 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35"
                >
                  Month
                </button>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-4 border-t border-[var(--border)] pt-3.5">
              <div>
                <dt className="text-[11px] text-muted-foreground">Remaining</dt>
                <dd className="mt-1 text-[20px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                  {periodStats.remaining}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Completed</dt>
                <dd className="mt-1 text-[20px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                  {periodStats.completed}
                </dd>
              </div>
            </dl>

            {periodStats.cancelled > 0 || periodStats.missed > 0 ? (
              <dl className="mt-3 space-y-1.5 border-t border-[var(--border)] pt-3">
                {periodStats.cancelled > 0 ? (
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-[12px] text-muted-foreground">Cancelled</dt>
                    <dd className="text-[13px] font-medium tabular-nums text-[var(--brand-red)]">
                      {periodStats.cancelled}
                    </dd>
                  </div>
                ) : null}
                {periodStats.missed > 0 ? (
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-[12px] text-muted-foreground">No show</dt>
                    <dd className="text-[13px] font-medium tabular-nums text-[var(--brand-red)]">
                      {periodStats.missed}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </section>

          <section
            aria-hidden
            className="min-h-[6.5rem] rounded-md border border-dashed border-[var(--border)]"
          />
        </aside>
      </div>

      <MoveClassDialog
        open={!!moveRow}
        onOpenChange={(open) => {
          if (!open) setMoveRow(null)
        }}
        studentId={moveRow?.studentId ?? ''}
        studentName={moveRow?.studentName ?? ''}
        session={moveRow?.session ?? null}
        onMoved={() => {
          setMoveRow(null)
          refreshBoard()
        }}
      />
    </div>
  )
}
