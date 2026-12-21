import { describe, expect, it } from 'vitest'
import type { ClassPlanItem } from '@/lib/students/class-plan-item'
import {
  buildClassroomDeck,
  buildDeckDoneLastTime,
  buildDeckPlannedForToday,
  deckRowTarget,
} from '@/lib/students/classroom-deck'
import type { StudentClassSession } from '@/lib/types'

function item(overrides: Partial<ClassPlanItem> & Pick<ClassPlanItem, 'id'>): ClassPlanItem {
  return {
    label: overrides.id,
    source: 'teacher',
    status: 'not_started',
    ...overrides,
  }
}

function session(
  overrides: Pick<StudentClassSession, 'id' | 'status'> & Partial<StudentClassSession>,
): StudentClassSession {
  return {
    title: overrides.id,
    scheduledFor: '2026-08-01T10:00:00.000Z',
    durationMin: 30,
    goals: [],
    activities: [],
    plannedVocabulary: [],
    introducedWords: [],
    practicedWords: [],
    reviewedWords: [],
    learnedWords: [],
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z',
    ...overrides,
  }
}

describe('buildDeckPlannedForToday', () => {
  it('shows only rows that still need teaching, in plan order', () => {
    const planned = buildDeckPlannedForToday([
      item({ id: 'a', status: 'completed' }),
      item({ id: 'b', status: 'not_started' }),
      item({ id: 'c', status: 'skipped', skipDisposition: 'permanent' }),
      item({ id: 'd', status: 'not_reached' }),
      item({ id: 'e', status: 'in_progress' }),
      item({ id: 'f', status: 'carried_over' }),
    ])
    expect(planned?.rows.map((row) => row.id)).toEqual(['b', 'e', 'f'])
  })

  it('returns null when nothing is left to teach', () => {
    expect(buildDeckPlannedForToday(undefined)).toBeNull()
    expect(buildDeckPlannedForToday([])).toBeNull()
    expect(buildDeckPlannedForToday([item({ id: 'a', status: 'completed' })])).toBeNull()
  })

  it('marks carried rows and keeps concise detail', () => {
    const planned = buildDeckPlannedForToday([
      item({ id: 'a', status: 'carried_over', carriedFromSessionId: 's0' }),
      item({ id: 'b', carriedFromSessionId: 's0' }),
      item({ id: 'c', objective: 'x'.repeat(200), minutes: 10 }),
    ])
    expect(planned?.rows.map((row) => row.carried)).toEqual([true, true, false])
    expect(planned?.rows[2].detail?.length).toBeLessThanOrEqual(80)
    expect(planned?.rows[2].minutes).toBe(10)
  })

  it('caps rows and reports the overflow', () => {
    const items = Array.from({ length: 8 }, (_, index) => item({ id: `i${index}` }))
    const planned = buildDeckPlannedForToday(items)
    expect(planned?.rows).toHaveLength(5)
    expect(planned?.moreCount).toBe(3)
  })

  it('does not mutate the input', () => {
    const items = [item({ id: 'a', objective: 'o' })]
    const snapshot = JSON.parse(JSON.stringify(items))
    buildDeckPlannedForToday(items)
    expect(items).toEqual(snapshot)
  })
})

describe('deckRowTarget', () => {
  it('opens homework review for a homework row with an assignment', () => {
    expect(
      deckRowTarget(item({ id: 'h', source: 'homework_review', homeworkAssignmentId: 'hw-1' })),
    ).toEqual({ kind: 'homework', assignmentId: 'hw-1' })
  })

  it('opens the book for a row with a curriculum reference and carries the page', () => {
    expect(
      deckRowTarget(
        item({ id: 'a', curriculumRef: { bookId: 'b1', unitId: 'u1', pdfPageStart: 12 } }),
      ),
    ).toEqual({ kind: 'book', bookId: 'b1', unitId: 'u1', pdfPage: 12 })
    expect(deckRowTarget(item({ id: 'a', curriculumRef: { bookId: 'b1', unitId: 'u1' } }))).toEqual({
      kind: 'book',
      bookId: 'b1',
      unitId: 'u1',
    })
  })

  it('is null for rows with nothing to open', () => {
    expect(deckRowTarget(item({ id: 'a' }))).toBeNull()
    expect(deckRowTarget(item({ id: 'h', source: 'homework_review' }))).toBeNull()
  })
})

describe('buildDeckDoneLastTime', () => {
  it('uses recorded outcomes, not the original plan', () => {
    const done = buildDeckDoneLastTime(
      session({
        id: 'prev',
        status: 'completed',
        planItems: [
          item({ id: 'a', status: 'completed' }),
          item({ id: 'b', status: 'in_progress' }),
          item({ id: 'c', status: 'not_started' }),
          item({ id: 'd', status: 'not_reached' }),
          item({ id: 'e', status: 'skipped' }),
        ],
        classEndNote: 'Great class',
      }),
    )
    expect(done?.items).toEqual([
      { id: 'a', label: 'a', partial: false },
      { id: 'b', label: 'b', partial: true },
    ])
    expect(done?.recap).toBeNull()
  })

  it('falls back to the end-of-class note when no outcomes were recorded', () => {
    const done = buildDeckDoneLastTime(
      session({
        id: 'prev',
        status: 'completed',
        planItems: [item({ id: 'c', status: 'not_started' })],
        classEndNote: 'Read the story together.',
      }),
    )
    expect(done).toEqual({ items: [], moreCount: 0, recap: 'Read the story together.' })
  })

  it('is null with no outcomes and no note, or no previous class', () => {
    expect(buildDeckDoneLastTime(null)).toBeNull()
    expect(buildDeckDoneLastTime(session({ id: 'p', status: 'completed' }))).toBeNull()
  })

  it('reads legacy prep blocks without inventing completions', () => {
    const done = buildDeckDoneLastTime(
      session({
        id: 'p',
        status: 'completed',
        prepTimeBlocks: [{ id: 'b1', label: 'Warm-up', minutes: 5, objective: '', activityType: 'practice' }],
      }),
    )
    expect(done).toBeNull()
  })
})

describe('buildClassroomDeck', () => {
  it('combines the previous completed class with the current plan', () => {
    const deck = buildClassroomDeck({
      sessions: [
        session({
          id: 'prev',
          status: 'completed',
          scheduledFor: '2026-08-01T10:00:00.000Z',
          planItems: [item({ id: 'a', status: 'completed', label: 'Story 1' })],
        }),
        session({ id: 'cur', status: 'in_progress', scheduledFor: '2026-08-03T10:00:00.000Z' }),
      ],
      current: {
        id: 'cur',
        planItems: [item({ id: 'n', label: 'Story 2', status: 'carried_over' })],
      },
    })
    expect(deck?.lastTime?.items.map((row) => row.label)).toEqual(['Story 1'])
    expect(deck?.planned?.rows.map((row) => row.label)).toEqual(['Story 2'])
  })

  it('never treats the open class as last time', () => {
    const deck = buildClassroomDeck({
      sessions: [
        session({
          id: 'cur',
          status: 'completed',
          planItems: [item({ id: 'a', status: 'completed' })],
        }),
      ],
      current: { id: 'cur' },
    })
    expect(deck).toBeNull()
  })

  it('is null when there is nothing to show', () => {
    expect(buildClassroomDeck({ sessions: [], current: null })).toBeNull()
  })
})
