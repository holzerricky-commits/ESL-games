import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { ClassEndReviewList } from '@/components/students/class-end-review-list'
import { CONTENT_PROGRESS_BROWSER_KEY } from '@/lib/students/content-progress'
import {
  applyContentProgressCommand,
  contentProgressPartKey,
  emptyContentProgressStore,
  type ContentProgressPartRef,
  type ContentProgressStore,
} from '@/lib/students/content-progress'
import type { ClassPlanItem } from '@/lib/students/class-plan-item'
import {
  applyPlanItemOutcomes,
  buildClassEndReviewDrafts,
  buildCurriculumConfirmations,
  commitCompletedClass,
  curriculumConfirmCommand,
  curriculumPartFromPlanItem,
  draftWithOutcomeStatus,
  HOMEWORK_REVIEW_RESULT_REQUIRED,
  homeworkReviewsFromDrafts,
  persistEndOfClassReview,
  reviewOutcomesFromDrafts,
  SKIP_CHOICE_REQUIRED_ERROR,
  validateClassEndReviewDrafts,
  type EndOfClassOutcomeStatus,
  type EndOfClassPlanOutcome,
} from '@/lib/students/class-end-review'
import {
  endStudentClassSession,
  hardAutoEndStudentClassSession,
  saveClassPlanItemOutcomes,
} from '@/lib/students/selectors'
import { getStudents, saveStudents } from '@/lib/storage'
import type { StudentClassSession, StudentRecord } from '@/lib/types'

const NOW = '2026-12-17T12:00:00.000Z'
const STORY: ContentProgressPartRef = {
  bookId: 'wonders',
  unitId: 'u3',
  lessonId: 'lesson-1',
  partId: 'part-story',
}
const SYNONYMS: ContentProgressPartRef = { ...STORY, partId: 'part-synonyms' }

class LocalStorageMock {
  private map = new Map<string, string>()

  clear() {
    this.map.clear()
  }

  getItem(key: string) {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null
  }

  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null
  }

  removeItem(key: string) {
    this.map.delete(key)
  }

  setItem(key: string, value: string) {
    this.map.set(key, value)
  }

  get length() {
    return this.map.size
  }
}

function item(overrides: Partial<ClassPlanItem> & Pick<ClassPlanItem, 'id' | 'label'>): ClassPlanItem {
  return {
    source: 'curriculum',
    status: 'not_started',
    activityType: 'practice',
    ...overrides,
  }
}

function storyItem(status: ClassPlanItem['status'] = 'not_started'): ClassPlanItem {
  return item({
    id: 'plan-story',
    label: 'Workshop Story 2',
    minutes: 20,
    objective: 'Read the story',
    status,
    curriculumRef: { ...STORY, pdfPageStart: 12 },
    teacherMoves: ['Model the first paragraph'],
  })
}

function seedStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  const nowIso = '2026-12-17T09:00:00.000Z'
  return {
    id: 'student-1',
    name: 'Lina',
    createdAt: nowIso,
    updatedAt: nowIso,
    assignedQuizIds: [],
    ...overrides,
  }
}

function session(overrides: Partial<StudentClassSession> & Pick<StudentClassSession, 'id'>): StudentClassSession {
  const nowIso = '2026-12-17T09:00:00.000Z'
  return {
    title: 'Today',
    scheduledFor: '2026-12-17T09:00',
    durationMin: 45,
    status: 'in_progress',
    goals: [],
    activities: [],
    plannedVocabulary: [],
    introducedWords: [],
    practicedWords: [],
    reviewedWords: [],
    learnedWords: [],
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  }
}

beforeEach(() => {
  const storage = new LocalStorageMock()
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    writable: true,
    configurable: true,
  })
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage },
    writable: true,
    configurable: true,
  })
})

