import { describe, expect, it } from 'vitest'
import {
  adaptPrepTimeBlocksToPlanItems,
  mergePrepBlocksIntoPlanItems,
  projectPlanItemsToPrepTimeBlocks,
  resolveSessionPlanFields,
  sanitizeClassPlanItems,
} from '@/lib/students/class-plan-item'
import type { ClassPrepTimeBlock } from '@/lib/students/class-prep-outline'

describe('class plan items', () => {
  const legacyBlocks: ClassPrepTimeBlock[] = [
    {
      id: 'block-synonyms',
      label: 'Synonyms',
      minutes: 10,
      objective: 'Practice synonym pairs',
      activityType: 'practice',
    },
    {
      id: 'block-story',
      label: 'Workshop Story 2',
      minutes: 20,
      objective: 'Read the story',
      activityType: 'guided-practice',
      teacherMoves: ['Model first paragraph'],
    },
  ]

  it('adapts legacy prepTimeBlocks without changing ids', () => {
    const items = adaptPrepTimeBlocksToPlanItems(legacyBlocks)
    expect(items?.map((row) => row.id)).toEqual(['block-synonyms', 'block-story'])
    expect(items?.[0]?.status).toBe('not_started')
    expect(items?.[1]?.teacherMoves).toEqual(['Model first paragraph'])
  })

  it('resolveSessionPlanFields prefers planItems over prepTimeBlocks', () => {
    const resolved = resolveSessionPlanFields({
      planItems: [
        {
          id: 'block-synonyms',
          label: 'Synonyms',
          minutes: 10,
          activityType: 'practice',
          source: 'teacher',
          status: 'in_progress',
        },
      ],
      prepTimeBlocks: legacyBlocks,
    })
    expect(resolved.planItems).toHaveLength(1)
    expect(resolved.planItems?.[0]?.status).toBe('in_progress')
    expect(resolved.prepTimeBlocks).toEqual([
      {
        id: 'block-synonyms',
        label: 'Synonyms',
        minutes: 10,
        objective: '',
        activityType: 'practice',
      },
    ])
  })

  it('resolveSessionPlanFields adapts legacy blocks with stable ids across reads', () => {
    const raw = { prepTimeBlocks: legacyBlocks }
    const first = resolveSessionPlanFields(raw)
    const second = resolveSessionPlanFields(raw)
    expect(first.planItems?.map((row) => row.id)).toEqual(['block-synonyms', 'block-story'])
    expect(second.planItems?.map((row) => row.id)).toEqual(first.planItems?.map((row) => row.id))
  })

  it('mergePrepBlocksIntoPlanItems preserves status and curriculum refs by id', () => {
    const previous = sanitizeClassPlanItems([
      {
        id: 'block-synonyms',
        label: 'Synonyms',
        minutes: 10,
        activityType: 'practice',
        source: 'curriculum',
        status: 'in_progress',
        curriculumRef: { bookId: 'wonders', unitId: 'u1', partId: 'p-syn' },
        carriedFromSessionId: 'class-14',
      },
    ])
    const edited: ClassPrepTimeBlock[] = [
      {
        id: 'block-synonyms',
        label: 'Synonyms (edited)',
        minutes: 12,
        objective: 'Continue pairs',
        activityType: 'practice',
      },
      {
        id: 'block-new',
        label: 'Comprehension',
        minutes: 8,
        objective: 'Answer questions',
        activityType: 'check',
      },
    ]
    const merged = mergePrepBlocksIntoPlanItems(edited, previous)
    expect(merged).toHaveLength(2)
    expect(merged[0]).toMatchObject({
      id: 'block-synonyms',
      label: 'Synonyms (edited)',
      minutes: 12,
      status: 'in_progress',
      source: 'curriculum',
      carriedFromSessionId: 'class-14',
      curriculumRef: { bookId: 'wonders', unitId: 'u1', partId: 'p-syn' },
    })
    expect(merged[1]).toMatchObject({
      id: 'block-new',
      status: 'not_started',
      source: 'teacher',
    })
  })

  it('reorder keeps the same ids', () => {
    const previous = adaptPrepTimeBlocksToPlanItems(legacyBlocks)
    const reordered = [legacyBlocks[1]!, legacyBlocks[0]!]
    const merged = mergePrepBlocksIntoPlanItems(reordered, previous)
    expect(merged.map((row) => row.id)).toEqual(['block-story', 'block-synonyms'])
  })

  it('projectPlanItemsToPrepTimeBlocks is a lossless outline mirror', () => {
    const items = adaptPrepTimeBlocksToPlanItems(legacyBlocks)
    const projected = projectPlanItemsToPrepTimeBlocks(items)
    expect(projected?.map((row) => row.id)).toEqual(['block-synonyms', 'block-story'])
    expect(adaptPrepTimeBlocksToPlanItems(projected)?.map((row) => row.id)).toEqual([
      'block-synonyms',
      'block-story',
    ])
  })

  it('sanitizeClassPlanItems keeps skipped disposition and drops duplicate ids', () => {
    const items = sanitizeClassPlanItems([
      {
        id: 'a',
        label: 'A',
        activityType: 'practice',
        source: 'teacher',
        status: 'skipped',
        skipDisposition: 'revisit_later',
      },
      {
        id: 'a',
        label: 'Duplicate',
        activityType: 'practice',
        source: 'teacher',
        status: 'completed',
      },
      {
        id: 'b',
        label: 'B',
        activityType: 'practice',
        source: 'teacher',
        status: 'not_reached',
      },
    ])
    expect(items).toHaveLength(2)
    expect(items?.[0]).toMatchObject({ id: 'a', status: 'skipped', skipDisposition: 'revisit_later' })
    expect(items?.[1]?.status).toBe('not_reached')
  })

  it('empty planItems array does not hide legacy prepTimeBlocks', () => {
    const resolved = resolveSessionPlanFields({
      planItems: [],
      prepTimeBlocks: legacyBlocks,
    })
    expect(resolved.planItems?.map((row) => row.id)).toEqual(['block-synonyms', 'block-story'])
    expect(resolved.prepTimeBlocks?.map((row) => row.id)).toEqual(['block-synonyms', 'block-story'])
  })

  it('empty planItems with no legacy prep yields an empty plan', () => {
    expect(resolveSessionPlanFields({ planItems: [], prepTimeBlocks: [] })).toEqual({
      planItems: undefined,
      prepTimeBlocks: undefined,
    })
    expect(resolveSessionPlanFields({ planItems: [], prepTimeBlocks: undefined })).toEqual({
      planItems: undefined,
      prepTimeBlocks: undefined,
    })
  })

  it('non-empty planItems wins even when legacy prepTimeBlocks differ', () => {
    const resolved = resolveSessionPlanFields({
      planItems: [
        {
          id: 'only-canonical',
          label: 'Canonical only',
          minutes: 15,
          activityType: 'practice',
          source: 'teacher',
          status: 'completed',
        },
      ],
      prepTimeBlocks: legacyBlocks,
    })
    expect(resolved.planItems?.map((row) => row.id)).toEqual(['only-canonical'])
    expect(resolved.prepTimeBlocks?.map((row) => row.id)).toEqual(['only-canonical'])
  })

  it('deleting a prep block drops it from the plan and does not resurrect it', () => {
    const previous = sanitizeClassPlanItems([
      {
        id: 'block-synonyms',
        label: 'Synonyms',
        minutes: 10,
        activityType: 'practice',
        source: 'curriculum',
        status: 'in_progress',
        carriedFromSessionId: 'class-14',
        curriculumRef: { bookId: 'wonders', unitId: 'u1', partId: 'p-syn' },
      },
      {
        id: 'block-story',
        label: 'Story',
        minutes: 20,
        activityType: 'guided-practice',
        source: 'teacher',
        status: 'not_started',
      },
    ])
    const afterDelete = mergePrepBlocksIntoPlanItems(
      [
        {
          id: 'block-story',
          label: 'Story',
          minutes: 20,
          objective: 'Read',
          activityType: 'guided-practice',
        },
      ],
      previous,
    )
    expect(afterDelete.map((row) => row.id)).toEqual(['block-story'])
    expect(afterDelete.find((row) => row.id === 'block-synonyms')).toBeUndefined()

    // Second save with the same remaining blocks must not bring the deleted id back.
    const again = mergePrepBlocksIntoPlanItems(
      [
        {
          id: 'block-story',
          label: 'Story',
          minutes: 22,
          objective: 'Read',
          activityType: 'guided-practice',
        },
      ],
      afterDelete,
    )
    expect(again.map((row) => row.id)).toEqual(['block-story'])
    expect(again[0]?.minutes).toBe(22)
  })

  it('deleting from the active plan does not invent replacement rows from previous carry-over metadata', () => {
    const previous = sanitizeClassPlanItems([
      {
        id: 'carried',
        label: 'Synonyms',
        minutes: 10,
        activityType: 'practice',
        source: 'curriculum',
        status: 'carried_over',
        carriedFromSessionId: 'class-14',
      },
    ])
    expect(mergePrepBlocksIntoPlanItems([], previous)).toEqual([])
  })

  it('keeps the homework suggestion refs when the outline is saved again', () => {
    const previous = sanitizeClassPlanItems([
      {
        id: 'plan-ai',
        label: 'Sort cat and dog',
        minutes: 5,
        activityType: 'review',
        source: 'ai',
        status: 'not_started',
        homeworkAssignmentId: 'hwa_class-14',
        homeworkAnalysisId: 'hwi_abcdefgh',
        homeworkSuggestionId: 'hwg_abcdefgh',
      },
    ])
    const merged = mergePrepBlocksIntoPlanItems(
      [{ id: 'plan-ai', label: 'Sort cat and dog', minutes: 6, objective: '', activityType: 'review' }],
      previous,
    )
    expect(merged[0]).toMatchObject({
      homeworkAnalysisId: 'hwi_abcdefgh',
      homeworkSuggestionId: 'hwg_abcdefgh',
      minutes: 6,
    })
    const carried = sanitizeClassPlanItems([{ ...merged[0], status: 'not_started', carriedFromSessionId: 'class-14' }])
    expect(carried?.[0]?.homeworkSuggestionId).toBe('hwg_abcdefgh')
  })
})
