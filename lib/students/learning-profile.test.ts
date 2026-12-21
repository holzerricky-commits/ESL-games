import { describe, expect, it } from 'vitest'
import type { BookRecord } from '@/lib/books/types'
import {
  LEARNING_PROFILE_ERRORS,
  LEARNING_PROFILE_LIMITS,
  activeFocusAreas,
  addStudentFocusArea,
  addStudentObservation,
  formatLearningProgramLabel,
  listLearningProgramChoices,
  readLearningProfile,
  removeStudentFocusArea,
  removeStudentObservation,
  resolveLearningProgram,
  resolvedFocusAreas,
  sanitizeEnglishLevel,
  sanitizeFocusAreas,
  sanitizeLearningProgram,
  sanitizeObservations,
  setStudentEnglishLevel,
  setStudentFocusAreaStatus,
  setStudentLearningProgram,
  updateStudentFocusArea,
  updateStudentObservation,
  type LearningProfileResult,
} from '@/lib/students/learning-profile'
import type { StudentRecord } from '@/lib/types'

const T0 = '2026-12-01T10:00:00.000Z'
const T1 = '2026-12-02T10:00:00.000Z'
const T2 = '2026-12-03T10:00:00.000Z'

function student(overrides: Partial<StudentRecord> = {}): StudentRecord {
  return { id: 's1', name: 'Mia', createdAt: T0, updatedAt: T0, ...overrides }
}

function ok(result: LearningProfileResult): StudentRecord {
  if (!result.ok) throw new Error(result.error)
  return result.student
}

function counter(prefix: string) {
  let n = 0
  return () => `${prefix}-${++n}`
}

function book(partial: Partial<BookRecord> & Pick<BookRecord, 'id' | 'title'>): BookRecord {
  return {
    units: [{ id: `${partial.id}-u1`, title: 'U1', filePath: `book-library/${partial.id}/book.pdf` }],
    ...partial,
  } as BookRecord
}

const LIBRARY: BookRecord[] = [
  book({ id: 'j3-lit', title: 'Journeys Grade 3 — Literature', series: 'Journeys', grade: 'G3', role: 'Literature' }),
  book({ id: 'j3-stu', title: 'Journeys Grade 3 — Student book', series: 'Journeys', grade: 'G3', role: 'Student book' }),
  book({ id: 'j4-stu', title: 'Journeys Grade 4 — Student book', series: 'Journeys', grade: 'G4', role: 'Student book' }),
  book({ id: 'w3', title: 'Wonders 3', series: 'Wonders', grade: 'G3', role: 'Student book' }),
  book({ id: 'deck', title: 'Food slides', series: 'Presentations', grade: '' }),
]

