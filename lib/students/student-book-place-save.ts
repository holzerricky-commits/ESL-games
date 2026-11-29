import { flushStudentRecordsToDisk } from '@/lib/local-data/student-records-client'
import { saveStudentBookPlace } from '@/lib/students/selectors'

/** Coalesces rapid page turns into one student-record write. */
export const STUDENT_BOOK_PLACE_SAVE_DEBOUNCE_MS = 400

type PendingPlace = { studentId: string; bookId: string; unitId: string; pdfPage: number }

/**
 * Page to store after a TOC or notebook jump.
 * Those jumps set the reader page before `goToPage` runs, so a landing page that
 * already matches the anchor never reaches the normal place write. When navigation
 * did commit, it already stored the snapped page — don't write a second one.
 */
export function teachingJumpPlaceWrite(args: {
  navigationCommitted: boolean
  isPrepMode: boolean
  studentId: string | null | undefined
  bookId: string
  unitId: string
  pdfPage: number
}): { bookId: string; unitId: string; pdfPage: number; studentId: string | null } | null {
  if (args.navigationCommitted) return null
  const bookId = args.bookId.trim()
  const unitId = args.unitId.trim()
  const pdfPage = Math.floor(Number(args.pdfPage))
  if (!bookId || !unitId || !Number.isFinite(pdfPage) || pdfPage < 1) return null
  const studentId = args.isPrepMode ? '' : (args.studentId ?? '').trim()
  return { bookId, unitId, pdfPage, studentId: studentId || null }
}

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
