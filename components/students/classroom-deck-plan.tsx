import type { ClassroomDeck, DeckPlannedRow, DeckRowTarget } from '@/lib/students/classroom-deck'

export interface ClassroomDeckPlanProps {
  deck: ClassroomDeck
  /** Opens a row's book page or homework review. Rows without a target are plain text. */
  onOpenTarget?: (target: DeckRowTarget) => void
}

function PlannedRow({
  row,
  onOpenTarget,
}: {
  row: DeckPlannedRow
  onOpenTarget?: (target: DeckRowTarget) => void
}) {
  const target = row.target
  const body = (
    <>
      <span className="welcome-class-deck-label">{row.label}</span>
      {row.detail ? <span className="welcome-class-deck-detail">{row.detail}</span> : null}
      {row.carried ? <span className="welcome-class-deck-tag">Carried over</span> : null}
    </>
  )
  if (target && onOpenTarget) {
    return (
      <li>
        <button
          type="button"
          className="welcome-class-deck-row welcome-class-deck-row--link"
          onClick={() => onOpenTarget(target)}
          aria-label={`${target.kind === 'homework' ? 'Review homework' : 'Open'}: ${row.label}`}
        >
          {body}
        </button>
      </li>
    )
  }
  return (
    <li>
      <div className="welcome-class-deck-row">{body}</div>
    </li>
  )
}

/** Quiet desk summary: what happened last time, what is planned today. */
export function ClassroomDeckPlan({ deck, onOpenTarget }: ClassroomDeckPlanProps) {
  const { lastTime, planned } = deck
  return (
    <div className="welcome-class-deck" aria-label="Class plan">
      {lastTime ? (
        <section className="welcome-class-deck-section" aria-label="Done last time">
          <h2 className="welcome-class-deck-heading">Done last time</h2>
          {lastTime.items.length > 0 ? (
            <ul className="welcome-class-deck-list">
              {lastTime.items.map((entry) => (
                <li key={entry.id}>
                  <div className="welcome-class-deck-row">
                    <span className="welcome-class-deck-label">{entry.label}</span>
                    {entry.partial ? <span className="welcome-class-deck-tag">Started</span> : null}
                  </div>
                </li>
              ))}
              {lastTime.moreCount > 0 ? (
                <li className="welcome-class-deck-more">+{lastTime.moreCount} more</li>
              ) : null}
            </ul>
          ) : lastTime.recap ? (
            <p className="welcome-class-deck-recap">{lastTime.recap}</p>
          ) : null}
        </section>
      ) : null}
      {planned ? (
        <section className="welcome-class-deck-section" aria-label="Planned for today">
          <h2 className="welcome-class-deck-heading">Planned for today</h2>
          <ul className="welcome-class-deck-list">
            {planned.rows.map((row) => (
              <PlannedRow key={row.id} row={row} onOpenTarget={onOpenTarget} />
            ))}
            {planned.moreCount > 0 ? (
              <li className="welcome-class-deck-more">+{planned.moreCount} more</li>
            ) : null}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
