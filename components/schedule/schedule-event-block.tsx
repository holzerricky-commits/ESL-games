'use client'

import { Gift } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  PX_PER_MINUTE,
  getSessionStatusColors,
  type ScheduleEventBlockLayout,
} from '@/lib/schedule/week-view-layout'
import { fmtScheduleMinute } from '@/lib/schedule/schedule-time-labels'
import type { TodaysClassSessionRow } from '@/lib/students/selectors'

interface ScheduleEventBlockProps {
  layout: ScheduleEventBlockLayout
  onClick: (row: TodaysClassSessionRow) => void
  ariaLabel: string
  dimmed?: boolean
  highlighted?: boolean
  draggable?: boolean
  isDraggingSource?: boolean
  isKeyboardAdjusted?: boolean
  keyboardHint?: string | null
  onPointerDownMove?: (event: React.PointerEvent<HTMLDivElement>) => void
  onKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>, row: TodaysClassSessionRow) => void
}

export function ScheduleEventBlock({
  layout,
  onClick,
  ariaLabel,
  dimmed = false,
  highlighted = false,
  draggable = false,
  isDraggingSource = false,
  isKeyboardAdjusted = false,
  keyboardHint = null,
  onPointerDownMove,
  onKeyDown,
}: ScheduleEventBlockProps) {
  const { row, topPx, heightPx, laneIndex = 0, laneCount = 1 } = layout
  const colors = getSessionStatusColors(row.session.status)
  const start = new Date(row.session.scheduledFor)
  const timeLabel = Number.isFinite(start.getTime())
    ? fmtScheduleMinute(start.getHours() * 60 + start.getMinutes())
    : ''
  const durationLabel =
    typeof row.session.durationMin === 'number' ? `${row.session.durationMin}m` : null
  const isLive = row.session.status === 'in_progress'
  const isCancelled = row.session.status === 'cancelled'
  const isMissed = row.session.status === 'missed'
  const isGift = row.session.chargeUsdCents === 0
  const isDemo = row.session.demo === true
  const statusSuffix = isLive
    ? 'Live'
    : isMissed
      ? 'No show'
      : isCancelled
        ? 'Cancelled'
        : isDemo
          ? 'Demo'
          : null
  const isCompact = heightPx < 42
  const safeLaneCount = Math.max(1, laneCount)
  const safeLaneIndex = Math.min(Math.max(0, laneIndex), safeLaneCount - 1)
  const widthPct = 100 / safeLaneCount
  const leftPct = safeLaneIndex * widthPct

  return (
    <div
      data-schedule-event-block
      className={cn(
        'group absolute overflow-hidden rounded-md border',
        colors.bg,
        colors.border,
        colors.fg,
        highlighted && 'ring-2 ring-[var(--brand-blue)] ring-offset-1 ring-offset-[var(--paper)]',
        isKeyboardAdjusted && 'ring-2 ring-inset ring-white/70',
        isDraggingSource ? 'opacity-35' : dimmed ? 'opacity-40' : null,
        'hover:z-30 focus-within:z-30',
      )}
      style={{
        top: topPx,
        height: heightPx,
        minHeight: 24,
        left: `calc(${leftPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
        zIndex: isDraggingSource ? 5 : 10 + safeLaneIndex,
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Enter Escape"
        className={cn(
          'relative flex h-full min-w-0 flex-col justify-center px-2 py-0.5 text-left select-none',
          draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70',
        )}
        onClick={(e) => {
          e.stopPropagation()
          onClick(row)
        }}
        onKeyDown={(e) => {
          if (onKeyDown) {
            onKeyDown(e, row)
            if (e.defaultPrevented) return
          }
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onClick(row)
          }
        }}
        onPointerDown={(e) => {
          if (!draggable || !onPointerDownMove) return
          if (e.button !== 0) return
          onPointerDownMove(e)
        }}
      >
        {isCompact ? (
          <p className="flex min-w-0 items-center gap-1 truncate text-[12px] font-semibold leading-none tracking-tight">
            {isGift ? <Gift className="h-3 w-3 shrink-0" strokeWidth={2} aria-label="Gift" /> : null}
            <span className={cn('truncate', isCancelled && 'line-through decoration-white/70')}>
              {row.studentName}
            </span>
            {timeLabel ? <span className={cn('font-medium', colors.mutedFg)}> · {timeLabel}</span> : null}
            {statusSuffix && (isLive || isMissed || isDemo) ? (
              <span className="font-semibold"> · {statusSuffix}</span>
            ) : null}
          </p>
        ) : (
          <div className="min-w-0 leading-tight">
            <p
              className={cn(
                'flex min-w-0 items-center gap-1 truncate text-[13px] font-semibold tracking-tight',
                isCancelled && 'line-through decoration-white/70',
              )}
            >
              {isGift ? <Gift className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-label="Gift" /> : null}
              <span className="truncate">{row.studentName}</span>
            </p>
            <p className={cn('mt-0.5 truncate text-[11px] font-medium tabular-nums', colors.mutedFg)}>
              {timeLabel}
              {durationLabel ? ` · ${durationLabel}` : null}
              {statusSuffix && (isLive || isMissed || isDemo) ? (
                <span className={cn('font-semibold', colors.fg)}> · {statusSuffix}</span>
              ) : null}
            </p>
            {keyboardHint ? (
              <p className="mt-0.5 truncate text-[11px] font-medium text-white">{keyboardHint}</p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}

interface ScheduleEventGhostProps {
  studentName: string
  status: string
  topPx: number
  heightPx: number
  valid: boolean
  label?: string
}

export function ScheduleEventGhost({
  studentName,
  status,
  topPx,
  heightPx,
  valid,
  label,
}: ScheduleEventGhostProps) {
  const colors = getSessionStatusColors(status)
  const isCompact = heightPx < 42
  return (
    <div
      className={cn(
        'pointer-events-none absolute left-1 right-1 z-30 overflow-hidden rounded-md border border-dashed',
        valid ? cn(colors.bg, colors.border, 'opacity-80', colors.fg) : 'border-[var(--brand-red)]/50 bg-[var(--brand-red)]/10',
      )}
      style={{ top: topPx, height: heightPx, minHeight: 24 }}
      aria-hidden
    >
      <div className="flex h-full flex-col justify-center px-2 py-0.5 leading-tight">
        <p
          className={cn(
            'truncate font-semibold tracking-tight',
            valid ? null : 'text-foreground',
            isCompact ? 'text-[12px] leading-none' : 'text-[13px]',
          )}
        >
          {studentName}
        </p>
        {!isCompact ? (
          <p
            className={cn(
              'mt-0.5 truncate text-[11px] font-medium',
              valid ? colors.mutedFg : 'text-muted-foreground',
            )}
          >
            {label ?? (valid ? 'Drop to update weekly time' : 'Time not available')}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export { PX_PER_MINUTE }
