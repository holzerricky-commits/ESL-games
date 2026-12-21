'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { BookOpen } from 'lucide-react'
import { toast } from 'sonner'
import { ClassCardStatusChip } from '@/components/class-card'
import { Button } from '@/components/ui/button'
import type { BookLibraryPayload } from '@/lib/books/types'
import { listClassCardPlanRows } from '@/lib/students/class-card-plan'
import {
  classOutcomeChip,
  formatClassDay,
  formatEndedMeta,
  joinMeta,
  summarizePlanOutcomes,
} from '@/lib/students/class-card-presentation'
import {
  EMPTY_LESSON_VAULT_CARDS,
  getLessonVaultCardsForStudent,
  hydrateLessonVaultFromDisk,
  subscribeLessonVault,
} from '@/lib/lesson-vault/disk-client'
import { activeFocusAreas } from '@/lib/students/learning-profile'
import { clearMapBookOverlayOpenSession } from '@/lib/students/map-book-overlay-session'
import {
  buildLearningVaultView,
  learningStatusLabel,
} from '@/lib/students/learning-vault-view'
import {
  applyPlannedVocabularyToNextClass,
  buildStudentMapReaderHref,
  getLastStoppedCarryLine,
  getStudentDefaultBookUnitForReader,
  getStudentProfileView,
  STUDENT_LOCAL_DATA_CHANGED_EVENT,
} from '@/lib/students/selectors'
import {
  sanitizeWordReviewEntries,
  sanitizeWordReviewHidden,
} from '@/lib/students/student-word-review'
import type { StudentClassSessionView, StudentProfileView } from '@/lib/students/types'
import { getStudents } from '@/lib/storage'

interface StudentNowSectionProps {
  student: StudentProfileView
  studentId: string
  bookLibrary?: BookLibraryPayload | null
  onDataUpdated?: () => void
}

function resolveSpotlightSession(student: StudentProfileView): StudentClassSessionView | null {
  const sessions = student.scheduledClasses ?? []
  const live = sessions.find((session) => session.status === 'in_progress')
  if (live) return live
  return (
    [...sessions]
      .filter((session) => session.status === 'planned' || session.status === 'prepared')
      .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())[0] ?? null
  )
}

function newestPastSession(sessions: StudentClassSessionView[]): StudentClassSessionView | null {
  return (
    [...sessions]
      .filter(
        (s) => s.status === 'completed' || s.status === 'missed' || s.status === 'cancelled',
      )
      .sort((a, b) => {
        const ta = new Date(a.classEndedAt ?? a.updatedAt ?? a.scheduledFor).getTime()
        const tb = new Date(b.classEndedAt ?? b.updatedAt ?? b.scheduledFor).getTime()
        return tb - ta
      })[0] ?? null
  )
}

function bookPlaceLabel(student: StudentProfileView): string {
  if (student.curriculumPageLabel && student.curriculumPageLabel !== '—') {
    return `${student.curriculumBookLabel} · p. ${student.curriculumPageLabel}`
  }
  return student.curriculumBookLabel || 'No book assigned'
}

