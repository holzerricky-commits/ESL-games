'use client'

import { useCallback, useEffect, useState } from 'react'
import { HomeworkReviewPanel } from '@/components/students/homework-review-panel'
import { StudentFace } from '@/components/students/student-face'
import { teacherFocusRingClass, teacherStatusChipClass, teacherStatusChipToneClass } from '@/components/teacher-chrome'
import { getHomeworkStore, hydrateHomeworkFromDisk } from '@/lib/local-data/homework-disk-client'
import { ensureStudentRecordsHydrated } from '@/lib/local-data/student-records-client'
import { getActiveStudents, STUDENT_LOCAL_DATA_CHANGED_EVENT } from '@/lib/students/selectors'
import {
  homeworkToReviewIsEmpty,
  listHomeworkToReview,
  type HomeworkToReviewGroup,
  type HomeworkToReviewList,
  type HomeworkToReviewRow,
} from '@/lib/students/homework-to-review'
import { cn } from '@/lib/utils'

const GROUPS: Array<{
  id: HomeworkToReviewGroup
  label: string
  tone: keyof typeof teacherStatusChipToneClass
  rows: (list: HomeworkToReviewList) => HomeworkToReviewRow[]
}> = [
  { id: 'needs_reading', label: 'Needs reading', tone: 'warn', rows: (list) => list.needsReading },
  { id: 'ready', label: 'Ready for review', tone: 'info', rows: (list) => list.ready },
  { id: 'postponed', label: 'Postponed', tone: 'quiet', rows: (list) => list.postponed },
]

export function DashboardHomeworkToReview() {
  const [ready, setReady] = useState(false)
  const [list, setList] = useState<HomeworkToReviewList>({ needsReading: [], ready: [], postponed: [] })
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const reload = useCallback(() => {
    setList(listHomeworkToReview(getActiveStudents(), getHomeworkStore()))
  }, [])

  useEffect(() => {
    let cancelled = false
    void Promise.all([ensureStudentRecordsHydrated(), hydrateHomeworkFromDisk()])
      .then(() => {
        if (cancelled) return
        reload()
        setReady(true)
      })
      .catch(() => {
        if (cancelled) return
        reload()
        setReady(true)
      })
    const onChanged = () => reload()
    window.addEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChanged)
    return () => {
      cancelled = true
      window.removeEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChanged)
    }
  }, [reload])

  const selected = selectedId
    ? [...list.needsReading, ...list.ready, ...list.postponed].find((row) => row.assignmentId === selectedId) ?? null
    : null

  if (!ready) return null

  return (
    <section aria-label="Homework to review" className="space-y-3">
      <h2 className="text-[15px] font-semibold tracking-tight text-foreground">Homework to review</h2>
      {homeworkToReviewIsEmpty(list) ? (
        <p className="text-sm text-muted-foreground">No homework to review.</p>
      ) : (
        <div className="space-y-4">
          {GROUPS.map((group) => {
            const rows = group.rows(list)
            if (rows.length === 0) return null
            return (
              <div key={group.id} className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{group.label}</h3>
                {rows.map((row) => (
                  <button
                    key={row.assignmentId}
                    type="button"
                    className={cn(
                      'w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] text-left hover:bg-[var(--chrome-pill-hover)]',
                      teacherFocusRingClass,
                    )}
                    onClick={() => setSelectedId(row.assignmentId)}
                  >
                    <span className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-3.5">
                      <span className="flex min-w-0 flex-1 items-center gap-3">
                        <StudentFace studentId={row.studentId} name={row.studentName} avatarUrl={row.avatarUrl} />
                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                              {row.studentName}
                            </span>
                            <span className={cn(teacherStatusChipClass, teacherStatusChipToneClass[group.tone])}>
                              {group.label}
                            </span>
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                            {row.description}
                            <span className="text-muted-foreground/80"> · {fileCountLabel(row.fileCount)}</span>
                          </span>
                        </span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}
      {selected ? (
        <HomeworkReviewPanel
          key={selected.assignmentId}
          studentId={selected.studentId}
          sessionId={selected.sessionId}
          assignmentId={selected.assignmentId}
          label={selected.description}
          canAddToClass={selected.canAddToClass}
          showRow={false}
          open
          onOpenChange={(next) => {
            if (next) return
            setSelectedId(null)
            reload()
          }}
          onChanged={reload}
        />
      ) : null}
    </section>
  )
}

function fileCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'file' : 'files'}`
}