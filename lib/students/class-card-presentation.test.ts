import { describe, expect, it } from 'vitest'
import {
  buildClassNumberMap,
  classCardTitle,
  classLifecycleChip,
  classNumberFor,
  classOutcomeChip,
  classPrepLabel,
  classTypeLabel,
  formatEndedAt,
  formatClassClock,
  formatEndedMeta,
  homeworkReviewRowLabel,
  joinMeta,
  planOutcomeLabel,
  summarizePlanOutcomes,
} from '@/lib/students/class-card-presentation'
import type { TodayClassTeachingState } from '@/lib/students/class-schedule-lifecycle'

describe('class lifecycle chip', () => {
  const expected: Array<[TodayClassTeachingState, string, string]> = [
    ['upcoming', 'Planned', 'info'],
    ['starting', 'Soon', 'info'],
    ['live', 'Live', 'live'],
    ['grace', 'Grace', 'live'],
    ['ending', 'Ending', 'live'],
    ['done', 'Completed', 'ok'],
    ['missed', 'No show', 'bad'],
    ['cancelled', 'Cancelled', 'bad'],
  ]
  it.each(expected)('%s reads %s with the %s tone', (state, label, tone) => {
    expect(classLifecycleChip(state)).toEqual({ label, tone })
  })

  it('tells a far-out planned class from a prepared one', () => {
    expect(classLifecycleChip('upcoming', 'planned')).toEqual({ label: 'Planned', tone: 'info' })
    expect(classLifecycleChip('upcoming', 'prepared')).toEqual({ label: 'Prepared', tone: 'info' })
  })

  it('lets Soon and Live win over the stored status', () => {
    expect(classLifecycleChip('starting', 'prepared')).toEqual({ label: 'Soon', tone: 'info' })
    expect(classLifecycleChip('live', 'in_progress')).toEqual({ label: 'Live', tone: 'live' })
  })

  it('shows cancelled and no show as red errors', () => {
    expect(classLifecycleChip('cancelled').tone).toBe('bad')
    expect(classLifecycleChip('missed').tone).toBe('bad')
  })
})

describe('class outcome chip', () => {
  it('names the ended outcomes', () => {
    expect(classOutcomeChip('completed')).toEqual({ label: 'Completed', tone: 'ok' })
    expect(classOutcomeChip('missed')).toEqual({ label: 'No show', tone: 'bad' })
    expect(classOutcomeChip('cancelled')).toEqual({ label: 'Cancelled', tone: 'bad' })
  })
})

describe('class type and prep wording', () => {
  it('uses existing fields only', () => {
    expect(classTypeLabel({})).toBeNull()
    expect(classTypeLabel({ demo: true })).toBe('Trial')
    expect(classTypeLabel({ chargeUsdCents: 0 })).toBe('Gift')
    expect(classTypeLabel({ demo: true, chargeUsdCents: 0 })).toBe('Trial')
    expect(classTypeLabel({ chargeUsdCents: 1500 })).toBeNull()
  })

  it('shows Prepared as meta text only for prepared classes whose chip does not already say it', () => {
    expect(classPrepLabel('prepared')).toBe('Prepared')
    expect(classPrepLabel('prepared', 'starting')).toBe('Prepared')
    expect(classPrepLabel('prepared', 'upcoming')).toBeNull()
    expect(classPrepLabel('planned')).toBeNull()
  })
})

describe('dates and meta', () => {
  it('formats the clock and joins meta parts without blanks', () => {
    expect(formatClassClock('2026-12-20T16:05:00')).toMatch(/4:05\s?PM/)
    expect(formatClassClock('not a date')).toBe('not a date')
    expect(joinMeta(['4:00 PM', '', null, false, '45 min'])).toBe('4:00 PM · 45 min')
  })

  it('describes an ended or never-started class', () => {
    expect(
      formatEndedMeta({ classEndedAt: '2026-12-18T17:02:00', scheduledFor: '2026-12-18T16:00:00', durationMin: 45 }),
    ).toMatch(/^Ended 5:02\s?PM · 45 min$/)
    expect(formatEndedMeta({ scheduledFor: '2026-12-18T16:00:00', durationMin: 45 })).toMatch(
      /^Scheduled 4:00\s?PM · 45 min$/,
    )
  })
})

describe('homework review label', () => {
  it('reads as a plain sentence', () => {
    expect(homeworkReviewRowLabel('Page 12')).toBe('Review homework: Page 12')
    expect(homeworkReviewRowLabel('  ')).toBe('Review homework')
  })
})

