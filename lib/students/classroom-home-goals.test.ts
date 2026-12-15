import { describe, expect, it } from 'vitest'
import {
  buildClassroomHomeLessonLines,
  classroomHomeContextLine,
  classroomHomeLessonHasContent,
  sanitizeClassroomHomeGoals,
} from '@/lib/students/classroom-home-goals'

describe('sanitizeClassroomHomeGoals', () => {
  it('keeps filled lines and drops blanks', () => {
    expect(
      sanitizeClassroomHomeGoals({
        vocabulary: '  8 food words  ',
        grammar: '',
        speaking: 'favourite food',
        extra: 'nope',
      }),
    ).toEqual({ vocabulary: '8 food words', speaking: 'favourite food' })
  })

  it('returns undefined when nothing is filled', () => {
    expect(sanitizeClassroomHomeGoals({ vocabulary: '  ' })).toBeUndefined()
    expect(sanitizeClassroomHomeGoals(null)).toBeUndefined()
  })
})

describe('classroomHomeContextLine', () => {
  it('joins unique book / unit / lesson', () => {
    expect(classroomHomeContextLine(['Workshop', 'Unit 3', 'Unit 3', 'Vocabulary'])).toBe(
      'Workshop · Unit 3 · Vocabulary',
    )
    expect(classroomHomeContextLine(['', null, undefined])).toBeNull()
  })
})

describe('buildClassroomHomeLessonLines', () => {
  it('shows words and grammar without dumping the lesson outline', () => {
    expect(
      buildClassroomHomeLessonLines({
        parts: [
          { id: 'v', title: 'Words to Know', kindLabel: 'Vocabulary', tag: 'vocabulary_in_context' },
          { id: 's', title: 'The River', kindLabel: 'Story', tag: 'main_story' },
          { id: 'g', title: 'I like', kindLabel: 'Grammar', tag: 'grammar' },
          { id: 'y', kindLabel: 'Your Turn', tag: 'your_turn' },
        ],
        words: ['apple', 'bread', 'soup'],
        grammarTarget: 'I like / I don’t like',
      }),
    ).toEqual([
      {
        kind: 'vocabulary',
        label: 'Vocabulary',
        text: 'apple, bread, soup',
        detail: 'apple, bread, soup',
      },
      {
        kind: 'grammar',
        label: 'Grammar',
        text: 'I like / I don’t like',
        detail: 'I like / I don’t like',
      },
    ])
  })

  it('returns nothing when only an outline exists', () => {
    expect(
      buildClassroomHomeLessonLines({
        parts: [
          { id: 'v', kindLabel: 'Vocabulary', tag: 'vocabulary_in_context' },
          { id: 's', kindLabel: 'Story', tag: 'main_story' },
        ],
      }),
    ).toEqual([])
  })

  it('keeps prep blocks that have a real objective', () => {
    expect(
      buildClassroomHomeLessonLines({
        prepTimeBlocks: [
          { id: 'w', label: 'Warm-up', activityType: 'review' },
          { id: 'v', label: 'Vocabulary', activityType: 'practice', objective: 'Learn food words' },
          { id: 'g', label: 'Grammar', activityType: 'guided-practice', objective: 'I like / I don’t like' },
        ],
        words: ['apple', 'bread'],
      }),
    ).toEqual([
      {
        kind: 'vocabulary',
        label: 'Vocabulary',
        text: 'apple, bread',
        detail: 'apple, bread',
      },
      {
        kind: 'grammar',
        label: 'Grammar',
        text: 'I like / I don’t like',
        detail: 'I like / I don’t like',
      },
    ])
  })

  it('falls back to priorities, then session goals, when nothing is planned', () => {
    expect(buildClassroomHomeLessonLines({ prepPriorities: ['Warm up', 'Story'] })).toEqual([
      { text: 'Warm up' },
      { text: 'Story' },
    ])
    expect(buildClassroomHomeLessonLines({ sessionGoals: ['Read pages 10–12'] })).toEqual([
      { text: 'Read pages 10–12' },
    ])
  })
})

describe('classroomHomeLessonHasContent', () => {
  it('is true only when there are real plan lines', () => {
    expect(classroomHomeLessonHasContent({ contextLine: 'Unit 3', lines: [] })).toBe(false)
    expect(classroomHomeLessonHasContent({ contextLine: null, lines: [{ text: 'Warm up' }] })).toBe(true)
    expect(classroomHomeLessonHasContent({ contextLine: null, lines: [] })).toBe(false)
  })
})
