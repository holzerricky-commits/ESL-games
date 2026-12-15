'use client'

import { cn } from '@/lib/utils'
import type { ClassroomHomeGoalLine } from '@/lib/students/classroom-home-goals'

interface ClassroomHomeTodayLessonProps {
  contextLine: string | null
  lines: ClassroomHomeGoalLine[]
  /** WELCOME desk: whisper kicker + denser goal lines. */
  quiet?: boolean
}

export function ClassroomHomeTodayLesson({
  contextLine,
  lines,
  quiet = false,
}: ClassroomHomeTodayLessonProps) {
  return (
    <section
      className={cn('book-launch-today', quiet && 'book-launch-today--quiet')}
      aria-label="Today's lesson"
    >
      <div className="book-launch-today__head">
        <p className="book-launch-today__kicker">{quiet ? 'Today' : "Today's lesson"}</p>
      </div>

      {contextLine ? <p className="book-launch-today__context">{contextLine}</p> : null}

      {lines.length > 0 ? (
        <ul className="book-launch-today__lines">
          {lines.map((line, index) => {
            const title = line.label?.trim() || line.text
            const detail = line.detail?.trim()
            return (
              <li key={`${line.kind ?? 'part'}:${title}:${index}`}>
                {quiet ? (
                  <span className="book-launch-today__kind">
                    {title}
                    {detail ? ` · ${detail}` : ''}
                  </span>
                ) : (
                  <>
                    <span className="book-launch-today__kind">{title}</span>
                    {detail ? <span className="book-launch-today__detail">{detail}</span> : null}
                  </>
                )}
              </li>
            )
          })}
        </ul>
      ) : contextLine ? null : (
        <p className="book-launch-today__hint">No plan yet.</p>
      )}
    </section>
  )
}