describe('plan outcomes', () => {
  it('summarises a completed class with recorded outcomes', () => {
    const items = [
      { status: 'completed' },
      { status: 'completed' },
      { status: 'skipped' },
      { status: 'not_reached' },
      { status: 'completed' },
    ]
    expect(summarizePlanOutcomes(items, 'completed')).toBe('3 of 5 planned done')
  })

  it('says nothing when no outcomes were recorded, the plan is empty, or the class did not complete', () => {
    expect(summarizePlanOutcomes([{ status: 'not_started' }, { status: 'not_started' }], 'completed')).toBeNull()
    expect(summarizePlanOutcomes([], 'completed')).toBeNull()
    expect(summarizePlanOutcomes(undefined, 'completed')).toBeNull()
    expect(summarizePlanOutcomes([{ status: 'completed' }], 'cancelled')).toBeNull()
    expect(summarizePlanOutcomes([{ status: 'completed' }], 'missed')).toBeNull()
  })

  it('words each recorded outcome', () => {
    expect(planOutcomeLabel({ status: 'completed' })).toBe('Done')
    expect(planOutcomeLabel({ status: 'skipped' })).toBe('Skipped')
    expect(planOutcomeLabel({ status: 'skipped', skipDisposition: 'revisit_later' })).toBe('Skipped · revisit later')
    expect(planOutcomeLabel({ status: 'not_reached' })).toBe('Not reached')
    expect(planOutcomeLabel({ status: 'carried_over' })).toBe('Carried over')
    expect(planOutcomeLabel({ status: 'in_progress' })).toBe('Not finished')
    expect(planOutcomeLabel({ status: 'not_started' })).toBe('')
  })
})

describe('class numbers', () => {
  const sessions = [
    { id: 'c', scheduledFor: '2026-12-22T10:00:00.000Z', status: 'planned' },
    { id: 'a', scheduledFor: '2026-12-15T10:00:00.000Z', status: 'completed' },
    { id: 'x', scheduledFor: '2026-12-17T10:00:00.000Z', status: 'cancelled' },
    { id: 'm', scheduledFor: '2026-12-18T10:00:00.000Z', status: 'missed' },
    { id: 'b', scheduledFor: '2026-12-19T10:00:00.000Z', status: 'completed' },
  ]

  it('numbers classes by date and skips cancelled and no-show classes', () => {
    expect(classNumberFor(sessions, 'a')).toBe(1)
    expect(classNumberFor(sessions, 'b')).toBe(2)
    expect(classNumberFor(sessions, 'c')).toBe(3)
    expect(classNumberFor(sessions, 'x')).toBeNull()
    expect(classNumberFor(sessions, 'm')).toBeNull()
    expect(classNumberFor(sessions, 'missing')).toBeNull()
  })

  it('keeps completed numbers when a later class is cancelled', () => {
    const later = sessions.map((s) => (s.id === 'c' ? { ...s, status: 'cancelled' } : s))
    expect(classNumberFor(later, 'a')).toBe(1)
    expect(classNumberFor(later, 'b')).toBe(2)
  })

  it('breaks date ties by id and tolerates empty input', () => {
    const tied = [
      { id: 'z', scheduledFor: '2026-12-20T10:00:00.000Z', status: 'planned' },
      { id: 'y', scheduledFor: '2026-12-20T10:00:00.000Z', status: 'planned' },
    ]
    expect(classNumberFor(tied, 'y')).toBe(1)
    expect(classNumberFor(tied, 'z')).toBe(2)
    expect(buildClassNumberMap(null).size).toBe(0)
  })
})

describe('class card title', () => {
  it('joins the course and class number', () => {
    expect(classCardTitle('Wonders 2', 14, 'Lina class')).toBe('Wonders 2 · Class 14')
  })

  it('falls back sensibly', () => {
    expect(classCardTitle('—', 3, 'Lina class')).toBe('Class 3')
    expect(classCardTitle('No book assigned', 3, 'Lina class')).toBe('Class 3')
    expect(classCardTitle('Wonders 2', null, 'Lina class')).toBe('Wonders 2')
    expect(classCardTitle('', null, 'Lina class')).toBe('Lina class')
    expect(classCardTitle(undefined, undefined, 'Lina class')).toBe('Lina class')
  })
})

describe('ended secondary line', () => {
  it('names the end time only when the class actually ended', () => {
    expect(formatEndedAt({ classEndedAt: '2026-12-18T16:02:00.000Z' })).toMatch(/^Ended \d{1,2}:\d{2} (AM|PM)$/)
    expect(formatEndedAt({})).toBe('')
  })

  it('joins end time and plan summary without stray separators', () => {
    const ended = formatEndedAt({ classEndedAt: '2026-12-18T16:02:00.000Z' })
    expect(joinMeta([ended, '4 of 5 planned done'])).toBe(`${ended} · 4 of 5 planned done`)
    expect(joinMeta([ended, null])).toBe(ended)
    expect(joinMeta([formatEndedAt({}), '4 of 5 planned done'])).toBe('4 of 5 planned done')
    expect(joinMeta([formatEndedAt({}), null])).toBe('')
  })
})