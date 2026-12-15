'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { MoreHorizontal } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ScheduleStudentPeriodStats } from '@/lib/schedule/schedule-student-period-stats'
import { statusFilterKeyForSession, type ScheduleStatusFilterKey } from '@/lib/schedule/schedule-status-filter'
import { fmtScheduleMinute } from '@/lib/schedule/schedule-time-labels'
import {
  getSessionStatusColors,
  SESSION_STATUS_LEGEND,
} from '@/lib/schedule/week-view-layout'
import { formatClassSessionAriaLabel } from '@/lib/schedule/schedule-a11y-labels'
import { shortTimeZoneLabel } from '@/lib/schedule/zoned-time'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import { scheduleMenuContentClass } from '@/components/schedule/schedule-sheet-chrome'
import {
  ScheduleStudentWeeklyEditor,
  type ScheduleStudentWeeklySlotRow,
} from '@/components/schedule/schedule-student-weekly-editor'
import { teacherFocusRingClass } from '@/components/teacher-chrome'
import { cn } from '@/lib/utils'
import type { TodaysClassSessionRow } from '@/lib/students/selectors'
import type { ScheduleViewMode } from '@/components/schedule/schedule-week-header'
import type { TeacherWeeklyScheduleConfig } from '@/lib/types'

interface ScheduleStudentFocusStripProps {
  studentId: string
  studentName: string
  avatarUrl?: string
  timeZone: string
  weeklySlots: ScheduleStudentWeeklySlotRow[]
  scheduleConfig: TeacherWeeklyScheduleConfig
  isOnBreak: boolean
  viewMode: ScheduleViewMode
  stats: ScheduleStudentPeriodStats
  onEventClick: (row: TodaysClassSessionRow) => void
  onClearFromCalendar: () => void
  onPutOnBreak: () => void
  onMoveToFormer: () => void
  onWeeklyChanged: () => void
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function ContextAvatar({
  studentId,
  name,
  avatarUrl,
}: {
  studentId: string
  name: string
  avatarUrl?: string
}) {
  const [imageFailed, setImageFailed] = useState(false)
  const avatarSrc = resolveStudentAvatarUrl(studentId, avatarUrl)
  const showImage = !imageFailed

  return (
    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[var(--surface-3)]">
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarSrc}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="chrome-avatar h-full w-full text-[12px]" aria-hidden>
          {initialsFromName(name)}
        </div>
      )}
      <span className="sr-only">{name} avatar</span>
    </div>
  )
}

function formatRowWhen(row: TodaysClassSessionRow): { day: string; time: string } {
  const when = new Date(row.session.scheduledFor)
  if (!Number.isFinite(when.getTime())) {
    return { day: 'Unknown date', time: '' }
  }
  const day = when.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  const minute = when.getHours() * 60 + when.getMinutes()
  return { day, time: fmtScheduleMinute(minute) }
}

function statusMetaForRow(row: TodaysClassSessionRow): { key: ScheduleStatusFilterKey; label: string } {
  const key = statusFilterKeyForSession(row.session.status) ?? 'upcoming'
  const label = SESSION_STATUS_LEGEND.find((item) => item.key === key)?.label ?? key
  return { key: key as ScheduleStatusFilterKey, label }
}