describe('reading stored values', () => {
  it('keeps a valid level and drops anything that is not a level', () => {
    expect(sanitizeEnglishLevel({ level: 'a2', note: '  reads at   A2 ', updatedAt: T1 }, T0)).toEqual({
      level: 'a2',
      note: 'reads at A2',
      updatedAt: T1,
    })
    expect(sanitizeEnglishLevel({ level: 'native' }, T0)).toBeUndefined()
    expect(sanitizeEnglishLevel('a1', T0)).toBeUndefined()
    expect(sanitizeEnglishLevel(null, T0)).toBeUndefined()
    expect(sanitizeEnglishLevel({ level: 'b1', updatedAt: 'not a date' }, T0)).toEqual({ level: 'b1', updatedAt: T0 })
  })

  it('drops damaged observations and duplicate ids without throwing', () => {
    const rows = sanitizeObservations(
      [
        { id: 'a', text: ' Needs repetition ', createdAt: T1, updatedAt: T2 },
        { id: 'a', text: 'duplicate id' },
        { id: '', text: 'no id' },
        { id: 'b', text: '   ' },
        { id: 'c' },
        null,
        'x',
        { id: 'd', text: 'No dates yet' },
      ],
      T0,
    )
    expect(rows).toEqual([
      { id: 'a', text: 'Needs repetition', createdAt: T1, updatedAt: T2 },
      { id: 'd', text: 'No dates yet', createdAt: T0, updatedAt: T0 },
    ])
    expect(sanitizeObservations('nope', T0)).toEqual([])
    expect(sanitizeObservations(undefined, T0)).toEqual([])
  })

  it('keeps a focus area with an unreadable status visible as active', () => {
    const rows = sanitizeFocusAreas(
      [
        { id: 'a', text: 'Past tense', status: 'resolved', createdAt: T0, updatedAt: T1, resolvedAt: T2 },
        { id: 'b', text: 'Full sentences', status: 'archived' },
        { id: 'c', text: 'Resolved without a date', status: 'resolved', updatedAt: T1 },
      ],
      T0,
    )
    expect(rows[0]).toMatchObject({ id: 'a', status: 'resolved', resolvedAt: T2 })
    expect(rows[1]).toMatchObject({ id: 'b', status: 'active' })
    expect(rows[1]).not.toHaveProperty('resolvedAt')
    expect(rows[2]).toMatchObject({ id: 'c', status: 'resolved', resolvedAt: T1 })
  })

  it('reads a program only when it has a series', () => {
    expect(sanitizeLearningProgram({ series: ' Journeys ', grade: 'G3', updatedAt: T1 }, T0)).toEqual({
      series: 'Journeys',
      grade: 'G3',
      updatedAt: T1,
    })
    expect(sanitizeLearningProgram({ series: '' }, T0)).toBeUndefined()
    expect(sanitizeLearningProgram({ grade: 'G3' }, T0)).toBeUndefined()
  })

  it('reads a student with none of the fields as empty, without changing the record', () => {
    const legacy = student({ note: 'Loves football' })
    const before = JSON.stringify(legacy)
    expect(readLearningProfile(legacy)).toEqual({
      learningProgram: undefined,
      englishLevel: undefined,
      observations: [],
      focusAreas: [],
    })
    expect(JSON.stringify(legacy)).toBe(before)
  })
})

describe('english level', () => {
  it('sets, changes and clears the level', () => {
    const set = ok(setStudentEnglishLevel(student(), { level: 'a1' }, T1))
    expect(set.englishLevel).toEqual({ level: 'a1', updatedAt: T1 })
    expect(set.updatedAt).toBe(T1)

    const changed = ok(setStudentEnglishLevel(set, { level: 'a2' }, T2))
    expect(changed.englishLevel).toEqual({ level: 'a2', updatedAt: T2 })

    const cleared = ok(setStudentEnglishLevel(changed, { level: null }, T2))
    expect(cleared).not.toHaveProperty('englishLevel')
  })

  it('keeps the note when the level changes, and clears it with an empty note', () => {
    const withNote = ok(setStudentEnglishLevel(student(), { level: 'a1', note: 'Speaks well, reads slowly' }, T1))
    expect(withNote.englishLevel?.note).toBe('Speaks well, reads slowly')
    const up = ok(setStudentEnglishLevel(withNote, { level: 'a2' }, T2))
    expect(up.englishLevel).toEqual({ level: 'a2', note: 'Speaks well, reads slowly', updatedAt: T2 })
    const noNote = ok(setStudentEnglishLevel(up, { level: 'a2', note: '' }, T2))
    expect(noNote.englishLevel).toEqual({ level: 'a2', updatedAt: T2 })
  })

  it('returns the same record when nothing changed', () => {
    const set = ok(setStudentEnglishLevel(student(), { level: 'b1', note: 'solid' }, T1))
    expect(ok(setStudentEnglishLevel(set, { level: 'b1', note: 'solid' }, T2))).toBe(set)
    expect(ok(setStudentEnglishLevel(student(), { level: null }, T2)).updatedAt).toBe(T0)
  })

  it('refuses an unknown level or a long note', () => {
    expect(setStudentEnglishLevel(student(), { level: 'c2' as never }, T1)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.levelInvalid,
    })
    expect(
      setStudentEnglishLevel(student(), { level: 'a1', note: 'x'.repeat(LEARNING_PROFILE_LIMITS.levelNoteMax + 1) }, T1),
    ).toEqual({ ok: false, error: LEARNING_PROFILE_ERRORS.levelNoteLong })
  })
})

