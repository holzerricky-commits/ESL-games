'use client'

import type { ScheduleStudentPeriodStats } from '@/lib/schedule/schedule-student-period-stats'
import type { ScheduleViewMode } from '@/components/schedule/schedule-week-header'

interface SchedulePeriodOverviewProps {
  viewMode: ScheduleViewMode
  periodLabel: string
  stats: ScheduleStudentPeriodStats
  studentCount: number
}

export function SchedulePeriodOverview({
  viewMode,
  periodLabel,
  stats,
  studentCount,
}: SchedulePeriodOverviewProps) {
  const periodWord = viewMode === 'week' ? 'week' : 'month'
  const classWord = stats.total === 1 ? 'class' : 'classes'
  const studentWord = studentCount === 1 ? 'student' : 'students'

  return (
    <div className="flex flex-col gap-3 rounded-md border border-[var(--line)] bg-[var(--paper)] p-4">
      <header className="space-y-1">
        <h3 className="text-[15px] font-semibold tracking-tight text-foreground">
          {viewMode === 'week' ? 'This week' : 'This month'}
        </h3>
        <p className="text-[12px] tracking-tight text-muted-foreground">{periodLabel}</p>
      </header>

      <p className="text-[13px] tracking-tight text-foreground">
        {stats.total === 0 ? (
          <>No classes this {periodWord}.</>
        ) : (
          <>
            <span className="font-semibold tabular-nums">{stats.total}</span> {classWord}
            {studentCount > 0 ? (
              <>
                {' '}
                · <span className="font-semibold tabular-nums">{studentCount}</span> {studentWord}
              </>
            ) : null}
          </>
        )}
      </p>

      <p className="border-t border-[var(--chrome-frost-border)] pt-3 text-[12px] tracking-tight text-muted-foreground">
        Select a student above for weekly times and actions.
      </p>
    </div>
  )
}
