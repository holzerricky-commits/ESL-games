'use client'

import { forwardRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { teacherFocusRingClass } from '@/components/teacher-chrome'
import { getHomeworkStore, hydrateHomeworkFromDisk } from '@/lib/local-data/homework-disk-client'
import { compactHomeworkReviewStatus } from '@/lib/students/homework-review-presentation'
import { cn } from '@/lib/utils'

export type ClassCardIconTone = 'neutral' | 'ok' | 'warn'

const TONE_CLASS: Record<ClassCardIconTone, string> = {
  neutral: 'text-muted-foreground hover:text-foreground',
  ok: 'text-[var(--status-ok)] hover:brightness-90',
  warn: 'text-[var(--status-warn)] hover:brightness-90',
}

/** One quiet icon button on a class card. The label is the tooltip and the accessible name. */
export const ClassCardIconButton = forwardRef<
  HTMLButtonElement,
  {
    label: string
    icon: ReactNode
    tone?: ClassCardIconTone
    badge?: string | number
  } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>
>(function ClassCardIconButton({ label, icon, tone = 'neutral', badge, className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cn(
        'relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--chrome-pill-hover)]',
        TONE_CLASS[tone],
        teacherFocusRingClass,
        className,
      )}
    >
      {icon}
      {badge !== undefined ? (
        <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--ink)] px-1 text-[9px] font-semibold leading-none text-white">
          {badge}
        </span>
      ) : null}
    </button>
  )
})

export type ClassCardHomeworkItem = { assignmentId: string; label: string }

/**
 * Homework icon. One assignment opens its review sheet directly; several open
 * a small picker. It only chooses what to open and never changes homework.
 */
export function ClassCardHomeworkButton({
  studentId,
  items,
  onOpen,
}: {
  studentId: string
  items: readonly ClassCardHomeworkItem[]
  onOpen: (assignmentId: string) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [, setTick] = useState(0)

  if (items.length === 0) return null

  const icon = <ClipboardCheck className="h-4 w-4" aria-hidden />

  if (items.length === 1) {
    return (
      <ClassCardIconButton label="Homework" icon={icon} onClick={() => onOpen(items[0].assignmentId)} />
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
        <ClassCardIconButton label={`Homework, ${items.length} assignments`} icon={icon} badge={items.length} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))]">
        {items.map((item) => {
          const assignment = store?.byStudent[studentId]?.assignments[item.assignmentId] ?? null
          const title = assignment?.description?.trim() || item.label
          const status = store ? compactHomeworkReviewStatus(assignment) : ''
          return (
            <DropdownMenuItem
              key={item.assignmentId}
              className="items-start gap-3 py-2"
              onSelect={() => onOpen(item.assignmentId)}
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-sm font-medium">{title}</span>
                {status ? <span className="block text-xs text-muted-foreground">{status}</span> : null}
              </span>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