describe('observations', () => {
  it('adds, edits and removes, and leaves the input untouched', () => {
    const base = student()
    const added = ok(addStudentObservation(base, '  Reads fluently  but struggles with new words ', T1, counter('o')))
    expect(base).not.toHaveProperty('learningObservations')
    expect(added.learningObservations).toEqual([
      { id: 'o-1', text: 'Reads fluently but struggles with new words', createdAt: T1, updatedAt: T1 },
    ])
    expect(added.updatedAt).toBe(T1)

    const edited = ok(updateStudentObservation(added, 'o-1', 'Reads fluently; new words are hard', T2))
    expect(edited.learningObservations?.[0]).toMatchObject({
      text: 'Reads fluently; new words are hard',
      createdAt: T1,
      updatedAt: T2,
    })

    const removed = ok(removeStudentObservation(edited, 'o-1', T2))
    expect(removed).not.toHaveProperty('learningObservations')
  })

  it('refuses empty, long, duplicate and missing', () => {
    const one = ok(addStudentObservation(student(), 'Needs repetition', T1, counter('o')))
    expect(addStudentObservation(one, '   ', T2)).toEqual({ ok: false, error: LEARNING_PROFILE_ERRORS.textRequired })
    expect(addStudentObservation(one, 'x'.repeat(LEARNING_PROFILE_LIMITS.textMax + 1), T2)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.textLong,
    })
    expect(addStudentObservation(one, 'needs REPETITION', T2)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.duplicate,
    })
    expect(updateStudentObservation(one, 'nope', 'text', T2)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.notFound,
    })
    expect(removeStudentObservation(one, 'nope', T2)).toEqual({ ok: false, error: LEARNING_PROFILE_ERRORS.notFound })
  })

  it('stops at the limit', () => {
    let current = student()
    const nextId = counter('o')
    for (let i = 0; i < LEARNING_PROFILE_LIMITS.observationsMax; i += 1) {
      current = ok(addStudentObservation(current, `Observation ${i}`, T1, nextId))
    }
    expect(addStudentObservation(current, 'One more', T2)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.observationsFull,
    })
  })

  it('does not touch anything else on the record', () => {
    const rich = student({ homeworkPolicy: 'none', assignedBookIds: ['j3-stu'], note: 'Hi' })
    const next = ok(addStudentObservation(rich, 'Needs repetition', T1, counter('o')))
    expect({ ...next, learningObservations: undefined, updatedAt: T0 }).toEqual({
      ...rich,
      learningObservations: undefined,
    })
  })
})

