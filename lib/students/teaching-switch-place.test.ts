import { beforeEach, describe, expect, it } from 'vitest'
import { flushPendingUnitPageSave, peekSavedUnitPage } from '@/lib/books/progress'
import type { BookLibraryPayload } from '@/lib/books/types'
import { getStudents, saveStudents } from '@/lib/storage'
import type { StudentRecord } from '@/lib/types'
import {
  getStudentBookPlaces,
  getStudentUpNextBookId,
  resolveClassEndBookmark,
} from '@/lib/students/selectors'
import {
  flushPendingStudentBookPlaceSave,
  recordTeachingSwitchPlace,
  scheduleSaveStudentBookPlace,
} from '@/lib/students/student-book-place-save'

class LocalStorageMock {
  private map = new Map<string, string>()
  clear() {
    this.map.clear()
  }
  getItem(key: string) {
    return this.map.get(key) ?? null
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

const library: BookLibraryPayload = {
  books: [
    {
      id: 'workshop',
      title: 'Workshop',
      units: [{ id: 'w-u1', title: 'Unit 1', filePath: '/w1.pdf' }],
    },
    {
      id: 'literature',
      title: 'Literature',
      units: [{ id: 'l-u1', title: 'Unit 1', filePath: '/l1.pdf' }],
    },
  ],
}

function seed(): StudentRecord {
  const nowIso = '2026-09-01T10:00:00.000Z'
  return {
    id: 'student-1',
    name: 'Lina',
    createdAt: nowIso,
    updatedAt: nowIso,
    assignedQuizIds: [],
    assignedBookIds: ['workshop', 'literature'],
  }
}

function flushSwitch(): void {
  flushPendingUnitPageSave()
  flushPendingStudentBookPlaceSave()
}

beforeEach(() => {
  const storage = new LocalStorageMock()
  Object.defineProperty(globalThis, 'localStorage', { value: storage, writable: true, configurable: true })
  Object.defineProperty(globalThis, 'window', { value: { localStorage: storage }, writable: true, configurable: true })
})

describe('recordTeachingSwitchPlace', () => {
  it('marks the book on screen as taught when the strip changes books without a page turn', () => {
    saveStudents([seed()])
    scheduleSaveStudentBookPlace({ studentId: 'student-1', bookId: 'workshop', unitId: 'w-u1', pdfPage: 14 })
    flushSwitch()

    recordTeachingSwitchPlace({
      studentId: 'student-1',
      bookId: 'literature',
      unitId: 'l-u1',
      pdfPage: 6,
    })
    flushSwitch()

    expect(getStudentBookPlaces('student-1').workshop).toMatchObject({ unitId: 'w-u1', pdfPage: 14 })
    expect(getStudentBookPlaces('student-1').literature).toMatchObject({ unitId: 'l-u1', pdfPage: 6 })
    expect(getStudents().find((row) => row.id === 'student-1')?.lastTaughtBookId).toBe('literature')
    expect(getStudentUpNextBookId('student-1', library)).toBe('literature')
    expect(resolveClassEndBookmark('student-1', {})).toEqual({
      bookId: 'literature',
      pdfPage: 6,
      unitId: 'l-u1',
    })
    expect(peekSavedUnitPage('literature', 'l-u1')).toBe(6)
  })

  it('keeps a page turn that has not been written yet when the strip changes books', () => {
    saveStudents([seed()])
    scheduleSaveStudentBookPlace({ studentId: 'student-1', bookId: 'workshop', unitId: 'w-u1', pdfPage: 20 })

    recordTeachingSwitchPlace({
      studentId: 'student-1',
      bookId: 'literature',
      unitId: 'l-u1',
      pdfPage: 6,
    })
    flushSwitch()

    expect(getStudentBookPlaces('student-1').workshop).toMatchObject({ pdfPage: 20 })
    expect(getStudentBookPlaces('student-1').literature).toMatchObject({ pdfPage: 6 })
  })

  it('prep writes reader progress and leaves the student place on the previous book', () => {
    saveStudents([seed()])
    scheduleSaveStudentBookPlace({ studentId: 'student-1', bookId: 'workshop', unitId: 'w-u1', pdfPage: 14 })
    flushSwitch()

    recordTeachingSwitchPlace({
      studentId: 'student-1',
      prepMode: true,
      bookId: 'literature',
      unitId: 'l-u1',
      pdfPage: 6,
    })
    flushSwitch()

    expect(getStudentBookPlaces('student-1').literature).toBeUndefined()
    expect(getStudents().find((row) => row.id === 'student-1')?.lastTaughtBookId).toBe('workshop')
    expect(peekSavedUnitPage('literature', 'l-u1')).toBe(6)
    expect(resolveClassEndBookmark('student-1', {})).toEqual({
      bookId: 'workshop',
      pdfPage: 14,
      unitId: 'w-u1',
    })
  })
})