describe('plan item outcomes', () => {
  const statuses: EndOfClassOutcomeStatus[] = [
    'not_started',
    'in_progress',
    'completed',
    'not_reached',
    'skipped',
  ]

  it('confirms each supported outcome without changing the rest of the row', () => {
    const original = storyItem('in_progress')
    for (const status of statuses) {
      const applied = applyPlanItemOutcomes([original], [{ id: original.id, status }])
      expect(applied.ok).toBe(true)
      if (!applied.ok) return
      expect(applied.items).toHaveLength(1)
      expect(applied.items[0]).toMatchObject({
        id: 'plan-story',
        label: 'Workshop Story 2',
        minutes: 20,
        objective: 'Read the story',
        status,
        curriculumRef: original.curriculumRef,
        teacherMoves: ['Model the first paragraph'],
      })
      expect(applied.items[0]?.skipDisposition).toBeUndefined()
      expect(original.status).toBe('in_progress')
    }
  })

  it('updates an existing row in place and keeps omitted rows', () => {
    const rows = [
      storyItem('not_started'),
      item({ id: 'plan-synonyms', label: 'Synonyms', status: 'in_progress' }),
    ]
    const applied = applyPlanItemOutcomes(rows, [{ id: 'plan-story', status: 'completed' }])
    expect(applied.ok).toBe(true)
    if (!applied.ok) return
    expect(applied.items.map((row) => row.id)).toEqual(['plan-story', 'plan-synonyms'])
    expect(applied.items[0]?.status).toBe('completed')
    expect(applied.items[1]?.status).toBe('in_progress')
    expect(applied.items[1]).toBe(rows[1])
  })

  it('rejects an unknown id and carried_over without editing rows', () => {
    const rows = [storyItem('not_started')]
    const unknown = applyPlanItemOutcomes(rows, [{ id: 'missing', status: 'completed' }])
    const carried = applyPlanItemOutcomes(rows, [
      { id: 'plan-story', status: 'carried_over' as EndOfClassOutcomeStatus },
    ])
    const duplicate = applyPlanItemOutcomes(rows, [
      { id: 'plan-story', status: 'completed' },
      { id: 'plan-story', status: 'skipped' },
    ])
    expect(unknown.ok).toBe(false)
    expect(carried.ok).toBe(false)
    expect(duplicate.ok).toBe(false)
    expect(rows[0]?.status).toBe('not_started')
  })

  it('drops skip disposition when the teacher leaves skipped', () => {
    const skipped = item({
      id: 'plan-story',
      label: 'Story',
      status: 'skipped',
      skipDisposition: 'revisit_later',
    })
    const applied = applyPlanItemOutcomes([skipped], [{ id: 'plan-story', status: 'completed' }])
    expect(applied.ok).toBe(true)
    if (!applied.ok) return
    expect(applied.items[0]?.status).toBe('completed')
    expect(applied.items[0]?.skipDisposition).toBeUndefined()
    expect(skipped.skipDisposition).toBe('revisit_later')
  })

  it('keeps a skip disposition until the teacher changes it', () => {
    const skipped = item({
      id: 'plan-story',
      label: 'Story',
      status: 'skipped',
      skipDisposition: 'revisit_later',
    })
    const kept = applyPlanItemOutcomes([skipped], [{ id: 'plan-story', status: 'skipped' }])
    expect(kept.ok).toBe(true)
    if (!kept.ok) return
    expect(kept.items[0]).toBe(skipped)

    const changed = applyPlanItemOutcomes([skipped], [
      { id: 'plan-story', status: 'skipped', skipDisposition: 'permanent' },
    ])
    expect(changed.ok).toBe(true)
    if (!changed.ok) return
    expect(changed.items[0]?.skipDisposition).toBe('permanent')
    expect(changed.items[0]?.status).toBe('skipped')
    expect(skipped.skipDisposition).toBe('revisit_later')
  })

  it('does not invent a disposition for a new skip and rejects an unknown one', () => {
    const original = storyItem('in_progress')
    const applied = applyPlanItemOutcomes([original], [{ id: original.id, status: 'skipped' }])
    expect(applied.ok).toBe(true)
    if (!applied.ok) return
    expect(applied.items[0]?.status).toBe('skipped')
    expect(applied.items[0]?.skipDisposition).toBeUndefined()
    expect(original.status).toBe('in_progress')

    const invalid = applyPlanItemOutcomes([original], [
      { id: original.id, status: 'skipped', skipDisposition: 'later' } as EndOfClassPlanOutcome,
    ])
    expect(invalid.ok).toBe(false)
    expect(original.status).toBe('in_progress')
  })
})

