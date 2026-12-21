import { beforeEach, describe, expect, it } from 'vitest'
import { getStudents, saveStudents } from '@/lib/storage'
import {
  addStudentFocusArea,
  addStudentObservation,
  readLearningProfile,
  setStudentEnglishLevel,
  setStudentFocusAreaStatus,
  setStudentLearningProgram,
} from '@/lib/students/learning-profile'
import { applyLearningProfileChange } from '@/lib/students/learning-profile-store'
import {
  endStudentClassSession,
  getStudentProfileView,
  startStudentClassSession,
  STUDENT_LOCAL_DATA_CHANGED_EVENT,
  upsertStudentClassSession,
} from '@/lib/students/selectors'
import type { StudentRecord } from '@/lib/types'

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

const events: string[] = []

beforeEach(() => {
  const storage = new LocalStorageMock()
  events.length = 0
  Object.defineProperty(globalThis, 'localStorage', { value: storage, writable: true, configurable: true })
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: storage,
      dispatchEvent: (event: Event) => {
        events.push(event.type)
        return true
      },
    },
    writable: true,
    configurable: true,
  })
})

function seed(overrides: Partial<StudentRecord> = {}): StudentRecord {
  const iso = '2026-04-20T10:00:00.000Z'
  return {
    id: 'student-1',
    name: 'Lina',
    createdAt: iso,
    updatedAt: iso,
    assignedQuizIds: [],
    assignedBookIds: ['book-a'],
    homeworkPolicy: 'optional',
    note: 'Loves football',
    ...overrides,
  }
}

describe('saving the learning profile', () => {
  it('saves each change on the student and tells the app', () => {
    saveStudents([seed(), seed({ id: 'student-2', name: 'Other' })])

    expect(applyLearningProfileChange('student-1', (s, now) => setStudentEnglishLevel(s, { level: 'a2' }, now))).toEqual({
      ok: true,
    })
    expect(
      applyLearningProfileChange('student-1', (s, now) => addStudentFocusArea(s, 'Use past tense', now)).ok,
    ).toBe(true)
    expect(
      applyLearningProfileChange('student-1', (s, now) => addStudentObservation(s, 'Needs repetition', now)).ok,
    ).toBe(true)
    expect(
      applyLearningProfileChange('student-1', (s, now) =>
        setStudentLearningProgram(s, { series: 'Journeys', grade: 'G3' }, now),
      ).ok,
    ).toBe(true)

    const saved = getStudents().find((row) => row.id === 'student-1')!
    const profile = readLearningProfile(saved)
    expect(profile.englishLevel?.level).toBe('a2')
    expect(profile.focusAreas.map((row) => row.text)).toEqual(['Use past tense'])
    expect(profile.observations.map((row) => row.text)).toEqual(['Needs repetition'])
    expect(profile.learningProgram).toMatchObject({ series: 'Journeys', grade: 'G3' })
    expect(saved.updatedAt).not.toBe('2026-04-20T10:00:00.000Z')
    expect(events.filter((type) => type === STUDENT_LOCAL_DATA_CHANGED_EVENT)).toHaveLength(4)
  })

  it('changes only the profile fields and never another student', () => {
    saveStudents([seed(), seed({ id: 'student-2', name: 'Other' })])
    const other = JSON.stringify(getStudents().find((row) => row.id === 'student-2'))

    applyLearningProfileChange('student-1', (s, now) => addStudentFocusArea(s, 'Full sentences', now))

    const saved = getStudents().find((row) => row.id === 'student-1')!
    expect(saved).toMatchObject({
      name: 'Lina',
      note: 'Loves football',
      homeworkPolicy: 'optional',
      assignedBookIds: ['book-a'],
    })
    expect(JSON.stringify(getStudents().find((row) => row.id === 'student-2'))).toBe(other)
  })

  it('survives the same JSON round trip the disk copy uses', () => {
    saveStudents([seed()])
    applyLearningProfileChange('student-1', (s, now) => addStudentFocusArea(s, 'Full sentences', now))
    applyLearningProfileChange('student-1', (s, now) => setStudentEnglishLevel(s, { level: 'b1', note: 'solid reader' }, now))
    const saved = getStudents()[0]!
    const roundTripped = JSON.parse(JSON.stringify(saved)) as StudentRecord
    expect(roundTripped).toEqual(saved)
    expect(readLearningProfile(roundTripped)).toEqual(readLearningProfile(saved))
  })

  it('keeps resolved history across later saves', () => {
    saveStudents([seed()])
    applyLearningProfileChange('student-1', (s, now) => addStudentFocusArea(s, 'Past tense', now))
    const id = readLearningProfile(getStudents()[0]!).focusAreas[0]!.id
    applyLearningProfileChange('student-1', (s, now) => setStudentFocusAreaStatus(s, id, 'resolved', now))
    applyLearningProfileChange('student-1', (s, now) => addStudentFocusArea(s, 'Full sentences', now))
    const areas = readLearningProfile(getStudents()[0]!).focusAreas
    expect(areas.map((row) => [row.text, row.status])).toEqual([
      ['Past tense', 'resolved'],
      ['Full sentences', 'active'],
    ])
  })

  it('refuses a missing student and a refused change without saving anything', () => {
    saveStudents([seed()])
    const before = JSON.stringify(getStudents())

    expect(applyLearningProfileChange('nobody', (s, now) => addStudentFocusArea(s, 'x', now))).toEqual({
      ok: false,
      error: 'Student not found.',
    })
    const refused = applyLearningProfileChange('student-1', (s, now) => addStudentFocusArea(s, '   ', now))
    expect(refused.ok).toBe(false)

    expect(JSON.stringify(getStudents())).toBe(before)
    expect(events).toHaveLength(0)
  })

  it('does not rewrite the record or tell the app when nothing changed', () => {
    saveStudents([seed()])
    applyLearningProfileChange('student-1', (s, now) => setStudentEnglishLevel(s, { level: 'a1' }, now))
    events.length = 0
    const before = JSON.stringify(getStudents())

    const again = applyLearningProfileChange('student-1', (s, now) => setStudentEnglishLevel(s, { level: 'a1' }, now))

    expect(again).toEqual({ ok: true })
    expect(JSON.stringify(getStudents())).toBe(before)
    expect(events).toHaveLength(0)
  })

  it('reports a save failure instead of throwing', () => {
    saveStudents([seed()])
    const storage = globalThis.localStorage as unknown as LocalStorageMock
    const original = storage.setItem.bind(storage)
    storage.setItem = () => {
      throw new Error('Browser storage is full.')
    }
    const result = applyLearningProfileChange('student-1', (s, now) => addStudentFocusArea(s, 'Past tense', now))
    storage.setItem = original
    expect(result).toEqual({ ok: false, error: 'Browser storage is full.' })
    expect(events).toHaveLength(0)
  })
})

