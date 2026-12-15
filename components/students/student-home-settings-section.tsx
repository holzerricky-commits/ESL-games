'use client'

import type { ReactNode } from 'react'
import { Clock3, Sparkles, Trash2, type LucideIcon } from 'lucide-react'
import { TeacherFirstClassWelcomeToggle } from '@/components/students/teacher-first-class-welcome-toggle'
import { TeacherStudentDeletePanel } from '@/components/students/teacher-student-delete-panel'
import { TeacherStudentTimezoneSelect } from '@/components/students/teacher-student-timezone-select'
import type { StudentProfileView } from '@/lib/students/types'

interface StudentHomeSettingsSectionProps {
  student: StudentProfileView
  studentId: string
  onDataUpdated?: () => void
}

function SettingsBlock({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon
  title: string
  hint: string
  children: ReactNode
}) {
  return (
    <div className="space-y-4 px-5 py-5 sm:px-6">
      <div className="flex items-start gap-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-foreground/[0.03] text-muted-foreground">
          <Icon className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold tracking-tight text-foreground">{title}</h3>
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{hint}</p>
        </div>
      </div>
      <div className="sm:pl-12">{children}</div>
    </div>
  )
}

export function StudentHomeSettingsSection({
  student,
  studentId,
  onDataUpdated,
}: StudentHomeSettingsSectionProps) {
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-border bg-[var(--surface-2)]">
      <SettingsBlock icon={Clock3} title="Timezone" hint="Weekly times stay fixed in this zone.">
        <TeacherStudentTimezoneSelect
          studentId={studentId}
          timeZone={student.timeZone}
          onUpdated={() => onDataUpdated?.()}
        />
      </SettingsBlock>

      <div className="border-t border-border/70">
        <SettingsBlock
          icon={Sparkles}
          title="Class welcome"
          hint="First-class greeting on the lesson screen."
        >
          <TeacherFirstClassWelcomeToggle
            student={student}
            studentId={studentId}
            onUpdated={() => onDataUpdated?.()}
          />
        </SettingsBlock>
      </div>

      <div className="border-t border-border/70">
        <SettingsBlock
          icon={Trash2}
          title="Remove student"
          hint={
            student.isFormer
              ? 'Former — history kept. Restore to teach again, or delete for good.'
              : 'Break, former, restore, or delete for good.'
          }
        >
          <TeacherStudentDeletePanel studentId={studentId} studentName={student.name} />
        </SettingsBlock>
      </div>
    </div>
  )
}
