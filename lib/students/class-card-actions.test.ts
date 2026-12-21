import { describe, expect, it } from 'vitest'
import { resolveDashboardRowActions, resolveUpcomingActions } from '@/lib/students/class-card-actions'
import { resolveTodayClassTeachingState } from '@/lib/students/class-schedule-lifecycle'

const NOW = Date.parse('2026-12-20T12:00:00.000Z')
const MIN = 60_000

function session(status: string, startOffsetMin: number, durationMin = 45) {
  return {
    id: 'class-a',
    status,
    scheduledFor: new Date(NOW + startOffsetMin * MIN).toISOString(),
    durationMin,
  } as Parameters<typeof resolveDashboardRowActions>[0]
}

describe('dashboard row actions', () => {
  it('offers Move and Prepare for a class that is hours away', () => {
    const s = session('planned', 180)
    expect(resolveTodayClassTeachingState(s, NOW)).toBe('upcoming')
    expect(resolveDashboardRowActions(s, NOW)).toEqual(['move', 'prepare'])
  })

  it('offers Move, Prepare and Enter once the class is starting soon', () => {
    const s = session('prepared', 10)
    expect(resolveTodayClassTeachingState(s, NOW)).toBe('starting')
    expect(resolveDashboardRowActions(s, NOW)).toEqual(['move', 'prepare', 'enter'])
  })

  it('keeps Enter for a class that has passed its start but not been entered', () => {
    expect(resolveDashboardRowActions(session('planned', -5), NOW)).toEqual(['move', 'prepare', 'enter'])
  })

  it('offers Move and Enter, without Prepare, while live', () => {
    const s = session('in_progress', -10)
    expect(resolveTodayClassTeachingState(s, NOW)).toBe('live')
    expect(resolveDashboardRowActions(s, NOW)).toEqual(['move', 'enter'])
  })

  it('keeps Enter while the live class is past its end', () => {
    const s = session('in_progress', -300)
    expect(['grace', 'ending']).toContain(resolveTodayClassTeachingState(s, NOW))
    expect(resolveDashboardRowActions(s, NOW)).toEqual(['move', 'enter'])
  })

  it('offers the no-show set for a missed class', () => {
    expect(resolveDashboardRowActions(session('missed', -120), NOW)).toEqual([
      'reschedule',
      'mark_taught',
      'cancel',
      'delete',
    ])
  })

  it('offers nothing for a completed or cancelled class', () => {
    expect(resolveDashboardRowActions(session('completed', -120), NOW)).toEqual([])
    expect(resolveDashboardRowActions(session('cancelled', 120), NOW)).toEqual([])
  })
})

describe('upcoming lesson actions', () => {
  it('offers Prepare and the menu Cancel while the class is far off, and never Preview', () => {
    expect(resolveUpcomingActions(session('planned', 180), NOW)).toEqual(['prepare', 'cancel'])
  })

  it('adds Enter inside the entry window and keeps Prepare', () => {
    expect(resolveUpcomingActions(session('prepared', 10), NOW)).toEqual(['prepare', 'enter', 'cancel'])
  })

  it('offers Enter, without Prepare or Cancel, while live', () => {
    expect(resolveUpcomingActions(session('in_progress', -10), NOW)).toEqual(['enter'])
  })

  it('keeps the Cancelled branch that offers Reopen in the menu', () => {
    expect(resolveUpcomingActions(session('cancelled', 180), NOW)).toEqual(['reopen'])
  })

  it('keeps Cancel for a completed class (the menu disables it)', () => {
    expect(resolveUpcomingActions(session('completed', -120), NOW)).toEqual(['cancel'])
  })

  it('has no Preview action in any state', () => {
    for (const status of ['planned', 'prepared', 'in_progress', 'cancelled', 'completed'] as const) {
      expect(resolveUpcomingActions(session(status, 10), NOW)).not.toContain('preview')
    }
  })
})