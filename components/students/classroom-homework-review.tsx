'use client'

import { useState } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { HomeworkReviewPanel } from '@/components/students/homework-review-panel'
import { getHomeworkStore, hydrateHomeworkFromDisk } from '@/lib/local-data/homework-disk-client'
import type { ClassroomHomeworkReviewItem } from '@/lib/students/classroom-homework-review'
import { compactHomeworkReviewStatus } from '@/lib/students/homework-review-presentation'
import { cn } from '@/lib/utils'

/**
 * Compact Homework Review action for live classroom chrome.
 * One assignment opens directly. Several open a small selector.
 * It only chooses which assignment to open; it never changes homework or class state.
 */
export function ClassroomHomeworkReviewControl({
  studentId,
  items,
  onOpen,
  className,
}: {
  studentId: string
  items: readonly ClassroomHomeworkReviewItem[]
  onOpen: (assignmentId: string) => void
  className?: string
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [, setTick] = useState(0)

  if (items.length === 0) return null

  if (items.length === 1) {
    const only = items[0]
    return (
      <button
        type="button"
        className={className}
        title="Open homework review"
        aria-label="Homework Review"
        onClick={() => onOpen(only.assignmentId)}
      >
        Homework Review
      </button>
    )
  }

  function onMenuOpenChange(next: boolean) {
    setMenuOpen(next)
    if (!next) return
    void hydrateHomeworkFromDisk()
      .catch(() => false)
      .then(() => setTick((n) => n + 1))
  }

  const store = menuOpen ? getHomeworkStore() : null

  return (
    <DropdownMenu open={menuOpen} onOpenChange={onMenuOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={className}
          title="Choose homework to review"
          aria-label={`Homework, ${items.length} assignments`}
        >
          Homework · {items.length}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        data-book-overlay-modal=""
        side="bottom"
        align="end"
        className="dark z-[200] w-[min(22rem,calc(100vw-1.5rem))] border-white/10 bg-[#1c1c21] text-[#f4f4f5]"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {items.map((item) => {
          const assignment = store?.byStudent[studentId]?.assignments[item.assignmentId] ?? null
          const title = assignment?.description?.trim() || item.label
          const status = store ? compactHomeworkReviewStatus(assignment) : ''
          return (
            <DropdownMenuItem
              key={item.assignmentId}
              className="items-start gap-3 py-2 text-[#f4f4f5] focus:bg-white/10 focus:text-white"
              onSelect={() => onOpen(item.assignmentId)}
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-sm font-medium">{title}</span>
                {status ? <span className="block text-xs text-white/60">{status}</span> : null}
              </span>
              <span className="shrink-0 rounded-full border border-white/20 px-2 py-0.5 text-xs font-semibold">
                Open
              </span>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The one existing Homework Review sheet for the live class.
 * Mounted once by the classroom so it survives desk and book chrome swaps.
 */
export function ClassroomHomeworkReviewSheet({
  studentId,
  sessionId,
  items,
  assignmentId,
  onClose,
  onChanged,
}: {
  studentId: string
  sessionId: string
  items: readonly ClassroomHomeworkReviewItem[]
  assignmentId: string | null
  onClose: () => void
  onChanged?: () => void
}) {
  const item = assignmentId ? items.find((row) => row.assignmentId === assignmentId) ?? null : null
  if (!item) return null
  return (
    <HomeworkReviewPanel
      key={item.assignmentId}
      studentId={studentId}
      sessionId={sessionId}
      assignmentId={item.assignmentId}
      label={item.label}
      showRow={false}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      onChanged={onChanged}
    />
  )
}

export const classroomHomeworkChipClass = {
  desk: 'welcome-desk-timer-end',
  book: cn(
    'flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium tracking-tight',
    'text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30',
  ),
  launch:
    'rounded-full border border-[#5c3d0a]/25 bg-[#fff8e8]/95 px-3 py-1.5 text-[12px] font-semibold tracking-wide text-[#3d2810] shadow-sm transition-colors hover:bg-white',
} as const
