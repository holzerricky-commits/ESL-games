'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ReadingCheckPrepPanel } from '@/components/books/reading-check-prep-panel'
import { ClassSessionMapTimer } from '@/components/students/class-session-map-timer'
import { ClassroomHomeworkReviewSheet } from '@/components/students/classroom-homework-review'
import { listClassroomHomeworkReviewItems } from '@/lib/students/classroom-homework-review'
import { ClassAutoStartReconciler } from '@/components/class-auto-start-reconciler'
import { FantasyHUD } from '@/components/students/fantasy-hud'
import { FullscreenBookOverlay } from '@/components/students/fullscreen-book-overlay'
import type { BookReaderPlace } from '@/components/students/fullscreen-book-overlay/types'
import { PrepSessionCapsule } from '@/components/students/prep-session-capsule'
import { SimpleBookLaunchShell, type SimpleBookLaunchCover, type BookLaunchShelfTone } from '@/components/students/simple-book-launch-shell'
import type { WelcomeClassSurface } from '@/components/students/welcome-class-steps'
import { StudentMapTab } from '@/components/students/tabs/student-map-tab'
import { flushAnnotationsForClassEnd } from '@/lib/books/class-annotation-durability'
import type { ReadingCheckClassWrapSummary } from '@/lib/books/reading-check-live-marks'
import { ensureReactPdfWorker } from '@/lib/books/ensure-react-pdf-worker'
import { challengeMapLayerEnabled } from '@/lib/books/feature-flags'
import { resolveLauncherBookCovers } from '@/lib/books/resolve-initial-book-reader-selection'
import { inClassBookIds } from '@/lib/students/book-assignment-status'
import { fetchBooksLibraryCached, getBooksLibraryCached } from '@/lib/books/fetch-books-library-cached'
import { warmMapInitialBookSpreadPrefetch } from '@/lib/books/map-initial-book-spread-warmup'
import { classroomHomeLessonLabel } from '@/lib/students/classroom-home-covers'
import { buildClassroomDeck, type DeckRowTarget } from '@/lib/students/classroom-deck'
import {
  classroomHomeCompletedStreak,
  classroomHomeLastTime,
  classroomHomePreviousCompletedClass,
  classroomHomeWelcomeWarmupScope,
  REVIEW_WORD_CAP,
} from '@/lib/students/classroom-home-continuity'
import {
  EMPTY_LESSON_VAULT_CARDS,
  getLessonVaultCardsForStudent,
  hydrateLessonVaultFromDisk,
  subscribeLessonVault,
} from '@/lib/lesson-vault/disk-client'
import {
  listWelcomeSoftWordTiles,
  listWelcomeVaultWordTiles,
  resolveWelcomePrepTiles,
} from '@/lib/students/learning-vault-view'
import { updateStudentClassPrep } from '@/lib/students/selectors'
import { getStudents } from '@/lib/storage'
import { sanitizeWordReviewHidden } from '@/lib/students/student-word-review'
import {
  buildClassroomHomeLessonLines,
  classroomHomeContextLine,
} from '@/lib/students/classroom-home-goals'
import { buildClassroomHomeReview } from '@/lib/students/classroom-home-review'
import { usePracticeSheets } from '@/components/students/fullscreen-book-overlay/hooks/usePracticeSheets'
import {
  formatPracticeSheetsPractisedLine,
  pickPracticeSheetForWelcome,
  practiceSheetWelcomeLabel,
  practiceSheetsPractisedSince,
} from '@/lib/practice-sheets/types'
import { prepRevisitWordLabels } from '@/lib/students/class-prep-extras'
import { listTodaysClassLessonParts, todaysClassPartKindLabel } from '@/lib/students/todays-class-desk'
import {
  clearMapBookOverlayOpenSession,
  readMapBookOverlaySession,
  writeMapBookOverlayOpenSession,
} from '@/lib/students/map-book-overlay-session'
import {
  ensureStudentRecordsHydrated,
  flushStudentRecordsToDisk,
  STUDENT_RECORDS_HYDRATED_EVENT,
} from '@/lib/local-data/student-records-client'
import { isBookOverlayKeyboardTypingTarget } from '@/lib/books/book-overlay-keyboard-guards'
import {
  FULLSCREEN_CLASS_SCOPE,
} from '@/components/students/fullscreen-book-overlay/constants'
import {
  getStudentDefaultBookUnitForReader,
  getStudentOpenTargetForBook,
  getStudentProfileView,
  getStudentSectionOptions,
  getStudentTeachingOpenPdfPageForBookUnit,
  resolveBookOverlayClassSessionId,
  resolveClassTeachingBookUnit,
  setStudentNextClassStartAtPdfPage,
  STUDENT_LOCAL_DATA_CHANGED_EVENT,
} from '@/lib/students/selectors'
import { StudentRewardBurstProvider, useStudentRewardBurst } from '@/components/students/student-reward-burst-context'
import { cn } from '@/lib/utils'