export function ScheduleStudentFocusStrip({
  studentId,
  studentName,
  avatarUrl,
  timeZone,
  weeklySlots,
  scheduleConfig,
  isOnBreak,
  viewMode,
  stats,
  onEventClick,
  onClearFromCalendar,
  onPutOnBreak,
  onMoveToFormer,
  onWeeklyChanged,
}: ScheduleStudentFocusStripProps) {
  const router = useRouter()
  const periodShort = viewMode === 'week' ? 'this week' : 'this month'

  const statusTiles = SESSION_STATUS_LEGEND.filter((item) => {
    const count = stats[item.key as keyof ScheduleStudentPeriodStats]
    return typeof count === 'number' && count > 0
  }).map((item) => ({
    key: item.key,
    label: item.label,
    count: stats[item.key as 'upcoming' | 'live' | 'completed' | 'cancelled' | 'missed'],
    colors: item.colors,
  }))

  return (
    <div className="flex flex-col gap-3.5 rounded-md border border-[var(--line)] bg-[var(--paper)] p-4">
      <header className="space-y-3">
        <div className="flex items-start gap-3">
          <ContextAvatar studentId={studentId} name={studentName} avatarUrl={avatarUrl} />
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-[16px] font-semibold tracking-tight text-foreground">
                  {studentName}
                </h3>
                <p className="text-[12px] tracking-tight text-muted-foreground">
                  {shortTimeZoneLabel(timeZone)}
                </p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={cn('chrome-icon-btn h-8 w-8 shrink-0', teacherFocusRingClass)}
                    aria-label="Student schedule actions"
                  >
                    <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className={cn('min-w-[12.5rem]', scheduleMenuContentClass)}>
                  <DropdownMenuItem onSelect={() => onClearFromCalendar()}>
                    Clear from calendar…
                  </DropdownMenuItem>
                  {isOnBreak ? null : (
                    <DropdownMenuItem onSelect={() => onPutOnBreak()}>Put on break…</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={() => onMoveToFormer()}>Move to former…</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => router.push(`/students/${encodeURIComponent(studentId)}`)}
                  >
                    Open student
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {isOnBreak ? (
        <p className="rounded-md border border-[var(--line)] bg-[var(--surface-3)] px-2.5 py-2 text-[12px] tracking-tight text-muted-foreground">
          On break — restore from Students before booking.
        </p>
      ) : null}

      <section className="space-y-3 border-t border-[var(--chrome-frost-border)] pt-3" aria-label="Schedule context">
        <ScheduleStudentWeeklyEditor
          studentId={studentId}
          studentName={studentName}
          timeZone={timeZone}
          slots={weeklySlots}
          config={scheduleConfig}
          disabled={isOnBreak}
          onChanged={onWeeklyChanged}
        />
      </section>

      <section className="space-y-2.5 border-t border-[var(--chrome-frost-border)] pt-3" aria-label="Classes in this period">
        <p className="text-[12px] font-medium tracking-tight text-muted-foreground">
          {stats.total === 0
            ? `No classes ${periodShort}`
            : `${stats.total} ${stats.total === 1 ? 'class' : 'classes'} ${periodShort}`}
        </p>

        {statusTiles.length > 0 ? (
          <div className="grid grid-cols-2 gap-1.5">
            {statusTiles.map((tile) => (
              <div
                key={tile.key}
                className={cn(
                  'rounded-md border px-2 py-1.5',
                  tile.colors.bg,
                  tile.colors.border,
                  tile.colors.fg,
                )}
              >
                <p className="text-[18px] font-semibold leading-none tracking-tight">{tile.count}</p>
                <p className={cn('mt-0.5 text-[11px] font-medium tracking-tight', tile.colors.mutedFg)}>
                  {tile.label}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {stats.rows.length > 0 ? (
          <ul className="space-y-1.5">
            {stats.rows.map((row) => {
              const when = formatRowWhen(row)
              const meta = statusMetaForRow(row)
              const colors = getSessionStatusColors(row.session.status)
              const durationMin = row.session.durationMin
              return (
                <li key={row.session.id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full overflow-hidden rounded-md border border-[var(--line)] bg-[var(--card)] text-left transition-colors hover:bg-[var(--surface-3)]',
                      teacherFocusRingClass,
                    )}
                    aria-label={formatClassSessionAriaLabel(row)}
                    onClick={() => onEventClick(row)}
                  >
                    <span className={cn('w-1.5 shrink-0 self-stretch', colors.bg)} aria-hidden />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 px-3 py-2.5">
                      <span className="text-[14px] font-semibold tracking-tight text-foreground">
                        {when.day}
                        {when.time ? ` · ${when.time}` : ''}
                      </span>
                      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] tracking-tight text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={cn('inline-block h-2 w-2 rounded-sm', colors.bg)}
                            aria-hidden
                          />
                          {meta.label}
                        </span>
                        {Number.isFinite(durationMin) && durationMin > 0 ? (
                          <span>{durationMin} min</span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : null}
      </section>
    </div>
  )
}
