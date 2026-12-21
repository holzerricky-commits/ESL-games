'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { useEffect } from 'react'
import { ArrowLeft, BookOpen, Loader2 } from 'lucide-react'
import { BookCoverMockup } from '@/components/books/book-cover-mockup'
import { BookCoverMockupArt } from '@/components/books/book-cover-mockup-art'
import { CachedBookImage } from '@/components/books/cached-book-image'
import { bookCoverImageUrl } from '@/lib/books/book-cover-display'
import { bookOverlayMaterialBgTextureEnabled } from '@/lib/books/feature-flags'
import { PDF_HERO_THUMB_WIDTH } from '@/lib/books/pdf-thumbnail-cache'
import { CLASS_LAUNCH_BTN } from '@/components/students/fullscreen-book-overlay/constants'
import { isBookOverlayKeyboardTypingTarget } from '@/lib/books/book-overlay-keyboard-guards'
import { classroomHomeCoverAction } from '@/lib/students/classroom-home-covers'
import { type ClassroomHomeGoalLine } from '@/lib/students/classroom-home-goals'
import { ClassroomHomeReviewCard } from '@/components/students/classroom-home-review'
import { ClassroomHomeStreakChip } from '@/components/students/classroom-home-continuity'
import {
  ClassroomWelcomeSteps,
  type WelcomeClassSurface,
} from '@/components/students/welcome-class-steps'
import type { WelcomePrepLetterMode, WelcomeSoftWordTile } from '@/lib/students/learning-vault-view'
import {
  classroomHomeShouldShowStreak,
  type ClassroomHomeLastTime as ClassroomHomeLastTimeData,
} from '@/lib/students/classroom-home-continuity'
import type { ClassroomDeck, DeckRowTarget } from '@/lib/students/classroom-deck'
import {
  classroomHomeReviewHasExtras,
  type ClassroomHomeReview,
} from '@/lib/students/classroom-home-review'
import { cn } from '@/lib/utils'
import './welcome-desk.css'

export interface SimpleBookLaunchCover {
  bookId: string
  unitId: string
  filePath: string
  cacheUnitId: string
  bookTitle: string
  /** When set, shown instead of PDF page 1. */
  imagePath?: string
  /** Short resume hint under the title (e.g. "p. 42"). */
  lastStopLabel?: string
  /** Planned book for this class — leads the Continue card. */
  isTodayPlan?: boolean
  /** Current unit name (e.g. "Unit 3"). */
  unitLabel?: string
  /** Current lesson / part name when known. */
  lessonLabel?: string
}

/** prep = teacher-only; welcome = student ceremony; pick = mid-class shelf; wrap = end-of-class goodbye. */
export type BookLaunchShelfTone = 'prep' | 'welcome' | 'pick' | 'wrap'

interface SimpleBookLaunchShellProps {
  exitHref: string
  studentName?: string | null
  /** When true, greet as a first-time student ("Welcome") instead of "Welcome back". */
  showFirstClassWelcome?: boolean
  /** Shelf headline tone. Defaults to welcome ceremony. */
  shelfTone?: BookLaunchShelfTone
  covers?: SimpleBookLaunchCover[]
  onOpenBook?: (bookId: string, unitId: string) => void
  /** Book id currently loading / opening (shows spinner on that cover). */
  openingBookId?: string | null
  isBookOpeningPending?: boolean
  hidden?: boolean
  onWrapDone?: () => void
  /** When set, Exit/Back runs this instead of navigating to `exitHref`. */
  onExit?: () => void
  exitLabel?: string
  todayLesson?: {
    contextLine: string | null
    lines: ClassroomHomeGoalLine[]
  } | null
  lastTime?: ClassroomHomeLastTimeData | null
  /** Desk: done last time + planned for today, from real plan items. */
  deck?: ClassroomDeck | null
  onOpenDeckTarget?: (target: DeckRowTarget) => void
  /** Soft vault tiles for WELCOME (picture + word). */
  softWords?: readonly WelcomeSoftWordTile[] | null
  streakCount?: number
  review?: ClassroomHomeReview | null
  /** Desk: unfinished Extra practice sheet line under Continue. */
  extraPractice?: {
    title: string
    stillToTry: number
    onOpen: () => void
  } | null
  welcomeSurface?: WelcomeClassSurface
  onWelcomeSurfaceChange?: (surface: WelcomeClassSurface) => void
  /** Book to reopen from the opening sequence after a live class has already opened one. */
  resumeBookId?: string | null
  welcomeLetterMode?: WelcomePrepLetterMode
  welcomeShowChinese?: boolean
  welcomeVaultWords?: readonly WelcomeSoftWordTile[]
  onWelcomePrepChange?: (next: {
    wordKeys: string[]
    letterMode: WelcomePrepLetterMode
    showChinese: boolean
  }) => void
}