export function StudentNowSection({
  student,
  studentId,
  bookLibrary = null,
  onDataUpdated,
}: StudentNowSectionProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    void hydrateLessonVaultFromDisk()
  }, [])

  useEffect(() => {
    const onChange = () => setVersion((v) => v + 1)
    window.addEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChange)
  }, [])

  const vaultCards = useSyncExternalStore(
    subscribeLessonVault,
    () => getLessonVaultCardsForStudent(studentId),
    () => EMPTY_LESSON_VAULT_CARDS,
  )

  const liveStudent = useMemo(
    () => getStudentProfileView(studentId) ?? student,
    [student, studentId, version],
  )

  const view = useMemo(() => {
    const record = getStudents().find((row) => row.id === studentId)
    return buildLearningVaultView({
      cards: vaultCards,
      hidden: sanitizeWordReviewHidden(record?.wordReviewHidden),
      manualEntries: sanitizeWordReviewEntries(record?.wordReviewEntries),
    })
  }, [studentId, vaultCards, version])

  const softRows = useMemo(() => {
    const vaultSoft = [...view.unchecked, ...view.practising].map((row) => ({
      key: row.wordKey,
      word: row.word,
      statusLabel: learningStatusLabel(row.status),
    }))
    const manualSoft = view.addedByYou
      .filter((entry) => entry.strength === 'needs_practice')
      .map((entry) => ({
        key: `manual:${entry.word.toLowerCase()}`,
        word: entry.word,
        statusLabel: 'Needs practice',
      }))
    return [...vaultSoft, ...manualSoft]
  }, [view])

  const focusAreas = useMemo(() => {
    const record = getStudents().find((row) => row.id === studentId)
    return record ? activeFocusAreas(record) : []
    // `version` changes whenever student data is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, version, student])

  const softWords = useMemo(
    () => [
      ...view.practiceWords,
      ...view.addedByYou
        .filter((entry) => entry.strength === 'needs_practice')
        .map((entry) => entry.word),
    ],
    [view],
  )

  const learnedMasteredCount = view.learned.length + view.mastered.length

  const spotlight = useMemo(() => resolveSpotlightSession(liveStudent), [liveStudent])
  const defaultBook = useMemo(
    () => getStudentDefaultBookUnitForReader(studentId, bookLibrary),
    [studentId, bookLibrary, version],
  )
  const launchableAssignedBookCount = useMemo(() => {
    if (!bookLibrary?.books?.length) return 0
    const booksById = new Map(bookLibrary.books.map((book) => [book.id, book]))
    let count = 0
    for (const bookId of liveStudent.assignedBookIds ?? []) {
      const book = booksById.get(bookId)
      if (book?.units?.length) count += 1
    }
    return count
  }, [bookLibrary, liveStudent.assignedBookIds])

  const lastStoppedLine = useMemo(() => {
    if (!spotlight || !bookLibrary || !defaultBook) return null
    return getLastStoppedCarryLine(
      studentId,
      spotlight.id,
      bookLibrary,
      defaultBook.bookId,
      defaultBook.unitId,
    )
  }, [spotlight, bookLibrary, defaultBook, studentId])

  const lastClass = useMemo(
    () => newestPastSession(liveStudent.scheduledClasses ?? []),
    [liveStudent.scheduledClasses],
  )

  const hasBook = (liveStudent.assignedBookIds ?? []).some((id) => id.trim().length > 0)
  const canOpenBook = defaultBook != null && launchableAssignedBookCount > 0
  /** Prefer the route profile’s book/page labels (library-enriched); fall back to live view. */
  const continuePlaceStudent =
    student.curriculumBookLabel && student.curriculumBookLabel !== '—'
      ? student
      : liveStudent

  function handleOpenBook() {
    if (!canOpenBook || !defaultBook) {
      toast.error('Assign a book on the Books tab first.')
      return
    }
    clearMapBookOverlayOpenSession(studentId)
    if (launchableAssignedBookCount > 1) {
      router.push(
        buildStudentMapReaderHref({
          studentId,
          openBook: false,
        }),
      )
      return
    }
    router.push(
      buildStudentMapReaderHref({
        studentId,
        bookId: defaultBook.bookId,
        unitId: defaultBook.unitId,
        openBook: true,
      }),
    )
  }

  function handleUseForNextClass() {
    setBusy(true)
    const result = applyPlannedVocabularyToNextClass(studentId, softWords)
    setBusy(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`Set ${result.wordCount} target word${result.wordCount === 1 ? '' : 's'} on the next class.`)
    setVersion((v) => v + 1)
    onDataUpdated?.()
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STUDENT_LOCAL_DATA_CHANGED_EVENT, { detail: { studentId } }))
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <h2 className="text-base font-semibold text-foreground">Continue</h2>
        {!hasBook ? (
          <p className="mt-2 text-sm text-muted-foreground">
            No book assigned.{' '}
            <Link
              href={`/students/${studentId}?tab=curriculum`}
              className="font-medium text-[var(--brand-blue)] hover:underline"
            >
              Assign one on Books
            </Link>
            .
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium text-foreground">{bookPlaceLabel(continuePlaceStudent)}</p>
              {lastStoppedLine ? (
                <p className="text-sm text-muted-foreground">{lastStoppedLine}</p>
              ) : null}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={!canOpenBook}
              onClick={handleOpenBook}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden />
              Open book
            </Button>
          </div>
        )}
      </section>

      {focusAreas.length > 0 ? (
        <section
          aria-label="Focus areas"
          className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Focus</h2>
            <Link
              href={`/students/${studentId}?tab=profile`}
              className="text-sm font-medium text-[var(--brand-blue)] hover:underline"
            >
              Profile
            </Link>
          </div>
          <ul className="mt-2 space-y-1">
            {focusAreas.map((area) => (
              <li key={area.id} className="text-sm text-foreground">
                {area.text}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Still working on
            {softRows.length > 0 ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">({softRows.length})</span>
            ) : null}
          </h2>
          {softRows.length > 0 ? (
            <Button type="button" size="sm" disabled={busy} onClick={handleUseForNextClass}>
              Use for next class
            </Button>
          ) : null}
        </div>
        {softRows.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Words show up here when you save them in the book.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {softRows.map((row) => (
              <li
                key={row.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface-2)] px-3 py-2"
              >
                <p className="font-medium text-foreground">{row.word}</p>
                <span className="text-xs text-muted-foreground">{row.statusLabel}</span>
              </li>
            ))}
          </ul>
        )}
        {learnedMasteredCount > 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            <Link
              href={`/students/${studentId}?tab=words`}
              className="font-medium text-[var(--brand-blue)] hover:underline"
            >
              {learnedMasteredCount} learned or mastered
            </Link>
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">Last class</h2>
          <Link
            href={`/students/${studentId}?tab=classes`}
            className="text-sm font-medium text-[var(--brand-blue)] hover:underline"
          >
            All classes
          </Link>
        </div>
        {!lastClass ? (
          <p className="mt-2 text-sm text-muted-foreground">No past class yet.</p>
        ) : (
          <div className="mt-3 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-foreground">{lastClass.title}</p>
              {lastClass.status === 'missed' || lastClass.status === 'cancelled' ? (
                <ClassCardStatusChip chip={classOutcomeChip(lastClass.status)} />
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {joinMeta([
                formatClassDay(lastClass.classEndedAt ?? lastClass.scheduledFor),
                formatEndedMeta(lastClass),
                summarizePlanOutcomes(listClassCardPlanRows(lastClass), lastClass.status),
              ])}
            </p>
            {lastClass.classEndNote?.trim() ? (
              <p className="text-sm text-muted-foreground">{lastClass.classEndNote.trim()}</p>
            ) : null}
          </div>
        )}
      </section>
    </div>
  )
}