describe('curriculum confirmation', () => {
  it('does not confirm curriculum when the plan row is completed without a check', () => {
    const rows = [storyItem('completed')]
    const built = buildCurriculumConfirmations('stu_a', 'class-1', rows, [
      { id: 'plan-story', status: 'completed', confirmCurriculum: false },
    ])
    expect(built).toEqual({ ok: true, confirms: [] })
    expect(curriculumPartFromPlanItem(item({ id: 'plan-unit', label: 'Unit', curriculumRef: { bookId: 'wonders', unitId: 'u3' } }))).toBeNull()
  })

  it('builds one end-of-class confirm for an explicit check', () => {
    const built = buildCurriculumConfirmations('stu_a', 'class-1', [storyItem()], [
      { id: 'plan-story', status: 'not_reached', confirmCurriculum: true },
    ])
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.confirms).toHaveLength(1)
    const command = curriculumConfirmCommand(built.confirms[0]!)
    expect(command).toEqual({
      action: 'confirm',
      confirmed: true,
      studentId: 'stu_a',
      part: STORY,
      status: 'completed',
      source: 'end_class',
      confirmedInSessionId: 'class-1',
    })
    const applied = applyContentProgressCommand(emptyContentProgressStore(), command, { now: NOW })
    expect(applied.ok).toBe(true)
    if (!applied.ok) return
    expect(applied.record?.status).toBe('completed')
    expect(applied.record?.part).toEqual(STORY)
  })

  it('collapses two checks for the same part into one confirm', () => {
    const second = storyItem()
    second.id = 'plan-story-again'
    const built = buildCurriculumConfirmations('stu_a', 'class-1', [storyItem(), second], [
      { id: 'plan-story', status: 'completed', confirmCurriculum: true },
      { id: 'plan-story-again', status: 'completed', confirmCurriculum: true },
    ])
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.confirms.map((row) => row.partKey)).toEqual([contentProgressPartKey(STORY)])
  })

  it('rejects a curriculum check when the plan row has no lesson part', () => {
    const partial = item({
      id: 'plan-unit',
      label: 'Unit work',
      curriculumRef: { bookId: 'wonders', unitId: 'u3' },
    })
    const built = buildCurriculumConfirmations('stu_a', 'class-1', [partial], [
      { id: 'plan-unit', status: 'completed', confirmCurriculum: true },
    ])
    expect(built.ok).toBe(false)
  })

  it('ignores bookmarks, page position, and elapsed time', () => {
    const rows = [storyItem('not_started')]
    const sessionEvidence = {
      bookmarkAtEnd: { bookId: 'wonders', pdfPage: 14, unitId: 'u3' },
      pdfPage: 14,
      elapsedMinutes: 45,
      planItems: rows,
    }
    const applied = applyPlanItemOutcomes(sessionEvidence.planItems, [])
    expect(applied.ok).toBe(true)
    if (!applied.ok) return
    expect(applied.items[0]?.status).toBe('not_started')
    const withNoise = [
      {
        id: 'plan-story',
        status: 'not_started' as const,
        confirmCurriculum: false,
        bookmarkAtEnd: sessionEvidence.bookmarkAtEnd,
        pdfPage: sessionEvidence.pdfPage,
        elapsedMinutes: sessionEvidence.elapsedMinutes,
      },
    ] as EndOfClassPlanOutcome[]
    const built = buildCurriculumConfirmations('stu_a', 'class-1', rows, withNoise)
    expect(built).toEqual({ ok: true, confirms: [] })
  })
})