function getStudentFirstName(name: string | null | undefined): string | null {
  const trimmed = name?.trim()
  if (!trimmed) return null
  const first = trimmed.split(/\s+/)[0]
  return first || trimmed
}

function formatTodayLine(lines: ClassroomHomeGoalLine[]): string | null {
  const parts: string[] = []
  for (const line of lines) {
    const title = line.label?.trim() || line.text.trim()
    const detail = line.detail?.trim()
    if (!title) continue
    parts.push(detail ? `${title} · ${detail}` : title)
  }
  if (parts.length === 0) return null
  return parts.join(' · ')
}

function CoverArt({ cover, widthPx }: { cover: SimpleBookLaunchCover; widthPx: number }) {
  return (
    <BookCoverMockup widthPx={widthPx} interactive>
      {cover.imagePath ? (
        <CachedBookImage src={bookCoverImageUrl(cover.imagePath)} className="book-cover-mockup__art" />
      ) : (
        <BookCoverMockupArt filePath={cover.filePath} pageNumber={1} label={cover.bookTitle} />
      )}
    </BookCoverMockup>
  )
}

function PrepShelfCover({
  cover,
  size,
  isPending,
  dimmed,
  shortcutHint,
  onOpen,
}: {
  cover: SimpleBookLaunchCover
  size: 'primary' | 'secondary'
  isPending: boolean
  dimmed: boolean
  shortcutHint?: string
  onOpen: () => void
}) {
  const action = classroomHomeCoverAction(cover)
  const widthPx = size === 'primary' ? 188 : 120
  const openLabel = isPending
    ? `Opening ${cover.bookTitle}`
    : shortcutHint
      ? `${action} ${cover.bookTitle} (${shortcutHint})`
      : `${action} ${cover.bookTitle}`
  const titleBits = [cover.bookTitle, cover.unitLabel].map((part) => part?.trim()).filter(Boolean)
  const subtitleBits = [cover.lessonLabel, cover.lastStopLabel].map((part) => part?.trim()).filter(Boolean)

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        aria-label={openLabel}
        aria-busy={isPending}
        disabled={isPending || dimmed}
        onClick={onOpen}
        title={isPending || dimmed ? undefined : `${openLabel} · Esc to close`}
        className={cn(
          'rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50',
          isPending && 'book-launch-cover-btn--opening',
          dimmed && 'pointer-events-none opacity-40',
        )}
      >
        <span className="relative inline-block shrink-0">
          <CoverArt cover={cover} widthPx={widthPx} />
          {isPending ? (
            <span
              className="pointer-events-none absolute left-0 top-0 z-10 flex items-center justify-center"
              style={{ width: widthPx, bottom: '1.25rem' }}
            >
              <Loader2 className="h-8 w-8 animate-spin text-white/80 drop-shadow-md" aria-hidden />
            </span>
          ) : null}
        </span>
      </button>
      {titleBits.length > 0 ? (
        <p className="max-w-[14rem] text-center text-sm font-semibold text-white/90">{titleBits.join(' · ')}</p>
      ) : null}
      {subtitleBits.length > 0 ? (
        <p className="max-w-[14rem] text-center text-xs text-white/60">{subtitleBits.join(' · ')}</p>
      ) : null}
      {size === 'primary' ? (
        <button
          type="button"
          className={cn(CLASS_LAUNCH_BTN, 'mt-1 px-5 py-2 text-sm')}
          disabled={isPending || dimmed}
          onClick={onOpen}
        >
          {isPending ? 'Opening…' : action}
        </button>
      ) : (
        <button
          type="button"
          className={cn(CLASS_LAUNCH_BTN, 'mt-1 px-4 py-1.5 text-sm')}
          disabled={isPending || dimmed}
          onClick={onOpen}
        >
          {isPending ? 'Opening…' : action}
        </button>
      )}
    </div>
  )
}

