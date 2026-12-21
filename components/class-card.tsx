'use client'

import type { ReactNode } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { teacherStatusChipClass, teacherStatusChipToneClass } from '@/components/teacher-chrome'
import type { ClassCardPlanRow } from '@/lib/students/class-card-plan'
import { joinMeta, planOutcomeLabel, type ClassChip } from '@/lib/students/class-card-presentation'
import { cn } from '@/lib/utils'

/**
 * One class card family. It only renders what it is given: callers resolve
 * lifecycle state, decide which actions exist, and own every handler.
 */

export function ClassCardStatusChip({ chip }: { chip: ClassChip }) {
  return <span className={cn(teacherStatusChipClass, teacherStatusChipToneClass[chip.tone])}>{chip.label}</span>
}

/** Right-aligned action group. Buttons come from the caller. */
export function ClassCardActions({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('flex max-w-full shrink-0 flex-wrap items-center gap-1.5', className)}>{children}</span>
}

/** The saved plan, in plan order. Homework review rows render through `renderHomework`. */
export function ClassCardPlanList({
  rows,
  heading,
  renderHomework,
  onRemove,
  showOutcomes = false,
}: {
  rows: ClassCardPlanRow[]
  heading: string
  renderHomework: (row: ClassCardPlanRow) => ReactNode
  onRemove?: (row: ClassCardPlanRow) => void
  /** Ended classes show what happened to each row. */
  showOutcomes?: boolean
}) {
  if (rows.length === 0) return null
  return (
    <div className="space-y-1 pt-1" aria-label="Class plan">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{heading}</p>
      <ul className={cn('grid gap-x-8 gap-y-0.5', rows.length > 3 && 'xl:grid-cols-2')}>
        {rows.map((row) => {
          const outcome = showOutcomes ? planOutcomeLabel(row) : ''
          return (
            <li key={row.id} className="min-w-0 text-[13px] text-foreground">
              {row.homeworkReviewAssignmentId ? (
                renderHomework(row)
              ) : (
                <span className="flex min-h-7 min-w-0 items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate" title={row.label}>
                    {row.label}
                    {row.carriedOver ? (
                      <span className="text-muted-foreground">
                        {showOutcomes ? ' · carried in' : ' · carried over'}
                      </span>
                    ) : null}
                  </span>
                  {outcome ? <span className="shrink-0 text-xs text-muted-foreground">{outcome}</span> : null}
                  {onRemove && row.removable ? (
                    <button
                      type="button"
                      className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={`Remove ${row.label} from this class`}
                      title="Remove from this class"
                      onClick={() => onRemove(row)}
                    >
                      <X className="h-3 w-3" aria-hidden />
                    </button>
                  ) : null}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Row padding shared by upcoming and ended rows. */
const ROW_PADDING = 'px-3 py-3.5 sm:px-4'
const TITLE_CLASS = 'min-w-0 truncate text-[15px] font-semibold tracking-tight text-foreground'
const META_CLASS = 'text-[13px] text-muted-foreground'

type CompactProps = {
  variant: 'compact'
  /** Student identity. Shown where a list mixes students. */
  avatar: ReactNode
  title: ReactNode
  chip: ClassChip
  meta: ReactNode
  actions?: ReactNode
  /** Cancelled classes are dimmed. */
  muted?: boolean
  /** The plan list, under the meta line. Callers pass it for open classes only. */
  children?: ReactNode
}

type DetailedProps = {
  variant: 'detailed'
  day: string
  time: string
  duration?: string
  title: ReactNode
  chip: ClassChip
  meta?: string
  /**
   * Header controls, left to right: `icons`, `actions`, `menu`, then `primary`
   * pinned at the far right (Prepare).
   */
  icons?: ReactNode
  actions?: ReactNode
  menu?: ReactNode
  primary?: ReactNode
  /** Under the meta line. */
  detail?: ReactNode
  /** The plan list. */
  children?: ReactNode
}

type EndedProps = {
  variant: 'ended'
  day: string
  time: string
  duration?: string
  title: ReactNode
  chip: ClassChip
  /** Existing invoice badge. */
  invoice?: ReactNode
  /** Rest of the secondary line, e.g. "Ended 5:02 PM · 4 of 5 planned done". */
  meta?: string
  /** Expanded history. */
  children?: ReactNode
}
export type ClassCardProps = CompactProps | DetailedProps | EndedProps

export function ClassCard(props: ClassCardProps) {
  if (props.variant === 'compact') return <CompactClassCard {...props} />
  if (props.variant === 'detailed') return <DetailedClassCard {...props} />
  return <EndedClassCard {...props} />
}

function CompactClassCard({ avatar, title, chip, meta, actions, muted, children }: CompactProps) {
  const hasPlan = Boolean(children)
  return (
    <article
      data-class-card="compact"
      className={cn('rounded-md border border-[var(--border)] bg-[var(--surface-2)]', muted && 'opacity-55')}
    >
      <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4', ROW_PADDING)}>
        {/* With a plan, the list sits under the text on wide cards and spans under the avatar on narrow ones. */}
        <div
          className={cn(
            'min-w-0 flex-1 gap-x-3',
            hasPlan ? 'grid grid-cols-[auto_minmax(0,1fr)] items-start' : 'flex items-center',
          )}
        >
          {avatar}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className={TITLE_CLASS}>{title}</span>
              <ClassCardStatusChip chip={chip} />
            </div>
            <p className={cn('mt-1 break-words', META_CLASS)}>{meta}</p>
          </div>
          {hasPlan ? <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2">{children}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 justify-end sm:pl-2">{actions}</div> : null}
      </div>
    </article>
  )
}

/**
 * The one header both lists share: title, status chip and badges on the first line, one secondary
 * line (day, time, duration, then details) below, and controls at the right. Spans only, so it is
 * valid inside the Ended card's collapsible trigger button.
 */
function ClassCardHeader({
  title,
  chip,
  badge,
  day,
  time,
  duration,
  meta,
  detail,
  controls,
}: {
  title: ReactNode
  chip: ClassChip
  badge?: ReactNode
  day: string
  time: string
  duration?: string
  meta?: string
  detail?: ReactNode
  controls?: ReactNode
}) {
  return (
    <span data-class-card-header="" className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <span className="block min-w-0 flex-1 basis-56 space-y-1">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className={TITLE_CLASS}>{title}</span>
          <ClassCardStatusChip chip={chip} />
          {badge}
        </span>
        <span className={cn('block', META_CLASS)}>
          <span className="tabular-nums text-foreground/80">{joinMeta([day, time, duration])}</span>
          {meta ? <span> · {meta}</span> : null}
        </span>
        {detail}
      </span>
      {controls}
    </span>
  )
}

function DetailedClassCard({
  day,
  time,
  duration,
  title,
  chip,
  meta,
  icons,
  actions,
  menu,
  primary,
  detail,
  children,
}: DetailedProps) {
  const hasControls = Boolean(icons || actions || menu || primary)
  return (
    <article data-class-card="detailed" className={ROW_PADDING}>
      <div className="min-w-0 space-y-2">
        <ClassCardHeader
          title={title}
          chip={chip}
          day={day}
          time={time}
          duration={duration}
          meta={meta}
          detail={detail}
          controls={
            hasControls ? (
              <ClassCardActions className="justify-end gap-1.5">
                {icons}
                {actions}
                {menu}
                {primary}
              </ClassCardActions>
            ) : null
          }
        />
        {children}
      </div>
    </article>
  )
}

function EndedClassCard({ day, time, duration, title, chip, invoice, meta, children }: EndedProps) {
  return (
    <Collapsible data-class-card="ended" className="group/past">
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className={cn('block w-full text-left transition-colors hover:bg-muted/50', ROW_PADDING)}
        >
          <ClassCardHeader
            title={title}
            chip={chip}
            badge={invoice}
            day={day}
            time={time}
            duration={duration}
            meta={meta}
            controls={
              <span className="flex h-9 w-9 shrink-0 items-center justify-center text-muted-foreground">
                <ChevronDown
                  className="h-4 w-4 transition-transform duration-200 group-data-[state=open]/past:rotate-180"
                  aria-hidden
                />
              </span>
            }
          />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="space-y-2 border-t border-[var(--border)] px-3 py-3 text-xs sm:px-4 md:text-sm">
          {children}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