describe('review drafts', () => {
  it('starts the curriculum check unchecked even when the plan row is done', () => {
    const drafts = buildClassEndReviewDrafts([storyItem('completed')], emptyContentProgressStore(), 'stu_a')
    expect(drafts[0]).toMatchObject({
      status: 'completed',
      confirmCurriculum: false,
      alreadyConfirmed: false,
      curriculumEligible: true,
      locked: false,
    })
    expect(reviewOutcomesFromDrafts(drafts)[0]?.confirmCurriculum).toBe(false)
    expect(reviewOutcomesFromDrafts(drafts)[0]?.skipDisposition).toBeUndefined()
  })

  it('requires an explicit skip choice and keeps a legacy skip unset', () => {
    const stored = buildClassEndReviewDrafts(
      [item({ id: 'plan-story', label: 'Story', status: 'skipped', skipDisposition: 'revisit_later' })],
      emptyContentProgressStore(),
      'stu_a',
    )
    expect(stored[0]).toMatchObject({
      status: 'skipped',
      skipDisposition: 'revisit_later',
      legacySkipWithoutDisposition: false,
    })
    expect(validateClassEndReviewDrafts(stored)).toEqual({ ok: true })
    expect(reviewOutcomesFromDrafts(stored)[0]?.skipDisposition).toBe('revisit_later')

    const legacy = buildClassEndReviewDrafts(
      [item({ id: 'plan-story', label: 'Story', status: 'skipped' })],
      emptyContentProgressStore(),
      'stu_a',
    )
    expect(legacy[0]?.legacySkipWithoutDisposition).toBe(true)
    expect(legacy[0]?.skipDisposition).toBeUndefined()
    expect(validateClassEndReviewDrafts(legacy)).toEqual({ ok: true })
    expect(reviewOutcomesFromDrafts(legacy)[0]?.skipDisposition).toBeUndefined()

    const fresh = draftWithOutcomeStatus(stored[0]!, 'completed')
    expect(fresh.skipDisposition).toBeUndefined()
    const skippedAgain = draftWithOutcomeStatus(fresh, 'skipped')
    expect(skippedAgain).toMatchObject({
      status: 'skipped',
      skipDisposition: undefined,
      legacySkipWithoutDisposition: false,
    })
    expect(validateClassEndReviewDrafts([skippedAgain])).toEqual({
      ok: false,
      error: SKIP_CHOICE_REQUIRED_ERROR,
    })
    const chosen = { ...skippedAgain, skipDisposition: 'permanent' as const }
    expect(validateClassEndReviewDrafts([chosen])).toEqual({ ok: true })
    expect(reviewOutcomesFromDrafts([chosen])[0]?.skipDisposition).toBe('permanent')

    const html = renderToStaticMarkup(
      createElement(ClassEndReviewList, {
        drafts: [
          skippedAgain,
          {
            ...chosen,
            id: 'plan-carried',
            label: 'Warm-up',
            status: 'not_started',
            skipDisposition: undefined,
            carriedOver: true,
            legacySkipWithoutDisposition: false,
          },
        ],
        disabled: false,
        onStatusChange: () => {},
        onSkipDispositionChange: () => {},
        onCurriculumChange: () => {},
        onHomeworkCompletionChange: () => {},
      }),
    )
    expect(html).toContain('Skip for now')
    expect(html).toContain('Skip permanently')
    expect(html).toContain('aria-label="Skip for Story"')
    expect(html).toContain('Carried over')
    expect(html).toContain('aria-label="Outcome for Warm-up"')
  })

  it('requires the student result when a homework review row is marked done', () => {
    const drafts = buildClassEndReviewDrafts(
      [
        item({
          id: 'hwr_hwa_class-1',
          label: 'Read page 2',
          source: 'homework_review',
          homeworkAssignmentId: 'hwa_class-1',
          status: 'completed',
        }),
      ],
      emptyContentProgressStore(),
      'stu_a',
    )
    expect(drafts[0]?.homeworkAssignmentId).toBe('hwa_class-1')
    expect(validateClassEndReviewDrafts(drafts)).toEqual({
      ok: false,
      error: HOMEWORK_REVIEW_RESULT_REQUIRED,
    })
    const chosen = { ...drafts[0]!, homeworkCompletion: 'not_completed' as const }
    expect(validateClassEndReviewDrafts([chosen])).toEqual({ ok: true })
    expect(homeworkReviewsFromDrafts([chosen])).toEqual([
      { assignmentId: 'hwa_class-1', completion: 'not_completed' },
    ])
    expect(draftWithOutcomeStatus(chosen, 'not_reached').homeworkCompletion).toBeUndefined()
    const html = renderToStaticMarkup(
      createElement(ClassEndReviewList, {
        drafts: [chosen],
        disabled: false,
        onStatusChange: () => {},
        onSkipDispositionChange: () => {},
        onCurriculumChange: () => {},
        onHomeworkCompletionChange: () => {},
      }),
    )
    expect(html).toContain('Student did the homework')
    expect(html).toContain('Student didn')
    expect(html).toContain('not_completed')
    expect(html).toContain('aria-label="Homework result for Read page 2"')
  })

  it('keeps an already completed part checked and sends that confirm again', () => {
    const store = emptyContentProgressStore()
    const confirmed = applyContentProgressCommand(
      store,
      curriculumConfirmCommand({
        studentId: 'stu_a',
        sessionId: 'class-earlier',
        part: STORY,
        partKey: contentProgressPartKey(STORY),
      }),
      { now: NOW },
    )
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return
    const drafts = buildClassEndReviewDrafts([storyItem('not_started')], confirmed.store, 'stu_a')
    expect(drafts[0]?.alreadyConfirmed).toBe(true)
    expect(drafts[0]?.confirmCurriculum).toBe(false)
    expect(reviewOutcomesFromDrafts(drafts)[0]?.confirmCurriculum).toBe(true)
  })

  it('leaves a carried-over row out of the outcome patch', () => {
    const rows = [
      item({ id: 'plan-old', label: 'Old task', status: 'carried_over' }),
      storyItem(),
    ]
    const drafts = buildClassEndReviewDrafts(rows, emptyContentProgressStore(), 'stu_a')
    expect(drafts[0]?.locked).toBe(true)
    const outcomes = reviewOutcomesFromDrafts(drafts)
    expect(outcomes.map((row) => row.id)).toEqual(['plan-story'])
    const applied = applyPlanItemOutcomes(rows, outcomes)
    expect(applied.ok).toBe(true)
    if (!applied.ok) return
    expect(applied.items[0]?.status).toBe('carried_over')
  })
})

