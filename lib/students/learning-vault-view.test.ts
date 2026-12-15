import { describe, expect, it } from 'vitest'
import type { LessonVaultCard } from '@/lib/lesson-vault/types'
import {
  buildLearningVaultView,
  learningMoveStatus,
  learningStatusLabel,
  listWelcomeSoftWordTiles,
  listWelcomeSoftWords,
  pickWelcomeTalkCloze,
  welcomeTalkCloze,
  welcomeWarmupLetterBlank,
} from '@/lib/students/learning-vault-view'
import { REVIEW_WORD_CAP } from '@/lib/students/classroom-home-continuity'

function card(partial: Partial<LessonVaultCard> & Pick<LessonVaultCard, 'id' | 'word'>): LessonVaultCard {
  return {
    bookId: 'b',
    unitId: 'u',
    lessonId: 'l1',
    lessonTitle: 'Lesson 1',
    partId: 'p',
    partTitle: 'Story',
    sentence: '',
    meaning: '',
    chinese: '',
    imageUrl: '',
    pictureSource: '',
    pictureChoices: [],
    pictureChoiceIndex: 0,
    autoPicture: '',
    pdfPage: 1,
    reviewStatus: 'unchecked',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

describe('buildLearningVaultView', () => {
  it('groups cards by vault word key and keeps the weaker status', () => {
    const view = buildLearningVaultView({
      cards: [
        card({
          id: '1',
          word: 'feathers',
          lessonId: 'l1',
          lessonTitle: 'Birds',
          reviewStatus: 'learned',
          updatedAt: '2026-01-02T00:00:00.000Z',
        }),
        card({
          id: '2',
          word: 'feather',
          lessonId: 'l2',
          lessonTitle: 'Nest',
          reviewStatus: 'practising',
          updatedAt: '2026-01-03T00:00:00.000Z',
        }),
      ],
    })
    expect(view.practising).toHaveLength(1)
    expect(view.practising[0]!.wordKey).toBe('feather')
    expect(view.practising[0]!.lessonTitles).toEqual(['Birds', 'Nest'])
    expect(view.practising[0]!.cardIds).toEqual(['1', '2'])
    expect(view.learned).toHaveLength(0)
    expect(view.practiceWords).toEqual([view.practising[0]!.word])
  })

  it('hides vault words and drops matching typed entries', () => {
    const view = buildLearningVaultView({
      cards: [card({ id: '1', word: 'river', reviewStatus: 'unchecked' })],
      hidden: ['river'],
      manualEntries: [
        { word: 'river', strength: 'needs_practice', source: 'manual', updatedAt: '2026-01-01T00:00:00.000Z' },
        { word: 'hill', strength: 'strong', source: 'manual', updatedAt: '2026-01-01T00:00:00.000Z' },
      ],
    })
    expect(view.unchecked).toHaveLength(0)
    expect(view.addedByYou.map((row) => row.word)).toEqual(['hill'])
  })

  it('keeps typed words only when there is no vault card', () => {
    const view = buildLearningVaultView({
      cards: [card({ id: '1', word: 'apple', reviewStatus: 'mastered' })],
      manualEntries: [
        { word: 'apple', strength: 'needs_practice', source: 'manual', updatedAt: '2026-01-01T00:00:00.000Z' },
        { word: 'banana', strength: 'needs_practice', source: 'manual', updatedAt: '2026-01-01T00:00:00.000Z' },
      ],
    })
    expect(view.mastered).toHaveLength(1)
    expect(view.addedByYou.map((row) => row.word)).toEqual(['banana'])
  })
})

describe('learningMoveStatus', () => {
  it('moves soft words to learned and solid words back to practising', () => {
    expect(learningMoveStatus('unchecked')).toBe('learned')
    expect(learningMoveStatus('practising')).toBe('learned')
    expect(learningMoveStatus('learned')).toBe('practising')
    expect(learningMoveStatus('mastered')).toBe('practising')
  })
})

describe('learningStatusLabel', () => {
  it('uses teacher-facing vault labels', () => {
    expect(learningStatusLabel('unchecked')).toBe('Not checked')
    expect(learningStatusLabel('practising')).toBe('Practising')
    expect(learningStatusLabel('learned')).toBe('Learned')
    expect(learningStatusLabel('mastered')).toBe('Mastered')
  })
})

describe('welcomeWarmupLetterBlank', () => {
  it('uses one underscore per letter and keeps spaces and punctuation', () => {
    expect(welcomeWarmupLetterBlank('oven')).toBe('____')
    expect(welcomeWarmupLetterBlank('fruit salad')).toBe('_____ _____')
    expect(welcomeWarmupLetterBlank("don't")).toBe("___'_")
    expect(welcomeWarmupLetterBlank('co-op')).toBe('__-__')
  })
})

describe('listWelcomeSoftWords', () => {
  it('returns only soft words, drops hidden, prefers pictured, and caps at REVIEW_WORD_CAP', () => {
    const cards = [
      card({
        id: '1',
        word: 'a',
        reviewStatus: 'unchecked',
        imageUrl: 'https://img/a.jpg',
        updatedAt: '2026-01-05T00:00:00.000Z',
      }),
      card({ id: '2', word: 'b', reviewStatus: 'practising', updatedAt: '2026-01-04T00:00:00.000Z' }),
      card({ id: '3', word: 'c', reviewStatus: 'practising', updatedAt: '2026-01-03T00:00:00.000Z' }),
      card({ id: '4', word: 'd', reviewStatus: 'unchecked', updatedAt: '2026-01-02T00:00:00.000Z' }),
      card({ id: '5', word: 'e', reviewStatus: 'learned', updatedAt: '2026-01-06T00:00:00.000Z' }),
      card({ id: '6', word: 'f', reviewStatus: 'mastered', updatedAt: '2026-01-07T00:00:00.000Z' }),
    ]
    // Pictured soft first, then newest soft; hidden "b" dropped; learned/mastered out.
    expect(listWelcomeSoftWords({ cards, hidden: ['b'], cap: REVIEW_WORD_CAP })).toEqual(['a', 'c', 'd'])
    expect(listWelcomeSoftWords({ cards, hidden: ['b'] })).toHaveLength(REVIEW_WORD_CAP)
    expect(listWelcomeSoftWordTiles({ cards, hidden: ['b'], cap: REVIEW_WORD_CAP })[0]).toMatchObject({
      word: 'a',
      imageUrl: 'https://img/a.jpg',
      status: 'unchecked',
      chinese: '',
      sentence: '',
    })
  })

  it('keeps the vault sentence on welcome tiles', () => {
    const tiles = listWelcomeSoftWordTiles({
      cards: [
        card({
          id: '1',
          word: 'oven',
          sentence: 'They bake the bread in the oven.',
          reviewStatus: 'unchecked',
        }),
      ],
    })
    expect(tiles[0]?.sentence).toBe('They bake the bread in the oven.')
  })
})

describe('welcomeTalkCloze', () => {
  it('blanks the card word and ignores a match inside a longer word', () => {
    expect(welcomeTalkCloze('They bake the bread in the oven.', 'oven')).toEqual({
      before: 'They bake the bread in the ',
      after: '.',
      word: 'oven',
    })
    expect(welcomeTalkCloze('The ovens are hot.', 'oven')).toBeNull()
    expect(welcomeTalkCloze('Turn the Oven off.', 'oven')?.word).toBe('Oven')
  })

  it('picks the first tile whose sentence contains its word', () => {
    expect(
      pickWelcomeTalkCloze([
        { word: 'recipe', sentence: 'Read the page.' },
        { word: 'oven', sentence: 'Put the pan in the oven.' },
      ]),
    ).toEqual({
      before: 'Put the pan in the ',
      after: '.',
      word: 'oven',
    })
    expect(pickWelcomeTalkCloze([{ word: 'oven', sentence: '' }])).toBeNull()
  })
})

describe('listWelcomeSoftWords last class', () => {
  it('strips student-avatar URLs, keeps Chinese, and prefers last-class soft cards', () => {
    const cards = [
      card({
        id: 'old',
        word: 'river',
        lessonId: 'old-lesson',
        reviewStatus: 'unchecked',
        imageUrl: 'https://img/river.jpg',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
      card({
        id: 'last-a',
        word: 'oven',
        lessonId: 'last-lesson',
        bookId: 'book',
        unitId: 'unit',
        reviewStatus: 'unchecked',
        chinese: '烤箱',
        imageUrl: '/student-avatars/stu_x.png',
        updatedAt: '2026-01-08T10:05:00.000Z',
        createdAt: '2026-01-08T10:05:00.000Z',
      }),
      card({
        id: 'last-b',
        word: 'salad',
        lessonId: 'last-lesson',
        bookId: 'book',
        unitId: 'unit',
        reviewStatus: 'practising',
        chinese: '沙拉',
        imageUrl: '/api/local-data/lesson-vault/picture?studentId=stu_x&cardId=last-b&v=1',
        updatedAt: '2026-01-08T10:10:00.000Z',
        createdAt: '2026-01-08T10:10:00.000Z',
      }),
      card({
        id: 'last-c',
        word: 'recipe',
        lessonId: 'last-lesson',
        bookId: 'book',
        unitId: 'unit',
        reviewStatus: 'unchecked',
        imageUrl: '',
        updatedAt: '2026-01-08T10:08:00.000Z',
        createdAt: '2026-01-08T10:08:00.000Z',
      }),
    ]

    const tiles = listWelcomeSoftWordTiles({
      cards,
      cap: REVIEW_WORD_CAP,
      lastLesson: { bookId: 'book', unitId: 'unit', lessonId: 'last-lesson' },
    })

    expect(tiles.map((tile) => tile.word)).toEqual(['salad', 'recipe', 'oven'])
    expect(tiles[0]?.imageUrl).toContain('/api/local-data/lesson-vault/picture')
    expect(tiles[0]?.chinese).toBe('沙拉')
    expect(tiles.find((tile) => tile.word === 'oven')?.imageUrl).toBe('')
    expect(tiles.find((tile) => tile.word === 'oven')?.chinese).toBe('烤箱')
    expect(tiles.map((tile) => tile.word)).not.toContain('river')
  })

  it('falls back to soft vault when last class has no matching soft cards', () => {
    const cards = [
      card({
        id: '1',
        word: 'metal',
        lessonId: 'other',
        reviewStatus: 'unchecked',
        imageUrl: 'https://img/metal.jpg',
        updatedAt: '2026-01-09T00:00:00.000Z',
      }),
    ]
    expect(
      listWelcomeSoftWords({
        cards,
        lastLesson: { bookId: 'book', unitId: 'unit', lessonId: 'missing' },
        lastClassWindow: {
          startMs: Date.parse('2026-01-01T00:00:00.000Z'),
          endMs: Date.parse('2026-01-02T00:00:00.000Z'),
        },
      }),
    ).toEqual(['metal'])
  })
})