describe('focus areas', () => {
  it('adds as active, resolves into history, reopens and removes', () => {
    const added = ok(addStudentFocusArea(student(), 'Use past tense consistently', T1, counter('f')))
    expect(activeFocusAreas(added)).toHaveLength(1)

    const resolved = ok(setStudentFocusAreaStatus(added, 'f-1', 'resolved', T2))
    expect(resolved.focusAreas?.[0]).toMatchObject({ status: 'resolved', resolvedAt: T2 })
    expect(activeFocusAreas(resolved)).toHaveLength(0)
    expect(resolvedFocusAreas(resolved).map((row) => row.text)).toEqual(['Use past tense consistently'])

    const reopened = ok(setStudentFocusAreaStatus(resolved, 'f-1', 'active', T2))
    expect(reopened.focusAreas?.[0]).toMatchObject({ status: 'active' })
    expect(reopened.focusAreas?.[0]).not.toHaveProperty('resolvedAt')

    const removed = ok(removeStudentFocusArea(reopened, 'f-1', T2))
    expect(removed).not.toHaveProperty('focusAreas')
  })

  it('allows only a handful active, but resolving frees a place', () => {
    let current = student()
    const nextId = counter('f')
    for (let i = 0; i < LEARNING_PROFILE_LIMITS.activeFocusMax; i += 1) {
      current = ok(addStudentFocusArea(current, `Focus ${i}`, T1, nextId))
    }
    expect(addStudentFocusArea(current, 'Too many', T2)).toEqual({ ok: false, error: LEARNING_PROFILE_ERRORS.focusFull })

    const freed = ok(setStudentFocusAreaStatus(current, 'f-1', 'resolved', T2))
    const again = ok(addStudentFocusArea(freed, 'Now there is room', T2, nextId))
    expect(activeFocusAreas(again)).toHaveLength(LEARNING_PROFILE_LIMITS.activeFocusMax)
    // Reopening would exceed the limit while it is full.
    expect(setStudentFocusAreaStatus(again, 'f-1', 'active', T2)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.focusFull,
    })
  })

  it('refuses a duplicate active focus area but allows the same text after it was resolved', () => {
    const one = ok(addStudentFocusArea(student(), 'Complete sentences', T1, counter('f')))
    expect(addStudentFocusArea(one, 'complete sentences', T2)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.duplicate,
    })
    const resolved = ok(setStudentFocusAreaStatus(one, 'f-1', 'resolved', T2))
    const again = ok(addStudentFocusArea(resolved, 'Complete sentences', T2, counter('g')))
    expect(again.focusAreas).toHaveLength(2)
    expect(setStudentFocusAreaStatus(again, 'f-1', 'active', T2)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.duplicate,
    })
  })

  it('edits the text and keeps status and dates', () => {
    const one = ok(addStudentFocusArea(student(), 'Past tense', T1, counter('f')))
    const edited = ok(updateStudentFocusArea(one, 'f-1', 'Irregular past tense', T2))
    expect(edited.focusAreas?.[0]).toMatchObject({
      text: 'Irregular past tense',
      status: 'active',
      createdAt: T1,
      updatedAt: T2,
    })
    expect(updateStudentFocusArea(one, 'zzz', 'x', T2)).toEqual({ ok: false, error: LEARNING_PROFILE_ERRORS.notFound })
  })

  it('refuses a status that does not exist', () => {
    const one = ok(addStudentFocusArea(student(), 'Past tense', T1, counter('f')))
    expect(setStudentFocusAreaStatus(one, 'f-1', 'done' as never, T2)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.statusInvalid,
    })
  })

  it('works on a record whose stored list is damaged', () => {
    const damaged = student({ focusAreas: [{ id: 'x', text: 'Keep me', status: 'active' }, null, 7] as never })
    const next = ok(addStudentFocusArea(damaged, 'New one', T1, counter('f')))
    expect(next.focusAreas?.map((row) => row.text)).toEqual(['Keep me', 'New one'])
  })
})

describe('learning program choice', () => {
  it('stores a choice and goes back to the assigned books with null', () => {
    const chosen = ok(setStudentLearningProgram(student(), { series: ' Journeys ', grade: 'G3' }, T1))
    expect(chosen.learningProgram).toEqual({ series: 'Journeys', grade: 'G3', updatedAt: T1 })
    expect(ok(setStudentLearningProgram(chosen, { series: 'Journeys', grade: 'G3' }, T2))).toBe(chosen)
    const cleared = ok(setStudentLearningProgram(chosen, null, T2))
    expect(cleared).not.toHaveProperty('learningProgram')
    expect(ok(setStudentLearningProgram(student(), null, T2)).updatedAt).toBe(T0)
  })

  it('refuses a choice without a series', () => {
    expect(setStudentLearningProgram(student(), { series: '  ' }, T1)).toEqual({
      ok: false,
      error: LEARNING_PROFILE_ERRORS.programInvalid,
    })
  })
})