export function SimpleBookLaunchShell({
  exitHref,
  studentName = null,
  showFirstClassWelcome = false,
  shelfTone = 'welcome',
  covers = [],
  onOpenBook,
  openingBookId = null,
  isBookOpeningPending = false,
  hidden = false,
  onWrapDone,
  onExit,
  exitLabel = 'Exit',
  todayLesson = null,
  lastTime: _lastTime = null,
  deck = null,
  onOpenDeckTarget,
  softWords = null,
  streakCount = 0,
  review = null,
  extraPractice = null,
  welcomeSurface = 'desk',
  onWelcomeSurfaceChange,
  resumeBookId = null,
  welcomeLetterMode = 'some',
  welcomeShowChinese = true,
  welcomeVaultWords = [],
  onWelcomePrepChange,
}: SimpleBookLaunchShellProps) {
  const isWrap = shelfTone === 'wrap'
  const isCeremony = shelfTone === 'welcome' || shelfTone === 'pick'
  const isPrep = shelfTone === 'prep'

  useEffect(() => {
    if (hidden || isWrap || !onOpenBook) return
    const openBook = onOpenBook
    const todayCover = covers.find((c) => c.isTodayPlan)
    const primary = todayCover ?? covers[0]
    const secondary = covers.find((c) => c.bookId !== primary?.bookId) ?? covers[1]

    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented) return
      if (isBookOverlayKeyboardTypingTarget()) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      /** A sheet over the desk (e.g. Homework Review) owns the keyboard. */
      if (document.querySelector('[data-book-overlay-modal]')) return

      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key

      if ((key === 'b' || key === '1') && primary) {
        e.preventDefault()
        openBook(primary.bookId, primary.unitId)
        return
      }

      if (key === '2' && secondary) {
        e.preventDefault()
        openBook(secondary.bookId, secondary.unitId)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hidden, isWrap, onOpenBook, covers])

  const displayName = getStudentFirstName(studentName)
  const wrapAria = displayName ? `Great work, ${displayName}` : 'Great work today'

  const todayCover = covers.find((c) => c.isTodayPlan)
  const resumeCover = resumeBookId ? covers.find((c) => c.bookId === resumeBookId) ?? null : null
  const primaryCover = (isCeremony ? resumeCover : null) ?? todayCover ?? covers[0] ?? null
  const secondaryCover =
    covers.find((c) => c.bookId !== primaryCover?.bookId) ?? (covers.length > 1 ? covers[1] : null) ?? null
  const softWordTiles = softWords ?? []
  const showStreak = isWrap && classroomHomeShouldShowStreak(streakCount)
  const todayLine = todayLesson?.lines?.length ? formatTodayLine(todayLesson.lines) : null
  const showReview = isWrap && review != null && classroomHomeReviewHasExtras(review)

  const emptyBook = (
    <button
      type="button"
      aria-label={isBookOpeningPending ? 'Loading book' : 'Open book (B)'}
      aria-busy={isBookOpeningPending}
      disabled
      className="group flex max-w-[min(56vw,300px)] flex-col items-center gap-3 disabled:pointer-events-none disabled:opacity-90"
    >
      <span className="relative w-[min(48vw,260px)] shrink-0">
        <BookCoverMockup widthPx={PDF_HERO_THUMB_WIDTH} interactive>
          <div className="book-cover-mockup__fallback">
            <BookOpen className="h-10 w-10 opacity-60" aria-hidden />
            <span className="book-cover-mockup__fallback-label">No book assigned</span>
          </div>
        </BookCoverMockup>
      </span>
    </button>
  )

  const exitControl = !isWrap ? (
    onExit ? (
      <button
        type="button"
        onClick={onExit}
        aria-label={exitLabel}
        className={cn(
          CLASS_LAUNCH_BTN,
          'absolute left-4 top-4 z-10 inline-flex items-center gap-2 px-3.5 py-1.5 text-sm',
        )}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {exitLabel}
      </button>
    ) : (
      <Link
        href={exitHref}
        aria-label="Exit lesson screen"
        className={cn(
          CLASS_LAUNCH_BTN,
          'absolute left-4 top-4 z-10 inline-flex items-center gap-2 px-3.5 py-1.5 text-sm',
        )}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Exit
      </Link>
    )
  ) : null

  if (isCeremony) {
    const primaryPending = Boolean(
      primaryCover && isBookOpeningPending && openingBookId === primaryCover.bookId,
    )
    return (
      <div
        className={cn(
          'relative flex h-full min-h-0 w-full items-stretch justify-stretch overflow-hidden',
          hidden && 'hidden',
        )}
      >
        <div
          className={cn(
            'book-overlay-reading-bg absolute inset-0',
            bookOverlayMaterialBgTextureEnabled && 'book-overlay-reading-bg--textured',
          )}
          aria-hidden
        />
        <ClassroomWelcomeSteps
          exitHref={exitHref}
          onExit={onExit}
          exitLabel={exitLabel}
          canOpenBook={Boolean(primaryCover)}
          opening={primaryPending}
          studentName={studentName}
          showFirstClassWelcome={showFirstClassWelcome}
          softWords={softWordTiles}
          todayLine={todayLine}
          deck={deck}
          onOpenDeckTarget={onOpenDeckTarget}
          surface={welcomeSurface}
          onSurfaceChange={onWelcomeSurfaceChange}
          letterMode={welcomeLetterMode}
          showChinese={welcomeShowChinese}
          vaultWords={welcomeVaultWords}
          extraPractice={extraPractice}
          book={
            primaryCover
              ? {
                  bookTitle: primaryCover.bookTitle,
                  unitLabel: primaryCover.unitLabel,
                  lessonLabel: primaryCover.lessonLabel,
                  lastStopLabel: primaryCover.lastStopLabel,
                  imagePath: primaryCover.imagePath,
                  filePath: primaryCover.filePath,
                }
              : null
          }
          onOpenBook={() => {
            if (primaryCover) onOpenBook?.(primaryCover.bookId, primaryCover.unitId)
          }}
        />
      </div>
    )
  }

  if (isPrep) {
    const prepCover = todayCover ?? covers[0] ?? null
    const prepPending = Boolean(
      prepCover && isBookOpeningPending && openingBookId === prepCover.bookId,
    )
    return (
      <div
        className={cn(
          'relative flex h-full min-h-0 w-full items-stretch justify-stretch overflow-hidden',
          hidden && 'hidden',
        )}
      >
        <div
          className={cn(
            'book-overlay-reading-bg absolute inset-0',
            bookOverlayMaterialBgTextureEnabled && 'book-overlay-reading-bg--textured',
          )}
          aria-hidden
        />
        <ClassroomWelcomeSteps
          exitHref={exitHref}
          onExit={onExit}
          exitLabel={exitLabel}
          canOpenBook={Boolean(prepCover)}
          opening={prepPending}
          studentName={studentName}
          showFirstClassWelcome={showFirstClassWelcome}
          softWords={softWordTiles}
          todayLine={todayLine}
          deck={deck}
          onOpenDeckTarget={onOpenDeckTarget}
          surface={welcomeSurface}
          onSurfaceChange={onWelcomeSurfaceChange}
          editable
          letterMode={welcomeLetterMode}
          showChinese={welcomeShowChinese}
          vaultWords={welcomeVaultWords}
          onWelcomePrepChange={onWelcomePrepChange}
          extraPractice={extraPractice}
          book={
            prepCover
              ? {
                  bookTitle: prepCover.bookTitle,
                  unitLabel: prepCover.unitLabel,
                  lessonLabel: prepCover.lessonLabel,
                  lastStopLabel: prepCover.lastStopLabel,
                  imagePath: prepCover.imagePath,
                  filePath: prepCover.filePath,
                }
              : null
          }
          onOpenBook={() => {
            if (prepCover) onOpenBook?.(prepCover.bookId, prepCover.unitId)
          }}
        />
      </div>
    )
  }

  const wrapHeader: ReactNode = displayName ? (
    <>
      <p className="book-launch-welcome__kicker">Great work,</p>
      <p className="book-launch-welcome__name">{displayName}</p>
    </>
  ) : (
    <p className="book-launch-welcome__name book-launch-welcome__name--solo">Great work today</p>
  )

  return (
    <div
      className={cn(
        'relative h-full min-h-0 w-full overflow-hidden',
        hidden && 'hidden',
      )}
    >
      <div
        className={cn(
          'book-overlay-reading-bg absolute inset-0',
          bookOverlayMaterialBgTextureEnabled && 'book-overlay-reading-bg--textured',
        )}
        aria-hidden
      />

      {exitControl}

      <div className="book-launch-stage book-launch-stage--home">
        <header className="book-launch-welcome book-launch-welcome--home" aria-label={wrapAria}>
          {wrapHeader}
        </header>

        {showStreak ? <ClassroomHomeStreakChip count={streakCount} /> : null}

        <div className="book-launch-wrap pointer-events-auto flex flex-col items-center gap-6">
          {showReview && review ? <ClassroomHomeReviewCard review={review} /> : null}
          <button
            type="button"
            className={cn(CLASS_LAUNCH_BTN, 'min-w-[10rem] px-8 py-2.5 text-base')}
            onClick={() => onWrapDone?.()}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