describe('existing students and other flows', () => {
  it('does not add profile fields to a student who has none, when the student is read', () => {
    saveStudents([seed()])
    getStudentProfileView('student-1')
    const raw = JSON.parse(JSON.stringify(getStudents()[0])) as Record<string, unknown>
    for (const key of ['learningProgram', 'englishLevel', 'learningObservations', 'focusAreas']) {
      expect(raw).not.toHaveProperty(key)
    }
    expect(raw).toMatchObject({ name: 'Lina', note: 'Loves football', homeworkPolicy: 'optional' })
  })

  it('keeps the profile when a class is started and finished', () => {
    saveStudents([seed()])
    applyLearningProfileChange('student-1', (s, now) => addStudentFocusArea(s, 'Full sentences', now))
    applyLearningProfileChange('student-1', (s, now) => setStudentEnglishLevel(s, { level: 'a2' }, now))
    applyLearningProfileChange('student-1', (s, now) => addStudentObservation(s, 'Needs repetition', now))
    const profileBefore = readLearningProfile(getStudents()[0]!)

    const created = upsertStudentClassSession('student-1', {
      title: 'Live',
      scheduledFor: '2026-04-25T09:00',
      durationMin: 45,
    })
    if (!created.ok) throw new Error(created.error)
    const started = startStudentClassSession('student-1', created.session.id)
    if (!started.ok) throw new Error(started.error)
    const ended = endStudentClassSession('student-1', created.session.id, {
      homeworkOutcome: { kind: 'none_explicit' },
    })
    expect(ended.ok).toBe(true)

    expect(readLearningProfile(getStudents()[0]!)).toEqual(profileBefore)
  })
})
