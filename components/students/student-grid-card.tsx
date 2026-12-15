'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { MoreHorizontal, Trash2, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { RemoveStudentDialog } from '@/components/students/remove-student-dialog'
import {
  teacherFocusRingClass,
  teacherMenuContentClass,
  teacherQuietBtnClass,
  teacherStatusChipClass,
  teacherStatusChipToneClass,
} from '@/components/teacher-chrome'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import {
  bookPageLabelForStudent,
  openHrefForStudent,
  prepareHrefForRosterStudent,
} from '@/lib/students/students-roster-view'
import type { StudentListItemView } from '@/lib/students/types'
import { cn } from '@/lib/utils'

const DEFAULT_COVER_GRADIENT =
  'linear-gradient(135deg, color-mix(in oklab, var(--brand-yellow) 42%, var(--surface-2)), color-mix(in oklab, var(--brand-green) 28%, var(--surface-3)), color-mix(in oklab, var(--surface-4) 80%, #6b8cff))'

interface StudentGridCardProps {
  student: StudentListItemView
  onRemoved?: () => void
  onBreak?: boolean
  isFormer?: boolean
  onRestore?: () => void
  onMoveToFormer?: () => void
  /** Clock for the last-20-minutes PREPARE link. */
  nowMs?: number
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function StatusPill({ label, tone }: { label: string; tone: 'setup' | 'break' }) {
  return (
    <span
      className={cn(
        teacherStatusChipClass,
        tone === 'break' ? teacherStatusChipToneClass.quiet : teacherStatusChipToneClass.warn,
      )}
    >
      {label}
    </span>
  )
}

export function StudentGridCard({
  student,
  onRemoved,
  onBreak = false,
  isFormer = false,
  onRestore,
  onMoveToFormer,
  nowMs = Date.now(),
}: StudentGridCardProps) {
  const router = useRouter()
  const [removeOpen, setRemoveOpen] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [coverFailed, setCoverFailed] = useState(false)
  const openHref = openHrefForStudent(student)
  const prepareHref = onBreak || isFormer ? null : prepareHrefForRosterStudent(student, nowMs)
  const openLabel = student.needsSetup ? `Finish setup for ${student.name}` : `Open ${student.name}`
  const avatarSrc = resolveStudentAvatarUrl(student.id, student.avatarUrl)
  const coverSrc = student.coverPhotoUrl?.trim() || ''
  const showCoverImage = Boolean(coverSrc) && !coverFailed
  const bookPageLabel = bookPageLabelForStudent(student)
  const canOpen = !onBreak
  const metaLine = isFormer
    ? 'History kept · off the schedule'
    : onBreak
      ? 'History kept · weekly times freed'
      : [student.nextClassLabel, bookPageLabel].filter(Boolean).join(' · ')

  return (
    <>
      <article
        className={cn(
          'group relative flex flex-col overflow-hidden rounded-[18px] bg-[var(--surface-2)] chrome-motion',
          canOpen && 'cursor-pointer hover:bg-[var(--chrome-pill-hover)]',
          student.needsSetup && canOpen && 'bg-[color-mix(in_srgb,var(--brand-blue)_6%,var(--surface-2))]',
          (onBreak || isFormer) && 'opacity-90',
        )}
        onClick={(event) => {
          if (!canOpen) return
          const target = event.target
          if (!(target instanceof Element)) return
          if (target.closest('a, button, [role="menuitem"]')) return
          router.push(openHref)
        }}
      >
        {canOpen ? (
          <Link href={openHref} className="absolute inset-0 z-0 rounded-[18px]" aria-label={openLabel} />
        ) : null}

        <div className="pointer-events-none relative z-[1] h-24 w-full shrink-0 overflow-hidden sm:h-28">
          {showCoverImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverSrc}
              alt=""
              className="h-full w-full object-cover"
              onError={() => setCoverFailed(true)}
            />
          ) : (
            <div className="h-full w-full" style={{ backgroundImage: DEFAULT_COVER_GRADIENT }} aria-hidden />
          )}
        </div>

        <div className="pointer-events-none relative z-[1] -mt-8 flex items-start justify-between gap-2 px-4 pb-4">
          <div className="pointer-events-none flex min-w-0 flex-1 flex-col items-start gap-2">
            <div className="relative h-16 w-16 overflow-hidden rounded-full border-4 border-[var(--surface-2)] bg-[var(--surface-3)] shadow-sm group-hover:border-[var(--chrome-pill-hover)]">
              {!imageFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarSrc}
                  alt=""
                  className="h-full w-full object-cover"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <div className="chrome-avatar h-full w-full text-sm" aria-hidden>
                  {initialsFromName(student.name)}
                </div>
              )}
            </div>
            <div className="min-w-0 w-full pt-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h2 className="min-w-0 truncate text-[17px] font-semibold tracking-tight text-foreground">
                  {student.name}
                </h2>
                {isFormer ? (
                  <StatusPill label="Former" tone="break" />
                ) : onBreak ? (
                  <StatusPill label="On break" tone="break" />
                ) : student.needsSetup ? (
                  <StatusPill label="Set up" tone="setup" />
                ) : student.paymentMarker === 'unpaid' ? (
                  <StatusPill label="Unpaid" tone="setup" />
                ) : student.paymentMarker === 'draft' ? (
                  <StatusPill label="Draft" tone="break" />
                ) : null}
              </div>
              <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{metaLine}</p>
            </div>
          </div>

          <div className="pointer-events-auto relative z-[1] shrink-0 pt-10">
            {onBreak || isFormer ? (
              <div className="flex flex-col items-end gap-1">
                <Button
                  type="button"
                  variant="secondary"
                  className={cn(teacherQuietBtnClass, teacherFocusRingClass, 'gap-1.5')}
                  onClick={onRestore}
                >
                  <Undo2 size={14} strokeWidth={1.75} aria-hidden />
                  Restore
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn('chrome-icon-btn h-8 w-8', teacherFocusRingClass)}
                      aria-label={`More options for ${student.name}`}
                    >
                      <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className={teacherMenuContentClass}>
                    {onBreak && onMoveToFormer ? (
                      <DropdownMenuItem onClick={onMoveToFormer}>Move to former…</DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem variant="destructive" onClick={() => setRemoveOpen(true)}>
                      <Trash2 size={14} aria-hidden />
                      Delete forever
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : (
              <div className="flex flex-col items-end gap-1">
                {prepareHref ? (
                  <Button asChild className={cn(teacherQuietBtnClass, teacherFocusRingClass)}>
                    <Link href={prepareHref}>Prepare</Link>
                  </Button>
                ) : null}
                <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={cn('chrome-icon-btn h-8 w-8', teacherFocusRingClass)}
                    aria-label={`More options for ${student.name}`}
                  >
                    <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className={teacherMenuContentClass}>
                  <DropdownMenuItem variant="destructive" onClick={() => setRemoveOpen(true)}>
                    <Trash2 size={14} aria-hidden />
                    Remove…
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              </div>
            )}
          </div>
        </div>
      </article>

      <RemoveStudentDialog
        studentId={student.id}
        studentName={student.name}
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        onRemoved={onRemoved}
        deleteOnly={onBreak || isFormer}
      />
    </>
  )
}