describe('learning program view', () => {
  it('reads the program from the assigned books when none is chosen', () => {
    const view = resolveLearningProgram(student({ assignedBookIds: ['j3-stu'] }), LIBRARY)
    expect(view).toMatchObject({ source: 'inferred', series: 'Journeys', grade: 'G3', label: 'Journeys · Grade 3' })
    expect(view?.materials.map((row) => row.bookId)).toEqual(['j3-stu', 'j3-lit'])
    expect(view?.materials.find((row) => row.bookId === 'j3-stu')).toMatchObject({
      assigned: true,
      status: 'in_class',
      role: 'Student book',
    })
    expect(view?.materials.find((row) => row.bookId === 'j3-lit')).toMatchObject({ assigned: false })
    expect(view?.materials.find((row) => row.bookId === 'j3-lit')).not.toHaveProperty('status')
  })

  it('prefers the book taught most recently, and books in class over paused ones', () => {
    const both = student({ assignedBookIds: ['w3', 'j3-stu'], lastTaughtBookId: 'j3-stu' })
    expect(resolveLearningProgram(both, LIBRARY)?.series).toBe('Journeys')
    const paused = student({
      assignedBookIds: ['w3', 'j3-stu'],
      bookAssignmentStatus: { w3: 'paused' },
    })
    expect(resolveLearningProgram(paused, LIBRARY)?.series).toBe('Journeys')
    const allPaused = student({
      assignedBookIds: ['w3'],
      bookAssignmentStatus: { w3: 'finished' },
    })
    expect(resolveLearningProgram(allPaused, LIBRARY)).toMatchObject({ series: 'Wonders', grade: 'G3' })
  })

  it('lets a chosen program win and lists assigned books from another program', () => {
    const view = resolveLearningProgram(
      student({
        assignedBookIds: ['w3', 'j3-stu'],
        learningProgram: { series: 'Wonders', grade: 'G3', updatedAt: T1 },
      }),
      LIBRARY,
    )
    expect(view).toMatchObject({ source: 'chosen', series: 'Wonders', label: 'Wonders · Grade 3' })
    expect(view?.materials.map((row) => row.bookId)).toEqual(['w3'])
    expect(view?.otherAssigned).toEqual([{ bookId: 'j3-stu', title: 'Journeys Grade 3 — Student book' }])
  })

  it('matches a program without a grade only to books without a grade', () => {
    const view = resolveLearningProgram(student({ assignedBookIds: ['deck'] }), LIBRARY)
    expect(view).toMatchObject({ series: 'Presentations', label: 'Presentations' })
    expect(view).not.toHaveProperty('grade')
    expect(view?.materials.map((row) => row.bookId)).toEqual(['deck'])
  })

  it('returns null with nothing to read it from, and keeps a chosen program before the library loads', () => {
    expect(resolveLearningProgram(student(), LIBRARY)).toBeNull()
    expect(resolveLearningProgram(student({ assignedBookIds: ['gone'] }), LIBRARY)).toBeNull()
    expect(resolveLearningProgram(student({ assignedBookIds: ['j3-stu'] }), null)).toBeNull()
    const chosen = student({ learningProgram: { series: 'Journeys', grade: 'G3', updatedAt: T1 } })
    expect(resolveLearningProgram(chosen, null)).toMatchObject({ source: 'chosen', materials: [], otherAssigned: [] })
  })

  it('offers only series and grades the library has', () => {
    const choices = listLearningProgramChoices(LIBRARY)
    expect(choices.map((row) => row.label)).toEqual([
      'Journeys · Grade 3',
      'Journeys · Grade 4',
      'Wonders · Grade 3',
      'Presentations',
    ])
    expect(choices.find((row) => row.label === 'Journeys · Grade 3')?.bookCount).toBe(2)
    expect(choices.find((row) => row.label === 'Presentations')).not.toHaveProperty('grade')
  })

  it('labels a program', () => {
    expect(formatLearningProgramLabel('Journeys', 'G3')).toBe('Journeys · Grade 3')
    expect(formatLearningProgramLabel('Journeys', 'K')).toBe('Journeys · Grade K')
    expect(formatLearningProgramLabel('Reading Explorer')).toBe('Reading Explorer')
  })
})
