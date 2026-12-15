'use client'

import { useMemo, useState } from 'react'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import { teacherFocusRingClass } from '@/components/teacher-chrome'
import { cn } from '@/lib/utils'

export interface ScheduleStudentCardRow {
  id: string
  name: string
  avatarUrl?: string
  isOnBreak: boolean
  nextClassLabel?: string
}

interface ScheduleStudentCardRailProps {
  students: ScheduleStudentCardRow[]
  selectedStudentId?: string | null
  onSelectStudent: (studentId: string | null) => void
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function RailAvatar({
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
    <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-[var(--surface-3)]">
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarSrc}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="chrome-avatar h-full w-full text-[10px]" aria-hidden>
          {initialsFromName(name)}
        </div>
      )}
    </div>
  )
}

function StudentRailCard({
  student,
  selected,
  onSelect,
}: {
  student: ScheduleStudentCardRow
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      title={student.nextClassLabel || student.name}
      className={cn(
        'flex w-[9.5rem] shrink-0 items-center gap-2.5 rounded-md border px-2.5 py-2 text-left',
        teacherFocusRingClass,
        selected
          ? 'border-[var(--brand-blue)] bg-[color-mix(in_srgb,var(--brand-blue)_8%,var(--paper))]'
          : 'border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--surface-3)]',
        student.isOnBreak && !selected && 'opacity-60',
      )}
      onClick={onSelect}
    >
      <RailAvatar studentId={student.id} name={student.name} avatarUrl={student.avatarUrl} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold tracking-tight text-foreground">
          {student.name}
        </span>
        <span className="block truncate text-[11px] tracking-tight text-muted-foreground">
          {student.isOnBreak ? 'On break' : student.nextClassLabel || 'No upcoming class'}
        </span>
      </span>
    </button>
  )
}

export function ScheduleStudentCardRail({
  students,
  selectedStudentId = null,
  onSelectStudent,
}: ScheduleStudentCardRailProps) {
  const { active, onBreak } = useMemo(() => {
    const activeRows: ScheduleStudentCardRow[] = []
    const breakRows: ScheduleStudentCardRow[] = []
    for (const row of students) {
      if (row.isOnBreak) breakRows.push(row)
      else activeRows.push(row)
    }
    return { active: activeRows, onBreak: breakRows }
  }, [students])

  if (students.length === 0) {
    return (
      <p className="text-[13px] text-muted-foreground">No students yet. Add someone from Students.</p>
    )
  }

  return (
    <div className="space-y-2" role="group" aria-label="Students on schedule">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {active.map((student) => (
          <StudentRailCard
            key={student.id}
            student={student}
            selected={student.id === selectedStudentId}
            onSelect={() =>
              onSelectStudent(student.id === selectedStudentId ? null : student.id)
            }
          />
        ))}
        {onBreak.length > 0 && active.length > 0 ? (
          <div
            className="mx-1 w-px shrink-0 self-stretch bg-[var(--chrome-frost-border)]"
            aria-hidden
          />
        ) : null}
        {onBreak.map((student) => (
          <StudentRailCard
            key={student.id}
            student={student}
            selected={student.id === selectedStudentId}
            onSelect={() =>
              onSelectStudent(student.id === selectedStudentId ? null : student.id)
            }
          />
        ))}
      </div>
    </div>
  )
}
