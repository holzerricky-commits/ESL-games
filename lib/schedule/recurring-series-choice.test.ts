import { describe, expect, it } from 'vitest'
import { shouldOfferRecurringSeriesChoice } from '@/lib/schedule/recurring-change-types'

const NOW = new Date(2026, 5, 10, 12, 0, 0, 0).getTime()

describe('shouldOfferRecurringSeriesChoice', () => {
  it('offers choice for upcoming planned classes', () => {
    expect(
      shouldOfferRecurringSeriesChoice(
        {
          status: 'planned',
          scheduledFor: new Date(2026, 5, 10, 15, 0, 0, 0).toISOString(),
          durationMin: 30,
        },
        NOW,
      ),
    ).toBe(true)
  })

  it('skips choice for completed / missed / cancelled', () => {
    const upcoming = new Date(2026, 5, 10, 15, 0, 0, 0).toISOString()
    for (const status of ['completed', 'missed', 'cancelled'] as const) {
      expect(
        shouldOfferRecurringSeriesChoice({ status, scheduledFor: upcoming, durationMin: 30 }, NOW),
      ).toBe(false)
    }
  })

  it('skips choice once the scheduled window has ended', () => {
    expect(
      shouldOfferRecurringSeriesChoice(
        {
          status: 'planned',
          scheduledFor: new Date(2026, 5, 10, 11, 0, 0, 0).toISOString(),
          durationMin: 30,
        },
        NOW,
      ),
    ).toBe(false)
  })

  it('still offers choice while the scheduled window is in progress', () => {
    expect(
      shouldOfferRecurringSeriesChoice(
        {
          status: 'prepared',
          scheduledFor: new Date(2026, 5, 10, 11, 45, 0, 0).toISOString(),
          durationMin: 30,
        },
        NOW,
      ),
    ).toBe(true)
  })
})
