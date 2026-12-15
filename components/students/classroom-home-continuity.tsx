import { Flame } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ClassroomHomeLastTime } from '@/lib/students/classroom-home-continuity'

export function ClassroomHomeStreakChip({
  count,
  encourage,
  variant = 'chip',
}: {
  count: number
  encourage?: boolean
  /** Whisper sits under the WELCOME greeting; chip is for REVIEW wrap. */
  variant?: 'chip' | 'whisper'
}) {
  if (variant === 'whisper') {
    return (
      <p className="book-launch-streak book-launch-streak--whisper">
        {count} in a row
      </p>
    )
  }

  return (
    <div className="book-launch-streak">
      <p className="book-launch-streak__chip">
        <Flame className="h-3.5 w-3.5" aria-hidden />
        {count} in a row
      </p>
      {encourage ? <p className="book-launch-streak__hint">Keep your streak going!</p> : null}
    </div>
  )
}

/** Recap note only — soft words render as glance tokens via ClassroomHomeSoftWords. */
export function ClassroomHomeLastTime({
  lastTime,
  hideWords = false,
  quiet = false,
}: {
  lastTime: ClassroomHomeLastTime
  /** When true, words are shown as soft tiles elsewhere. */
  hideWords?: boolean
  /** WELCOME desk: single muted sentence, no banner kicker. */
  quiet?: boolean
}) {
  const showWords = !hideWords && lastTime.reviewWords.length > 0
  if (!lastTime.recap && !showWords) return null

  if (quiet) {
    return (
      <p className="book-launch-last book-launch-last--quiet">
        {lastTime.recap ? (
          <>
            <span className="book-launch-last__quiet-label">Last time </span>
            {lastTime.recap}
          </>
        ) : null}
        {showWords ? (
          <span className={cn(lastTime.recap && 'block mt-1')}>
            Review {lastTime.reviewWords.join(', ')}
          </span>
        ) : null}
      </p>
    )
  }

  return (
    <section className="book-launch-last" aria-label="Last time">
      <p className="book-launch-last__kicker">Last time</p>
      {lastTime.recap ? <p className="book-launch-last__recap">{lastTime.recap}</p> : null}
      {showWords ? (
        <p className="book-launch-last__words">
          <span>Review</span>
          {lastTime.reviewWords.join(', ')}
        </p>
      ) : null}
    </section>
  )
}
