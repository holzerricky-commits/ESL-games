'use client'

import type { ReactNode } from 'react'
import { Plus, Repeat } from 'lucide-react'
import { classRowKey, type UpcomingClassesView } from '@/lib/students/upcoming-classes-view'

type RowSession = { id: string; scheduledFor: string; status: string; sourceSlotId?: string | null }

/**
 * The UPCOMING LESSONS body: hand-booked classes in full, then one group per recurring schedule
 * with its next occurrence and a "Show another lesson" control. Presentation only: the caller
 * renders each card and owns every handler.
 */
export function UpcomingClassesList<S extends RowSession>({
  view,
  renderCard,
  onShowAnother,
}: {
  view: UpcomingClassesView<S>
  /** The card for one class. The list wraps it in the row. */
  renderCard: (session: S) => ReactNode
  /** Called with the schedule and the visible count that reveals exactly one more class. */
  onShowAnother: (slotId: string, nextVisibleCount: number) => void
}) {
  const renderRow = (session: S) => <li key={classRowKey(session)}>{renderCard(session)}</li>
  return (
    <div className="space-y-5">
      {view.booked.length > 0 ? (
        <div className="space-y-1">
          {view.recurring.length > 0 ? (
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Booked classes
            </h4>
          ) : null}
          <ul className="divide-y divide-[var(--border)]">{view.booked.map(renderRow)}</ul>
        </div>
      ) : null}
      {view.recurring.map((group) => (
        <div key={group.slotId} className="space-y-1" data-recurring-group={group.slotId}>
          <h4 className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
            <Repeat className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            {group.ruleLine ?? 'Recurring classes'}
          </h4>
          <ul className="divide-y divide-[var(--border)]">{group.shown.map(renderRow)}</ul>
          {group.hiddenCount > 0 ? (
            <div className="px-3 pt-1 sm:px-4">
              <button
                type="button"
                data-show-another-lesson={group.slotId}
                className="inline-flex items-center gap-1.5 rounded-md py-2 text-xs sm:py-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
                onClick={() => onShowAnother(group.slotId, group.nextVisibleCount)}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Show another lesson
                <span className="font-normal text-muted-foreground/80">({group.hiddenCount} more)</span>
              </button>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  )
}
