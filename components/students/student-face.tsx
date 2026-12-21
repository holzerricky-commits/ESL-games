'use client'

import { useState } from 'react'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import { cn } from '@/lib/utils'

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

/** The student avatar shown on Dashboard class cards and the homework queue. */
export function StudentFace({
  studentId,
  name,
  avatarUrl,
  className,
}: {
  studentId: string
  name: string
  avatarUrl?: string
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const src = resolveStudentAvatarUrl(studentId, avatarUrl)
  return (
    <span
      className={cn(
        'relative block h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[var(--surface-3)] ring-2 ring-[var(--surface-2)]',
        className,
      )}
    >
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <span className="chrome-avatar flex h-full w-full items-center justify-center text-[11px]" aria-hidden>
          {initialsFromName(name)}
        </span>
      )}
    </span>
  )
}