describe('persist end-of-class review', () => {
  function harness(initial: ContentProgressStore = emptyContentProgressStore()) {
    let store = initial
    const calls: string[] = []
    let sessionStatus = 'in_progress'
    const confirmErrors = new Set<string>()
    return {
      calls,
      getStore: () => store,
      getSessionStatus: () => sessionStatus,
      failPart(partKey: string) {
        confirmErrors.add(partKey)
      },
      clearFailures() {
        confirmErrors.clear()
      },
      deps: {
        saveOutcomes: () => {
          calls.push('save')
          return { ok: true as const }
        },
        flushStudents: async () => {
          calls.push('flush')
        },
        confirmProgress: async (body: ReturnType<typeof curriculumConfirmCommand>) => {
          calls.push('confirm')
          const key = contentProgressPartKey(body.part)
          if (confirmErrors.has(key)) return { ok: false as const, error: 'Could not save curriculum progress.' }
          const applied = applyContentProgressCommand(store, body, { now: NOW })
          if (!applied.ok) return { ok: false as const, error: applied.error }
          store = applied.store
          return { ok: true as const }
        },
      },
      markCompleted() {
        sessionStatus = 'completed'
      },
    }
  }

  it('saves outcomes before curriculum confirms and does not complete the session', async () => {
    const box = harness()
    const result = await persistEndOfClassReview(
      {
        studentId: 'stu_a',
        sessionId: 'class-1',
        items: [storyItem()],
        outcomes: [{ id: 'plan-story', status: 'completed', confirmCurriculum: true }],
      },
      box.deps,
    )
    expect(result).toEqual({ ok: true, confirmedPartKeys: [contentProgressPartKey(STORY)] })
    expect(box.calls).toEqual(['save', 'flush', 'confirm'])
    expect(box.getSessionStatus()).toBe('in_progress')
    expect(box.getStore().byStudent.stu_a?.parts[contentProgressPartKey(STORY)]?.status).toBe('completed')
  })

  it('keeps plan completion separate from curriculum progress', async () => {
    const box = harness()
    const result = await persistEndOfClassReview(
      {
        studentId: 'stu_a',
        sessionId: 'class-1',
        items: [storyItem()],
        outcomes: [{ id: 'plan-story', status: 'completed' }],
      },
      box.deps,
    )
    expect(result.ok).toBe(true)
    expect(box.calls).toEqual(['save', 'flush'])
    expect(box.getStore().byStudent.stu_a).toBeUndefined()
  })

  it('updates only the confirmed student and keeps a single record when repeated', async () => {
    const prior = applyContentProgressCommand(
      emptyContentProgressStore(),
      curriculumConfirmCommand({
        studentId: 'stu_b',
        sessionId: 'class-b',
        part: SYNONYMS,
        partKey: contentProgressPartKey(SYNONYMS),
      }),
      { now: NOW },
    )
    expect(prior.ok).toBe(true)
    if (!prior.ok) return
    const box = harness(prior.store)
    const input = {
      studentId: 'stu_a',
      sessionId: 'class-1',
      items: [storyItem(), item({ id: 'plan-synonyms', label: 'Synonyms', curriculumRef: SYNONYMS })],
      outcomes: [
        { id: 'plan-story', status: 'completed', confirmCurriculum: true },
        { id: 'plan-synonyms', status: 'not_started' },
      ] satisfies EndOfClassPlanOutcome[],
    }
    expect((await persistEndOfClassReview(input, box.deps)).ok).toBe(true)
    expect((await persistEndOfClassReview(input, box.deps)).ok).toBe(true)
    const studentA = box.getStore().byStudent.stu_a?.parts ?? {}
    expect(Object.keys(studentA)).toEqual([contentProgressPartKey(STORY)])
    expect(studentA[contentProgressPartKey(STORY)]?.status).toBe('completed')
    expect(box.getStore().byStudent.stu_b?.parts[contentProgressPartKey(SYNONYMS)]?.status).toBe('completed')
    expect(box.getStore().byStudent.stu_b?.parts[contentProgressPartKey(SYNONYMS)]?.confirmedInSessionId).toBe(
      'class-b',
    )
  })

  it('stops before curriculum writes when the student save fails', async () => {
    const box = harness()
    const result = await persistEndOfClassReview(
      {
        studentId: 'stu_a',
        sessionId: 'class-1',
        items: [storyItem()],
        outcomes: [{ id: 'plan-story', status: 'completed', confirmCurriculum: true }],
      },
      {
        ...box.deps,
        saveOutcomes: () => ({ ok: false, error: 'Could not save the class plan.' }),
      },
    )
    expect(result).toMatchObject({ ok: false, confirmedPartKeys: [] })
    expect(box.calls).toEqual([])
    expect(box.getSessionStatus()).toBe('in_progress')
    expect(box.getStore().byStudent.stu_a).toBeUndefined()
  })

  it('keeps an earlier confirm when a later one fails and does not complete the session', async () => {
    const box = harness()
    box.failPart(contentProgressPartKey(SYNONYMS))
    const result = await persistEndOfClassReview(
      {
        studentId: 'stu_a',
        sessionId: 'class-1',
        items: [
          storyItem(),
          item({ id: 'plan-synonyms', label: 'Synonyms', curriculumRef: SYNONYMS }),
        ],
        outcomes: [
          { id: 'plan-story', status: 'completed', confirmCurriculum: true },
          { id: 'plan-synonyms', status: 'completed', confirmCurriculum: true },
        ],
      },
      box.deps,
    )
    expect(result).toEqual({
      ok: false,
      error: 'Could not save curriculum progress.',
      confirmedPartKeys: [contentProgressPartKey(STORY)],
    })
    expect(box.getStore().byStudent.stu_a?.parts[contentProgressPartKey(STORY)]?.status).toBe('completed')
    expect(box.getStore().byStudent.stu_a?.parts[contentProgressPartKey(SYNONYMS)]).toBeUndefined()
    expect(box.getSessionStatus()).toBe('in_progress')

    box.clearFailures()
    const retry = await persistEndOfClassReview(
      {
        studentId: 'stu_a',
        sessionId: 'class-1',
        items: [
          storyItem(),
          item({ id: 'plan-synonyms', label: 'Synonyms', curriculumRef: SYNONYMS }),
        ],
        outcomes: [
          { id: 'plan-story', status: 'completed', confirmCurriculum: true },
          { id: 'plan-synonyms', status: 'completed', confirmCurriculum: true },
        ],
      },
      box.deps,
    )
    expect(retry.ok).toBe(true)
    expect(Object.keys(box.getStore().byStudent.stu_a?.parts ?? {}).sort()).toEqual(
      [contentProgressPartKey(STORY), contentProgressPartKey(SYNONYMS)].sort(),
    )
  })

  it('does not confirm curriculum when flushing the class plan fails', async () => {
    const box = harness()
    const result = await persistEndOfClassReview(
      {
        studentId: 'stu_a',
        sessionId: 'class-1',
        items: [storyItem()],
        outcomes: [{ id: 'plan-story', status: 'completed', confirmCurriculum: true }],
      },
      {
        ...box.deps,
        flushStudents: async () => {
          throw new Error('Could not save students. Try again.')
        },
      },
    )
    expect(result.ok).toBe(false)
    expect(box.calls).toEqual(['save'])
    expect(box.getStore().byStudent.stu_a).toBeUndefined()
    expect(box.getSessionStatus()).toBe('in_progress')
  })
})