/** Opens the spell book from the fullscreen map (outside AppShell — no sidebar conflict). */
const MAP_SPELL_BOOK_SHORTCUT_KEY = 'b'
const MAP_STUDENT_REWARD_SHORTCUT_KEY = 'g'

interface StudentFullscreenMapRouteClientProps {
  studentId: string
  introMode: 'mission' | null
  /** Optional class session id from `?classSession=` (prep or live lesson). */
  activeClassSessionId?: string | null
  /** When true (`?openBook=1`), open the teaching book as soon as pages are ready. */
  openBookOnEnter?: boolean
  /** Map URL `book` — explicit teaching target. */
  preferBookId?: string | null
  /** Map URL `unit` — explicit unit when paired with `preferBookId`. */
  preferUnitId?: string | null
  /** When true (`?checksPrep=1`), open the reading-checks prep panel in prep mode. */
  openChecksPrep?: boolean
}

export function StudentFullscreenMapRouteClient(props: StudentFullscreenMapRouteClientProps) {
  return (
    <StudentRewardBurstProvider>
      <StudentFullscreenMapRouteClientContent {...props} />
    </StudentRewardBurstProvider>
  )
}

function StudentFullscreenMapRouteClientContent({
  studentId,
  introMode,
  activeClassSessionId = null,
  openBookOnEnter = false,
  preferBookId = null,
  preferUnitId = null,
  openChecksPrep = false,
}: StudentFullscreenMapRouteClientProps) {
  const router = useRouter()
  const { triggerReward } = useStudentRewardBurst()
  const [isHydrated, setIsHydrated] = useState(false)
  const [recordsReady, setRecordsReady] = useState(false)
  /** Bumps when class status changes on this route (e.g. soft auto-start). */
  const [profileTick, setProfileTick] = useState(0)
  const [prepExitBusy, setPrepExitBusy] = useState<'save' | 'leave' | null>(null)
  const [prepStartHereBusy, setPrepStartHereBusy] = useState(false)
  const [prepReadingPlace, setPrepReadingPlace] = useState<BookReaderPlace | null>(null)
  const [checksPrepOpen, setChecksPrepOpen] = useState(openChecksPrep)
  /** Mounts overlay off-screen on map enter so PDF + first spread render before the user opens the book. */
  const [bookWarmArmed, setBookWarmArmed] = useState(false)
  /** First spread drawable while warming (prefetch + slot pixels). */
  const [bookPagesReady, setBookPagesReady] = useState(false)
  /** Open requested (click, shortcut, session restore, or auto-open) — present once pages are ready. */
  const [bookOpenAttempted, setBookOpenAttempted] = useState(false)
  /** True only after an explicit teacher click/shortcut — drives welcome-screen spinner, not session restore. */
  const [userOpenPending, setUserOpenPending] = useState(false)
  /** User chose to reveal the warmed book overlay. */
  const [bookOpenPresented, setBookOpenPresented] = useState(false)
  /** Desk / warm-up surface while the book is closed. */
  const [welcomeSurface, setWelcomeSurface] = useState<WelcomeClassSurface>('desk')

  useEffect(() => {
    setWelcomeSurface('desk')
  }, [studentId, activeClassSessionId])
  /** Student-facing end-of-class goodbye (after manual End class). */
  const [classWrapSummary, setClassWrapSummary] = useState<ReadingCheckClassWrapSummary | null>(null)
  const [launcherCovers, setLauncherCovers] = useState<SimpleBookLaunchCover[]>([])
  /** Welcome-shelf pick (overrides URL prefer while on this route). */
  const [chosenBookId, setChosenBookId] = useState<string | null>(() => preferBookId?.trim() || null)
  const [chosenUnitId, setChosenUnitId] = useState<string | null>(() => preferUnitId?.trim() || null)
  /** Lesson board open (not minimized) — class chrome stays under the book/board stack. */
  const [lessonBoardOpen, setLessonBoardOpen] = useState(false)
  /** WELCOME Extra practice line: open list once the book is presented. */
  const [preferExtraPractice, setPreferExtraPractice] = useState(false)
  const practiceSheets = usePracticeSheets()
  /** Assignment shown in the live-class Homework Review sheet. Only one sheet at a time. */
  const [homeworkSheetId, setHomeworkSheetId] = useState<string | null>(null)
  /**
   * Page chosen from a Deck row. The warmed reader only applies a page when the book or
   * unit changes, so a new jump also bumps `deckJumpNonce` to re-warm the overlay.
   */
  const [deckOpenPdfPage, setDeckOpenPdfPage] = useState<number | null>(null)
  const [deckJumpNonce, setDeckJumpNonce] = useState(0)

  const mapBookChromeOpen = bookOpenPresented
  /** Above the book only while the board is not covering the center. */
  const classChromeElevated = mapBookChromeOpen && !lessonBoardOpen

  const shelfDefaultCover = launcherCovers.find((cover) => cover.isTodayPlan) ?? launcherCovers[0] ?? null
  const shelfDefaultBookId = shelfDefaultCover?.bookId ?? null
  const shelfDefaultUnitId = shelfDefaultCover?.unitId ?? null
  const urlPreferBookId = preferBookId?.trim() || null
  const urlPreferUnitId = preferUnitId?.trim() || null
  const chosenCover = chosenBookId
    ? launcherCovers.find((cover) => cover.bookId === chosenBookId) ?? null
    : null
  const teachingBookId = chosenCover?.bookId || urlPreferBookId || shelfDefaultBookId
  const teachingUnitId =
    (chosenCover ? chosenUnitId || chosenCover.unitId : null) || urlPreferUnitId || shelfDefaultUnitId

  const refreshProfile = useCallback(() => {
    setProfileTick((n) => n + 1)
  }, [])

  const student = useMemo(() => {
    if (!isHydrated || !recordsReady) return null
    return getStudentProfileView(studentId)
  }, [isHydrated, recordsReady, studentId, profileTick])

  useEffect(() => {
    if (openChecksPrep) setChecksPrepOpen(true)
  }, [openChecksPrep])

  useEffect(() => {
    setChosenBookId(preferBookId?.trim() || null)
    setChosenUnitId(preferUnitId?.trim() || null)
  }, [preferBookId, preferUnitId, studentId])

  useEffect(() => {
    if (!isHydrated || activeClassSessionId) return
    const saved = readMapBookOverlaySession(studentId)
    if (!saved.open) return
    if (saved.bookId) setChosenBookId(saved.bookId)
    if (saved.unitId) setChosenUnitId(saved.unitId)
  }, [isHydrated, studentId, activeClassSessionId])

  useEffect(() => {
    if (!chosenBookId || launcherCovers.length === 0) return
    const stillAssigned = launcherCovers.some((cover) => cover.bookId === chosenBookId)
    if (stillAssigned) return
    setChosenBookId(null)
    setChosenUnitId(null)
  }, [chosenBookId, launcherCovers])

  useEffect(() => {
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ studentId?: string }>).detail
      if (detail?.studentId && detail.studentId !== studentId) return
      refreshProfile()
    }
    window.addEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChanged)
    return () => window.removeEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChanged)
  }, [studentId, refreshProfile])

  /** Arm hidden reader warm-up as soon as the map shell is ready for this student. */
  useEffect(() => {
    if (!isHydrated || !recordsReady) return
    const student = getStudentProfileView(studentId)
    if (!student) return
    /** Prep and live both land on the desk; only `?openBook=1` auto-opens the book. */
    const autoOpen = openBookOnEnter
    const savedBookSession =
      !activeClassSessionId ? readMapBookOverlaySession(studentId) : null
    // Restore a prior open only on a bare map return — not when entering a class
    // (desk should lead; stale open often pointed at the wrong unit).
    const restoringBook =
      !activeClassSessionId && Boolean(savedBookSession?.open)
    const restoredBookId = savedBookSession?.bookId ?? null
    const restoredUnitId = savedBookSession?.unitId ?? null
    if (restoringBook) {
      setChosenBookId(restoredBookId)
      setChosenUnitId(restoredUnitId)
    } else {
      setChosenBookId(preferBookId?.trim() || null)
      setChosenUnitId(preferUnitId?.trim() || null)
    }
    setBookWarmArmed(true)
    setBookPagesReady(false)
    setBookOpenPresented(false)
    setUserOpenPending(false)
    setBookOpenAttempted(autoOpen || restoringBook)
    setWelcomeSurface('desk')
  }, [isHydrated, recordsReady, studentId, activeClassSessionId, openBookOnEnter, preferBookId, preferUnitId])

  const rewarmTeachingTarget = useCallback(
    (bookId: string, unitId: string) => {
      const student = getStudentProfileView(studentId)
      if (!student) return
      void fetchBooksLibraryCached()
        .then((lib) => {
          const openTarget = getStudentOpenTargetForBook(studentId, bookId, lib)
          const resumeUnitId = openTarget?.unitId ?? unitId
          const resumePage =
            openTarget?.pdfPage ??
            getStudentTeachingOpenPdfPageForBookUnit(studentId, bookId, resumeUnitId, lib)
          return warmMapInitialBookSpreadPrefetch({
            library: lib,
            assignedBookIds: student.assignedBookIds ?? [],
            assignedUnitRefs: student.assignedUnitRefs ?? [],
            curriculumHistory: student.curriculumHistory ?? [],
            preferBookId: bookId,
            preferUnitId: resumeUnitId,
            preferResumePage: resumePage,
          })
        })
        .catch(() => {})
    },
    [studentId],
  )

  const handleOpenBook = useCallback(
    (bookId: string, unitId: string) => {
      if (bookOpenPresented) return

      const targetChanged = teachingBookId !== bookId || teachingUnitId !== unitId

      setChosenBookId(bookId)
      setChosenUnitId(unitId)
      setUserOpenPending(true)
      setBookOpenAttempted(true)

      if (targetChanged) {
        setBookPagesReady(false)
        rewarmTeachingTarget(bookId, unitId)
      }
    },
    [bookOpenPresented, rewarmTeachingTarget, teachingBookId, teachingUnitId],
  )

  const handleSwitchTeachingBook = useCallback(
    (bookId: string, unitId: string) => {
      const openTarget = getStudentOpenTargetForBook(studentId, bookId, getBooksLibraryCached())
      const nextUnitId = openTarget?.unitId ?? unitId
      if (!bookOpenPresented) {
        handleOpenBook(bookId, nextUnitId)
        return
      }
      if (teachingBookId === bookId && teachingUnitId === nextUnitId) return
      setChosenBookId(bookId)
      setChosenUnitId(nextUnitId)
      // Mid-class strip swaps stay quiet — overlay already keeps unit PDFs warm.
    },
    [bookOpenPresented, handleOpenBook, studentId, teachingBookId, teachingUnitId],
  )

  const handleOpenDefaultBook = useCallback(() => {
    const first = launcherCovers.find((cover) => cover.isTodayPlan) ?? launcherCovers[0]
    if (!first) return
    handleOpenBook(first.bookId, first.unitId)
  }, [handleOpenBook, launcherCovers])

  const handleBookReadyToPresent = useCallback(() => {
    setBookPagesReady(true)
  }, [])

  /** After a pending open request, open the book once pages are drawable. */
  useEffect(() => {
    if (!bookOpenAttempted || !bookPagesReady || bookOpenPresented) return
    setBookOpenPresented(true)
    setBookOpenAttempted(false)
    setUserOpenPending(false)
  }, [bookOpenAttempted, bookPagesReady, bookOpenPresented])

  const handleBookPaintInvalidated = useCallback(() => {
    setBookPagesReady(false)
  }, [])

  const handleBookOpenPaintTimeout = useCallback(() => {
    toast.error('The book is taking too long to load. Retrying…')
    if (bookOpenPresented) {
      // Already teaching — keep the overlay. In-place book swaps must not
      // dump back to the yellow shelf.
      return
    }
    setBookOpenAttempted(false)
    setUserOpenPending(false)
    setBookPagesReady(false)
    setBookOpenPresented(false)
    setBookWarmArmed(false)
    window.requestAnimationFrame(() => setBookWarmArmed(true))
  }, [bookOpenPresented])

  const handleBookClose = useCallback(() => {
    clearMapBookOverlayOpenSession(studentId)
    const session = activeClassSessionId
      ? getStudentProfileView(studentId)?.scheduledClasses?.find((s) => s.id === activeClassSessionId)
      : undefined
    const prep =
      session != null && (session.status === 'planned' || session.status === 'prepared')
    if (prep) {
      router.push(`/students/${encodeURIComponent(studentId)}?tab=classes`)
      return
    }
    setWelcomeSurface('desk')
    setBookOpenPresented(false)
    setBookOpenAttempted(false)
    setUserOpenPending(false)
    setLessonBoardOpen(false)
    setPreferExtraPractice(false)
    setDeckOpenPdfPage(null)
  }, [activeClassSessionId, router, studentId])

  const handleClassEndedWrap = useCallback(
    (payload: { sessionId: string; summary: ReadingCheckClassWrapSummary }) => {
      handleBookClose()
      setClassWrapSummary(payload.summary)
      setProfileTick((n) => n + 1)
    },
    [handleBookClose],
  )

  const handleWrapDone = useCallback(() => {
    setClassWrapSummary(null)
    clearMapBookOverlayOpenSession(studentId)
    router.replace('/students')
    router.refresh()
  }, [router, studentId])

  useEffect(() => {
    if (!bookOpenPresented) return
    writeMapBookOverlayOpenSession(studentId, {
      bookId: teachingBookId,
      unitId: teachingUnitId,
    })
  }, [bookOpenPresented, studentId, teachingBookId, teachingUnitId])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented) return
      if (isBookOverlayKeyboardTypingTarget()) return
      /** A sheet over the classroom (e.g. Homework Review) owns the keyboard. */
      if (document.querySelector('[data-book-overlay-modal]')) return

      const mod = e.ctrlKey || e.metaKey || e.altKey
      const keyLower = e.key.length === 1 ? e.key.toLowerCase() : e.key

      if (keyLower === 'escape' && bookOpenPresented) {
        e.preventDefault()
        handleBookClose()
        return
      }

      if (
        challengeMapLayerEnabled &&
        !mod &&
        keyLower === MAP_SPELL_BOOK_SHORTCUT_KEY &&
        !bookOpenPresented
      ) {
        e.preventDefault()
        handleOpenDefaultBook()
        return
      }

      if (!mod && keyLower === MAP_STUDENT_REWARD_SHORTCUT_KEY && !bookOpenPresented) {
        if (e.repeat) return
        e.preventDefault()
        triggerReward()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [bookOpenPresented, handleBookClose, handleOpenDefaultBook, triggerReward])

  useEffect(() => {
    setIsHydrated(true)
  }, [])

  /** Start books + PDF worker as soon as the client mounts — do not wait for student records. */
  useEffect(() => {
    if (!isHydrated) return
    void fetchBooksLibraryCached().catch(() => {})
    void ensureReactPdfWorker().catch(() => {})
  }, [isHydrated])

  /** Fullscreen map is outside AppShell — load student records from disk before lookup (same as Students list). */
  useEffect(() => {
    let cancelled = false
    void ensureStudentRecordsHydrated().then(() => {
      if (!cancelled) setRecordsReady(true)
    })
    const onHydrated = () => setRecordsReady(true)
    window.addEventListener(STUDENT_RECORDS_HYDRATED_EVENT, onHydrated)
    return () => {
      cancelled = true
      window.removeEventListener(STUDENT_RECORDS_HYDRATED_EVENT, onHydrated)
    }
  }, [])

  useEffect(() => {
    void hydrateLessonVaultFromDisk()
  }, [])

  const vaultCards = useSyncExternalStore(
    subscribeLessonVault,
    () => getLessonVaultCardsForStudent(studentId),
    () => EMPTY_LESSON_VAULT_CARDS,
  )

  const welcomeSoftTiles = useMemo(() => {
    const record = getStudents().find((row) => row.id === studentId)
    const previous = classroomHomePreviousCompletedClass(
      record?.scheduledClasses ?? [],
      activeClassSessionId,
    )
    const scope = classroomHomeWelcomeWarmupScope(previous)
    return listWelcomeSoftWordTiles({
      cards: vaultCards,
      hidden: sanitizeWordReviewHidden(record?.wordReviewHidden),
      cap: REVIEW_WORD_CAP,
      lastLesson: scope.lastLesson,
      lastClassWindow: scope.lastClassWindow,
    })
  }, [studentId, vaultCards, profileTick, activeClassSessionId])
  const welcomeSoftWords = useMemo(
    () => welcomeSoftTiles.map((tile) => tile.word),
    [welcomeSoftTiles],
  )
  const welcomeVaultWords = useMemo(() => {
    const record = getStudents().find((row) => row.id === studentId)
    return listWelcomeVaultWordTiles({
      cards: vaultCards,
      hidden: sanitizeWordReviewHidden(record?.wordReviewHidden),
    })
  }, [studentId, vaultCards, profileTick])
  const welcomePrep = activeClassSessionId
    ? getStudents()
        .find((row) => row.id === studentId)
        ?.scheduledClasses?.find((session) => session.id === activeClassSessionId)?.welcomePrep
    : undefined
  const welcomeCards = useMemo(
    () =>
      resolveWelcomePrepTiles({
        prep: welcomePrep,
        automatic: welcomeSoftTiles,
        vault: welcomeVaultWords,
      }),
    [welcomePrep, welcomeSoftTiles, welcomeVaultWords],
  )

  /** Keep the route from scrolling the document; wheel/trackpad and mobile overscroll were revealing the page behind the map. */
  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const prevHtmlOverflow = html.style.overflow
    const prevBodyOverflow = body.style.overflow
    const prevHtmlOverscroll = html.style.overscrollBehavior
    const prevBodyOverscroll = body.style.overscrollBehavior
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'
    body.style.overscrollBehavior = 'none'
    return () => {
      html.style.overflow = prevHtmlOverflow
      body.style.overflow = prevBodyOverflow
      html.style.overscrollBehavior = prevHtmlOverscroll
      body.style.overscrollBehavior = prevBodyOverscroll
    }
  }, [])

  /** Warm covers + first teaching target (URL prefer, else first assigned cover). */
  useEffect(() => {
    if (!isHydrated || !recordsReady) return
    const student = getStudentProfileView(studentId)
    if (!student) return
    void fetchBooksLibraryCached()
      .then((lib) => {
        const planned =
          activeClassSessionId != null
            ? resolveClassTeachingBookUnit(studentId, activeClassSessionId, lib)
            : null
        const classBookIds = inClassBookIds(student.assignedBookIds, student.bookAssignmentStatus)
        const plannedOnDesk = Boolean(planned?.bookId && classBookIds.includes(planned.bookId))
        const upNext = plannedOnDesk ? null : getStudentDefaultBookUnitForReader(studentId, lib)
        const todayBookId = (plannedOnDesk ? planned?.bookId : null) || preferBookId?.trim() || upNext?.bookId || null
        const todayUnitId =
          (plannedOnDesk ? planned?.unitId : null) ||
          preferUnitId?.trim() ||
          (todayBookId === upNext?.bookId ? upNext?.unitId : null) ||
          null
        const covers = resolveLauncherBookCovers({
          library: lib,
          assignedBookIds: classBookIds,
          assignedUnitRefs: student.assignedUnitRefs ?? [],
        }).map((entry) => {
          const openTarget = getStudentOpenTargetForBook(studentId, entry.bookId, lib)
          const unitId =
            todayBookId && entry.bookId === todayBookId && todayUnitId
              ? todayUnitId
              : openTarget?.unitId ?? entry.unitId
          const book = lib.books.find((b) => b.id === entry.bookId)
          const unit = book?.units.find((u) => u.id === unitId)
          const unitLabel = unit?.title?.trim() || entry.unitTitle?.trim() || undefined
          const isToday = Boolean(todayBookId && entry.bookId === todayBookId)
          const section = isToday ? planned?.section : null
          const lessonLabel = isToday
            ? classroomHomeLessonLabel({
                unitLabel,
                lessonTitle: section?.lessonTitle,
                partTitle: section?.partTitle,
                title: section?.title,
              })
            : undefined
          const page = getStudentTeachingOpenPdfPageForBookUnit(studentId, entry.bookId, unitId, lib)
          return {
            ...entry,
            unitId,
            ...(unitLabel ? { unitLabel } : {}),
            ...(lessonLabel ? { lessonLabel } : {}),
            ...(page != null && page >= 1 ? { lastStopLabel: `p. ${page}` } : {}),
            ...(isToday ? { isTodayPlan: true } : {}),
          } satisfies SimpleBookLaunchCover
        })
        setLauncherCovers(covers)

        const warmBookId = chosenBookId || preferBookId?.trim() || todayBookId || covers[0]?.bookId || null
        const warmUnitId = chosenUnitId || preferUnitId?.trim() || todayUnitId || covers[0]?.unitId || null
        if (!warmBookId || !warmUnitId) return

        return warmMapInitialBookSpreadPrefetch({
          library: lib,
          assignedBookIds: classBookIds,
          assignedUnitRefs: student.assignedUnitRefs ?? [],
          curriculumHistory: student.curriculumHistory ?? [],
          preferBookId: warmBookId,
          preferUnitId: warmUnitId,
          preferResumePage: getStudentTeachingOpenPdfPageForBookUnit(studentId, warmBookId, warmUnitId, lib),
        })
      })
      .catch(() => {})
    void ensureReactPdfWorker().catch(() => {})
  }, [isHydrated, recordsReady, studentId, preferBookId, preferUnitId, chosenBookId, chosenUnitId, profileTick, activeClassSessionId])

  const handlePrepReadingPlaceChange = useCallback((place: BookReaderPlace | null) => {
    setPrepReadingPlace(place)
  }, [])

  if (!isHydrated || !recordsReady) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-6">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    )
  }

  if (!student) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-6">
        <p className="text-base font-semibold text-foreground">Student not found</p>
        <p className="mt-2 text-sm text-muted-foreground">
          This map is not available yet. Return to Students and select an active student.
        </p>
      </div>
    )
  }

  const activeSession =
    activeClassSessionId ? student.scheduledClasses?.find((s) => s.id === activeClassSessionId) : undefined

  const bookOverlayClassSessionId = resolveBookOverlayClassSessionId({
    urlClassSessionId: activeClassSessionId,
    sessions: student.scheduledClasses,
  })

  const isLive = activeSession?.status === 'in_progress'
  const isPrepMode =
    Boolean(activeSession) &&
    (activeSession?.status === 'planned' || activeSession?.status === 'prepared')
  const showClassWrap = classWrapSummary != null
  /** This live class's own homework review rows, not the Dashboard queue. */
  const homeworkReviewItems =
    isLive && !showClassWrap ? listClassroomHomeworkReviewItems(activeSession) : []

  const shelfTone: BookLaunchShelfTone = showClassWrap
    ? 'wrap'
    : isLive
      ? 'welcome'
      : 'prep'

  const todayCover = launcherCovers.find((cover) => cover.isTodayPlan) ?? launcherCovers[0]

  const lastTime = classroomHomeLastTime({
    sessions: student.scheduledClasses,
    currentSessionId: activeClassSessionId,
    needsPracticeWords: welcomeSoftWords,
  })
  const streakCount = classroomHomeCompletedStreak(student.scheduledClasses)
  const deck = showClassWrap
    ? null
    : buildClassroomDeck({ sessions: student.scheduledClasses, current: activeSession })

  function handleOpenDeckTarget(target: DeckRowTarget) {
    if (target.kind === 'homework') {
      if (isLive) setHomeworkSheetId(target.assignmentId)
      return
    }
    if (target.pdfPage != null) {
      setDeckOpenPdfPage(target.pdfPage)
      setDeckJumpNonce((n) => n + 1)
      setBookPagesReady(false)
    }
    handleOpenBook(target.bookId, target.unitId)
  }

  /** Welcome / map exit — back to this student’s home (Now). */
  const mapExitHref = `/students/${encodeURIComponent(studentId)}?tab=now`

  function handleSetPrepStartHere() {
    if (prepExitBusy || prepStartHereBusy || !prepReadingPlace) return
    setPrepStartHereBusy(true)
    try {
      const result = setStudentNextClassStartAtPdfPage(
        studentId,
        prepReadingPlace,
        getBooksLibraryCached(),
      )
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      void flushStudentRecordsToDisk()
      toast.success(
        result.mappedPage != null
          ? `Next class opens here · p. ${result.mappedPage}`
          : 'Next class opens here',
      )
    } finally {
      setPrepStartHereBusy(false)
    }
  }

  async function handleSaveAndExitPrep() {
    if (prepExitBusy) return
    setPrepExitBusy('save')
    try {
      await flushAnnotationsForClassEnd()
      clearMapBookOverlayOpenSession(studentId)
      toast.success('Saved')
      router.push(`/students/${encodeURIComponent(studentId)}?tab=classes`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save.')
      setPrepExitBusy(null)
    }
  }

  async function handleExitPrepWithoutSave() {
    if (prepExitBusy) return
    setPrepExitBusy('leave')
    try {
      // Durability is unconditional on prep exit; this path does not discard marks.
      await flushAnnotationsForClassEnd()
      clearMapBookOverlayOpenSession(studentId)
      router.push(`/students/${encodeURIComponent(studentId)}?tab=classes`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save annotations before leaving.')
      setPrepExitBusy(null)
    }
  }

  const teachingTarget =
    activeClassSessionId != null
      ? resolveClassTeachingBookUnit(studentId, activeClassSessionId, getBooksLibraryCached())
      : null
  const lessonPartOptions = listTodaysClassLessonParts(
    getStudentSectionOptions(studentId, getBooksLibraryCached()),
    teachingTarget?.section ?? activeSession?.selectedSection ?? null,
  )
  const startPartId = teachingTarget?.section?.id ?? activeSession?.selectedSection?.id ?? null
  const skippedPartIds = activeSession?.prepSkippedPartIds ?? []
  const deskParts = lessonPartOptions.map((option) => ({
    id: option.id,
    title: option.title,
    kindLabel: todaysClassPartKindLabel(option.partStructureTag),
    isStart: option.id === startPartId,
    skipped: skippedPartIds.some((id) => id === option.id),
    bookId: option.bookId,
    unitId: option.unitId,
    lessonId: option.lessonId,
    partId: option.partId,
    tag: option.partStructureTag ?? null,
  }))
  const plannedWords = activeSession
    ? (activeSession.plannedVocabulary?.length
        ? activeSession.plannedVocabulary
        : prepRevisitWordLabels(activeSession))
    : []
  const todayLesson = {
    contextLine: classroomHomeContextLine([
      todayCover?.bookTitle,
      todayCover?.unitLabel,
      todayCover?.lessonLabel,
    ]),
    lines: activeSession
      ? buildClassroomHomeLessonLines({
          parts: deskParts,
          prepTimeBlocks: activeSession.prepTimeBlocks,
          words: plannedWords,
          grammarTarget: activeSession.classroomHomeGoals?.grammar,
          prepPriorities: activeSession.prepPriorities,
          sessionGoals: activeSession.goals,
        })
      : [],
  }
  const welcomePracticePick = practiceSheets.hydrated
    ? pickPracticeSheetForWelcome(
        practiceSheets.sheets,
        (sheetId) => practiceSheets.getResult(student.id, sheetId),
        { bookId: teachingBookId, unitId: teachingUnitId },
      )
    : null
  const welcomeExtraPractice =
    !showClassWrap && welcomePracticePick
      ? {
          title: practiceSheetWelcomeLabel(welcomePracticePick.sheet),
          stillToTry: welcomePracticePick.stillToTry,
          onOpen: () => {
            setPreferExtraPractice(true)
            handleOpenDefaultBook()
          },
        }
      : null
  const practisedThisClassLine = formatPracticeSheetsPractisedLine(
    practiceSheetsPractisedSince(
      practiceSheets.sheets,
      (sheetId) => practiceSheets.getResult(student.id, sheetId),
      activeSession?.classStartedAt,
      3,
      { bookId: teachingBookId, unitId: teachingUnitId },
    ),
  )
  const review = showClassWrap
    ? buildClassroomHomeReview({
        startedAt: activeSession?.classStartedAt,
        endedAt: activeSession?.classEndedAt,
        durationMin: activeSession?.durationMin,
        contextLine: todayLesson.contextLine,
        practiced: todayLesson.lines,
        learnedWords: activeSession?.learnedWords,
        answers: classWrapSummary,
        reviewWords: welcomeSoftWords,
        extraPracticeLine: practisedThisClassLine,
      })
    : null

  return (
    <div
      className={cn(
        'fixed inset-0 z-0 overflow-hidden overscroll-none',
        FULLSCREEN_CLASS_SCOPE,
        mapBookChromeOpen || isPrepMode || isLive || showClassWrap
          ? 'bg-[var(--book-reading-mat)]'
          : 'bg-background',
      )}
    >
      <ClassAutoStartReconciler />
      {isLive && activeSession && !showClassWrap ? (
        <ClassSessionMapTimer
          studentId={student.id}
          studentName={student.name}
          session={activeSession}
          assignedBookIds={student.assignedBookIds}
          /** Book open → prep-style live capsule; Welcome → soft timer + End + … */
          elevated={classChromeElevated}
          deskTimer={
            !mapBookChromeOpen &&
            !showClassWrap &&
            shelfTone === 'welcome'
          }
          homeworkItems={homeworkReviewItems}
          onOpenHomework={setHomeworkSheetId}
          onClassEnded={handleClassEndedWrap}
        />
      ) : null}
      {isLive && activeSession && !showClassWrap ? (
        <ClassroomHomeworkReviewSheet
          studentId={student.id}
          sessionId={activeSession.id}
          items={homeworkReviewItems}
          assignmentId={homeworkSheetId}
          onClose={() => setHomeworkSheetId(null)}
          onChanged={refreshProfile}
        />
      ) : null}
      {isPrepMode && activeSession && !showClassWrap ? (
        <PrepSessionCapsule
          bookOpen={mapBookChromeOpen}
          checksPrepOpen={checksPrepOpen}
          onOpenChecksPrep={() => setChecksPrepOpen(true)}
          exitBusy={prepExitBusy}
          onSaveAndExit={() => void handleSaveAndExitPrep()}
          onExitWithoutSave={() => void handleExitPrepWithoutSave()}
          onSetStartHere={handleSetPrepStartHere}
          setStartHereBusy={prepStartHereBusy}
          setStartHereDisabled={!prepReadingPlace}
        />
      ) : null}
      {challengeMapLayerEnabled && !showClassWrap ? (
        <div className={mapBookChromeOpen ? 'hidden' : 'relative h-full min-h-0 w-full'}>
          <div className="map-viewport-bottom-shadow" aria-hidden />
          <StudentMapTab key={student.id} student={student} fullscreen introMode={introMode} />
        </div>
      ) : (
        <SimpleBookLaunchShell
          exitHref={mapExitHref}
          studentName={student.name}
          showFirstClassWelcome={student.showFirstClassWelcome}
          shelfTone={shelfTone}
          covers={launcherCovers}
          onOpenBook={(bookId, unitId) => {
            handleOpenBook(bookId, unitId)
          }}
          openingBookId={userOpenPending ? chosenBookId ?? teachingBookId : teachingBookId}
          isBookOpeningPending={userOpenPending && !bookOpenPresented}
          hidden={mapBookChromeOpen && !showClassWrap}
          onWrapDone={handleWrapDone}
          todayLesson={todayLesson}
          lastTime={lastTime}
          deck={deck}
          onOpenDeckTarget={handleOpenDeckTarget}
          softWords={welcomeCards}
          welcomeLetterMode={welcomePrep?.letterMode ?? 'some'}
          welcomeShowChinese={welcomePrep?.showChinese ?? true}
          welcomeVaultWords={welcomeVaultWords}
          onWelcomePrepChange={(next) => {
            if (!activeClassSessionId) return
            const result = updateStudentClassPrep(studentId, activeClassSessionId, { welcomePrep: next })
            if (!result.ok) {
              toast.error(result.error)
              return
            }
            setProfileTick((n) => n + 1)
          }}
          streakCount={streakCount}
          review={review}
          extraPractice={welcomeExtraPractice}
          welcomeSurface={welcomeSurface}
          onWelcomeSurfaceChange={setWelcomeSurface}
          resumeBookId={teachingBookId}
        />
      )}
      {challengeMapLayerEnabled && !showClassWrap ? (
        <FantasyHUD
          exitHref={mapExitHref}
          onOpenBook={handleOpenDefaultBook}
          isBookOverlayOpen={mapBookChromeOpen}
          isBookOpeningPending={userOpenPending && !bookOpenPresented}
        />
      ) : null}
      {(isPrepMode || checksPrepOpen) && activeSession && !showClassWrap ? (
        <ReadingCheckPrepPanel
          open={checksPrepOpen}
          onOpenChange={setChecksPrepOpen}
          studentId={studentId}
          bookId={teachingBookId ?? preferBookId}
          unitId={teachingUnitId ?? preferUnitId}
        />
      ) : null}
      <FullscreenBookOverlay
        key={`${student.id}:${deckJumpNonce}`}
        preferOpenPdfPage={deckOpenPdfPage}
        studentId={student.id}
        activeClassSessionId={bookOverlayClassSessionId}
        assignedBookIds={student.assignedBookIds}
        bookAssignmentStatus={student.bookAssignmentStatus}
        assignedUnitRefs={student.assignedUnitRefs}
        curriculumHistory={student.curriculumHistory}
        studentName={student.name}
        isPrepMode={isPrepMode}
        preferBookId={teachingBookId}
        preferUnitId={teachingUnitId}
        preferExtraPractice={preferExtraPractice}
        open={bookWarmArmed}
        presented={bookOpenPresented}
        onBookReadyToPresent={handleBookReadyToPresent}
        onBookPaintInvalidated={handleBookPaintInvalidated}
        onBookOpenPaintTimeout={handleBookOpenPaintTimeout}
        onLessonBoardOpenChange={setLessonBoardOpen}
        onSwitchTeachingBook={handleSwitchTeachingBook}
        onReadingPlaceChange={isPrepMode ? handlePrepReadingPlaceChange : undefined}
        onClose={handleBookClose}
        onOpenOpening={isLive ? handleBookClose : undefined}
      />
    </div>
  )
}
