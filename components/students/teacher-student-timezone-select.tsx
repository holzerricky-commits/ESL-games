'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CURATED_STUDENT_TIME_ZONES } from '@/lib/schedule/zoned-time'
import { updateStudentTimeZone } from '@/lib/students/selectors'

interface TeacherStudentTimezoneSelectProps {
  studentId: string
  timeZone: string
  onUpdated?: () => void
}

export function TeacherStudentTimezoneSelect({
  studentId,
  timeZone,
  onUpdated,
}: TeacherStudentTimezoneSelectProps) {
  const [value, setValue] = useState(timeZone)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setValue(timeZone)
  }, [timeZone])

  const options = CURATED_STUDENT_TIME_ZONES.some((row) => row.value === timeZone)
    ? CURATED_STUDENT_TIME_ZONES
    : [{ value: timeZone, label: timeZone }, ...CURATED_STUDENT_TIME_ZONES]

  return (
    <label className="block max-w-sm space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">Timezone</span>
      <select
        className="w-full rounded-xl border-0 bg-[var(--surface-3)] px-3 py-2 text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/25 disabled:opacity-60"
        value={value}
        disabled={saving}
        onChange={(event) => {
          const next = event.target.value
          setValue(next)
          setSaving(true)
          const result = updateStudentTimeZone(studentId, next)
          setSaving(false)
          if (!result.ok) {
            setValue(timeZone)
            toast.error(result.error)
            return
          }
          toast.success('Timezone updated')
          onUpdated?.()
        }}
      >
        {options.map((row) => (
          <option key={row.value} value={row.value}>
            {row.label}
          </option>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">
        Calendar shows your local time first; this zone is secondary.
      </p>
    </label>
  )
}
