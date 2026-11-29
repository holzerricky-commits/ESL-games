import { describe, expect, it } from 'vitest'
import { teachingJumpPlaceWrite } from '@/lib/students/student-book-place-save'

describe('teachingJumpPlaceWrite', () => {
  it('stores the landing page when a jump does not move the anchor', () => {
    expect(
      teachingJumpPlaceWrite({
        navigationCommitted: false,
        isPrepMode: false,
        studentId: 'stu_1',
        bookId: 'book-a',
        unitId: 'unit-2',
        pdfPage: 15,
      }),
    ).toEqual({
      bookId: 'book-a',
      unitId: 'unit-2',
      pdfPage: 15,
      studentId: 'stu_1',
    })
  })

  it('leaves the write to navigation when the jump actually turned the page', () => {
    expect(
      teachingJumpPlaceWrite({
        navigationCommitted: true,
        isPrepMode: false,
        studentId: 'stu_1',
        bookId: 'book-a',
        unitId: 'unit-2',
        pdfPage: 15,
      }),
    ).toBeNull()
  })

  it('keeps the reader stop in prep but does not write a student place', () => {
    expect(
      teachingJumpPlaceWrite({
        navigationCommitted: false,
        isPrepMode: true,
        studentId: 'stu_1',
        bookId: 'book-a',
        unitId: 'unit-2',
        pdfPage: 15,
      }),
    ).toEqual({
      bookId: 'book-a',
      unitId: 'unit-2',
      pdfPage: 15,
      studentId: null,
    })
  })

  it('rejects a jump with no real page', () => {
    expect(
      teachingJumpPlaceWrite({
        navigationCommitted: false,
        isPrepMode: false,
        studentId: 'stu_1',
        bookId: 'book-a',
        unitId: 'unit-2',
        pdfPage: 0,
      }),
    ).toBeNull()
  })
})
