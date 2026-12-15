import { describe, expect, it } from 'vitest'
import books from '@/book-library/books.json'
import { draftPracticeSheetsFromUnit } from '@/lib/practice-sheets/draft-from-unit'
import { isPracticeSheetShell } from '@/lib/practice-sheets/types'

describe('draftPracticeSheetsFromUnit', () => {
  it('drafts vocab + comprehension shells from Workshop titles without structureTag', () => {
    const book = books.books.find((entry) => entry.id === 'readingwriting-workshop-g2')
    const unit = book?.units.find((entry) => entry.id === 'unit-1-fb003575')
    expect(book && unit).toBeTruthy()

    const proposals = draftPracticeSheetsFromUnit({
      bookId: book!.id,
      unitId: unit!.id,
      lessons: unit!.lessons ?? [],
      existingSheets: [],
      frames: [],
      now: '2026-12-01T00:00:00.000Z',
    })

    expect(proposals.length).toBeGreaterThan(0)
    expect(proposals.some((sheet) => sheet.focusKind === 'vocabulary')).toBe(true)
    expect(proposals.some((sheet) => sheet.focusKind === 'comprehension')).toBe(true)
    expect(proposals.every((sheet) => isPracticeSheetShell(sheet))).toBe(true)
  })

  it('maps Grammar/Write titles to grammar shells', () => {
    const proposals = draftPracticeSheetsFromUnit({
      bookId: 'book',
      unitId: 'unit',
      lessons: [
        {
          id: 'lesson-1',
          title: 'Lesson 1',
          parts: [
            { id: 'p-vocab', title: 'Vocabulary' },
            { id: 'p-grammar', title: 'Grammar/Write to Narrate' },
            { id: 'p-story', title: 'Shared Read Jump!' },
          ],
        },
      ],
      existingSheets: [],
      frames: [],
      now: '2026-12-01T00:00:00.000Z',
    })

    expect(proposals.map((sheet) => sheet.focusKind)).toEqual(['vocabulary', 'grammar'])
  })

  it('skips vocabulary strategy and stories', () => {
    const proposals = draftPracticeSheetsFromUnit({
      bookId: 'book',
      unitId: 'unit',
      lessons: [
        {
          id: 'lesson-1',
          title: 'Week 1',
          parts: [
            { id: 'p-story', title: 'I Fall Down', structureTag: 'main_story' },
            { id: 'p-strat', title: 'Vocabulary Strategy: Similes' },
            { id: 'p-respond', title: 'Respond to the Text', structureTag: 'your_turn' },
          ],
        },
      ],
      existingSheets: [],
      frames: [],
      now: '2026-12-01T00:00:00.000Z',
    })

    expect(proposals).toHaveLength(1)
    expect(proposals[0]?.focusKind).toBe('vocabulary')
    expect(proposals[0]?.partId).toBeNull()
    expect(isPracticeSheetShell(proposals[0]!)).toBe(true)
  })
})
