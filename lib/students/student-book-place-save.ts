import { flushPendingUnitPageSave, scheduleSaveUnitPage } from '@/lib/books/progress'
import { flushStudentRecordsToDisk } from '@/lib/local-data/student-records-client'
import { saveStudentBookPlace } from '@/lib/students/selectors'

/** Coalesces rapid page turns into one student-record write. */
export const STUDENT_BOOK_PLACE_SAVE_DEBOUNCE_MS = 400

type PendingPlace = { studentId: string; bookId: string; unitId: string; pdfPage: number }

let pendingTimer: ReturnType<typeof setTimeout> | null = null
let pending: PendingPlace | null = null

export function scheduleSaveStudentBookPlace(input: PendingPlace): void {
  if (typeof window === 'undefined') return
  if (pending && pending.studentId !== input.studentId) flushPendingStudentBookPlaceSave()
  pending = input
  if (pendingTimer != null) clearTimeout(pendingTimer)
  pendingTimer = setTimeout(() => {
    pendingTimer = null
    const next = pending
    pending = null
    if (next) saveStudentBookPlace(next.studentId, next)
  }, STUDENT_BOOK_PLACE_SAVE_DEBOUNCE_MS)
}

/**
 * The class-source strip (and a notebook link that changes books) shows the
 * landing page with `setPageNumber` and never goes through page-turn navigation.
 * Write that page the same way a turn would, so ending class remembers this book.
 * Prep keeps reader progress only.
 */
export function recordTeachingSwitchPlace(input: {
  studentId?: string | null
  prepMode?: boolean
  bookId: string
  unitId: string
  pdfPage: number
}): void {
  const bookId = input.bookId.trim()
  const unitId = input.unitId.trim()
  const pdfPage = Math.floor(Number(input.pdfPage))
  if (!bookId || !unitId || !Number.isFinite(pdfPage) || pdfPage < 1) return
  flushPendingUnitPageSave()
  flushPendingStudentBookPlaceSave()
  scheduleSaveUnitPage(bookId, unitId, pdfPage)
  if (input.prepMode) return
  const studentId = input.studentId?.trim()
  if (!studentId) return
  scheduleSaveStudentBookPlace({ studentId, bookId, unitId, pdfPage })
}

/** Write any pending place now (book close, unit change, class end). */
export function flushPendingStudentBookPlaceSave(): void {
  if (pendingTimer != null) {
    clearTimeout(pendingTimer)
    pendingTimer = null
  }
  const next = pending
  pending = null
  if (!next) return
  saveStudentBookPlace(next.studentId, next)
  flushStudentRecordsToDisk()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => flushPendingStudentBookPlaceSave())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingStudentBookPlaceSave()
  })
}