describe('commit completed class', () => {
  it('restores the in-progress class when the finished-class save fails', async () => {
    let status = 'in_progress'
    const result = await commitCompletedClass({
      endClass: () => {
        status = 'completed'
        return { ok: true }
      },
      flushStudents: async () => {
        throw new Error('Could not save students. Try again.')
      },
      restoreInProgress: async () => {
        status = 'in_progress'
      },
    })
    expect(result.ok).toBe(false)
    expect(status).toBe('in_progress')
  })

  it('leaves the class in progress when ending itself fails', async () => {
    let flushed = false
    const result = await commitCompletedClass({
      endClass: () => ({ ok: false, error: 'This class is not in progress.' }),
      flushStudents: async () => {
        flushed = true
      },
      restoreInProgress: async () => {
        throw new Error('should not restore')
      },
    })
    expect(result).toEqual({ ok: false, error: 'This class is not in progress.' })
    expect(flushed).toBe(false)
  })

  it('keeps the in-progress snapshot when restoring the save also fails', async () => {
    let status = 'in_progress'
    const result = await commitCompletedClass({
      endClass: () => {
        status = 'completed'
        return { ok: true }
      },
      flushStudents: async () => {
        throw new Error('disk down')
      },
      restoreInProgress: async () => {
        status = 'in_progress'
        throw new Error('disk still down')
      },
    })
    expect(result).toEqual({ ok: false, error: 'disk down' })
    expect(status).toBe('in_progress')
  })
})

describe('saved class plan outcomes', () => {
  function liveStudent(): StudentRecord {
    return seedStudent({
      scheduledClasses: [
        session({
          id: 'class-live',
          planItems: [
            storyItem('not_started'),
            item({ id: 'plan-synonyms', label: 'Synonyms', status: 'in_progress', minutes: 10 }),
            item({ id: 'plan-skipped', label: 'Warm-up', status: 'not_started', minutes: 5 }),
            item({ id: 'plan-reached', label: 'Questions', status: 'not_started', minutes: 8 }),
            item({ id: 'plan-open', label: 'Speaking', status: 'not_started', minutes: 7 }),
          ],
        }),
        session({
          id: 'class-past',
          status: 'completed',
          classEndedAt: '2026-12-10T10:00:00.000Z',
          planItems: [item({ id: 'plan-old', label: 'Last story', status: 'completed', minutes: 15 })],
        }),
      ],
    })
  }

  it('saves each outcome on the live session and leaves history and other students alone', () => {
    const other = seedStudent({
      id: 'student-2',
      name: 'Mei',
      scheduledClasses: [
        session({
          id: 'class-other',
          planItems: [item({ id: 'plan-other', label: 'Other story', status: 'not_started' })],
        }),
      ],
    })
    saveStudents([liveStudent(), other])
    const pastBefore = getStudents()
      .find((row) => row.id === 'student-1')
      ?.scheduledClasses?.find((row) => row.id === 'class-past')
    const otherBefore = getStudents().find((row) => row.id === 'student-2')

    const saved = saveClassPlanItemOutcomes('student-1', 'class-live', [
      { id: 'plan-story', status: 'completed' },
      { id: 'plan-synonyms', status: 'in_progress' },
      { id: 'plan-skipped', status: 'skipped' },
      { id: 'plan-reached', status: 'not_reached' },
      { id: 'plan-open', status: 'not_started' },
    ])
    expect(saved).toEqual({ ok: true })

    const students = getStudents()
    const live = students
      .find((row) => row.id === 'student-1')
      ?.scheduledClasses?.find((row) => row.id === 'class-live')
    expect(live?.status).toBe('in_progress')
    expect(live?.classEndedAt).toBeUndefined()
    expect(live?.planItems?.map((row) => [row.id, row.status])).toEqual([
      ['plan-story', 'completed'],
      ['plan-synonyms', 'in_progress'],
      ['plan-skipped', 'skipped'],
      ['plan-reached', 'not_reached'],
      ['plan-open', 'not_started'],
    ])
    expect(live?.planItems?.[0]?.curriculumRef).toMatchObject(STORY)
    expect(live?.prepTimeBlocks?.map((row) => row.id)).toEqual([
      'plan-story',
      'plan-synonyms',
      'plan-skipped',
      'plan-reached',
      'plan-open',
    ])
    expect(localStorage.getItem(CONTENT_PROGRESS_BROWSER_KEY)).toBeNull()

    const past = students
      .find((row) => row.id === 'student-1')
      ?.scheduledClasses?.find((row) => row.id === 'class-past')
    expect(past).toEqual(pastBefore)
    expect(students.find((row) => row.id === 'student-2')).toEqual(otherBefore)

    const again = saveClassPlanItemOutcomes('student-1', 'class-live', [
      { id: 'plan-story', status: 'completed' },
    ])
    expect(again.ok).toBe(true)
    const replayed = getStudents()
      .find((row) => row.id === 'student-1')
      ?.scheduledClasses?.find((row) => row.id === 'class-live')
    expect(replayed?.planItems?.filter((row) => row.id === 'plan-story')).toHaveLength(1)
    expect(replayed?.planItems?.find((row) => row.id === 'plan-synonyms')?.status).toBe('in_progress')
  })

  it('rejects unknown ids and edits to a finished session', () => {
    saveStudents([liveStudent()])
    const before = JSON.stringify(getStudents())
    expect(saveClassPlanItemOutcomes('student-1', 'class-live', [{ id: 'missing', status: 'completed' }]).ok).toBe(
      false,
    )
    expect(
      saveClassPlanItemOutcomes('student-1', 'class-live', [
        { id: 'plan-story', status: 'carried_over' as EndOfClassOutcomeStatus },
      ]).ok,
    ).toBe(false)
    expect(saveClassPlanItemOutcomes('student-1', 'class-past', [{ id: 'plan-old', status: 'skipped' }]).ok).toBe(
      false,
    )
    expect(JSON.stringify(getStudents())).toBe(before)
  })

  it('adapts legacy prep blocks and stores the confirmed status on the plan', () => {
    saveStudents([
      seedStudent({
        scheduledClasses: [
          session({
            id: 'class-live',
            prepTimeBlocks: [
              {
                id: 'block-story',
                label: 'Workshop Story 2',
                minutes: 20,
                objective: 'Read the story',
                activityType: 'guided-practice',
              },
            ],
          }),
        ],
      }),
    ])
    const saved = saveClassPlanItemOutcomes('student-1', 'class-live', [
      { id: 'block-story', status: 'in_progress' },
    ])
    expect(saved.ok).toBe(true)
    const live = getStudents()
      .find((row) => row.id === 'student-1')
      ?.scheduledClasses?.find((row) => row.id === 'class-live')
    expect(live?.status).toBe('in_progress')
    expect(live?.planItems?.map((row) => ({ id: row.id, status: row.status }))).toEqual([
      { id: 'block-story', status: 'in_progress' },
    ])
    expect(live?.prepTimeBlocks?.[0]?.id).toBe('block-story')
  })

  it('does not change the stored plan when the student save fails', () => {
    saveStudents([liveStudent()])
    const before = localStorage.getItem('esl_students')
    localStorage.setItem = () => {
      throw new DOMException('quota', 'QuotaExceededError')
    }
    const saved = saveClassPlanItemOutcomes('student-1', 'class-live', [
      { id: 'plan-story', status: 'completed' },
    ])
    expect(saved.ok).toBe(false)
    expect(localStorage.getItem('esl_students')).toBe(before)
  })

  it('does not complete plan items or curriculum progress from a bookmark or hard auto-end', () => {
    saveStudents([liveStudent()])
    const ended = endStudentClassSession('student-1', 'class-live', {
      bookmarkAtEnd: { bookId: 'wonders', pdfPage: 14, unitId: 'u3' },
    })
    expect(ended.ok).toBe(true)
    const completed = getStudents()
      .find((row) => row.id === 'student-1')
      ?.scheduledClasses?.find((row) => row.id === 'class-live')
    expect(completed?.status).toBe('completed')
    expect(completed?.planReviewCompletedAt).toBeUndefined()
    expect(completed?.bookmarkAtEnd).toEqual({ bookId: 'wonders', pdfPage: 14, unitId: 'u3' })
    expect(completed?.planItems?.find((row) => row.id === 'plan-story')?.status).toBe('not_started')
    expect(localStorage.getItem(CONTENT_PROGRESS_BROWSER_KEY)).toBeNull()

    saveStudents([
      seedStudent({
        id: 'student-2',
        name: 'Mei',
        scheduledClasses: [
          session({
            id: 'class-auto',
            planItems: [storyItem('not_started')],
            extendedMinutesTotal: 15,
          }),
        ],
      }),
    ])
    const auto = hardAutoEndStudentClassSession('student-2', 'class-auto')
    expect(auto.ok).toBe(true)
    const autoSession = getStudents()
      .find((row) => row.id === 'student-2')
      ?.scheduledClasses?.find((row) => row.id === 'class-auto')
    expect(autoSession?.status).toBe('completed')
    expect(autoSession?.planReviewCompletedAt).toBeUndefined()
    expect(autoSession?.planItems?.[0]?.status).toBe('not_started')
    expect(localStorage.getItem(CONTENT_PROGRESS_BROWSER_KEY)).toBeNull()
  })
})
