'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BookOpen, Camera, Image, ImagePlus, Loader2, Play, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { StudentAvatarDialog } from '@/components/students/student-avatar-dialog'
import { StudentCoverDialog } from '@/components/students/student-cover-dialog'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import type { StudentPhotoKind } from '@/lib/students/student-photo-spec'
import { ensureStudentRecordsHydrated } from '@/lib/local-data/student-records-client'
import type { BookLibraryPayload } from '@/lib/books/types'
import {
  canOpenClassPrep,
  classEntryActionLabel,
  resolveClassEntryAction,
} from '@/lib/students/class-schedule-lifecycle'
import { clearMapBookOverlayOpenSession } from '@/lib/students/map-book-overlay-session'
import {
  buildPrepareLessonMapHref,
  buildStudentMapReaderHref,
  getStudentDefaultBookUnitForReader,
  startStudentClassSession,
} from '@/lib/students/selectors'
import type { StudentClassSessionView, StudentProfileView } from '@/lib/students/types'
import { cn } from '@/lib/utils'

interface StudentHomeHeaderProps {
  student: StudentProfileView
  bookLibrary?: BookLibraryPayload | null
  sections?: React.ReactNode
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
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

/**
 * One control for cover/avatar photos.
 * - Only upload available → click photo or camera opens the file picker.
 * - Upload + remove/reset → click photo or camera opens the same menu (no duplicate upload path).
 */
function StudentPhotoControl({
  kind,
  canRemove,
  busy,
  hoverLabel,
  ariaLabel,
  surfaceClassName,
  chipClassName,
  /** Cover: reveal corner chip only. Avatar: dim + center label. */
  hoverCue = 'dim-label',
  /** When false, only the surface opens the picker (overlay can own the chip). */
  showCornerChip = true,
  onUpload,
  onRemove,
  children,
}: {
  kind: StudentPhotoKind
  canRemove: boolean
  busy: boolean
  hoverLabel: string
  ariaLabel: string
  surfaceClassName: string
  chipClassName: string
  hoverCue?: 'dim-label' | 'reveal-chip'
  showCornerChip?: boolean
  onUpload: () => void
  onRemove: () => void
  children: React.ReactNode
}) {
  const uploadLabel = kind === 'avatar' ? 'Upload photo' : 'Upload cover'
  const removeLabel = kind === 'avatar' ? 'Reset to generated face' : 'Remove cover'
  const revealChipOnHover = hoverCue === 'reveal-chip'

  const surfaceInner = (
    <>
      {children}
      {hoverCue === 'dim-label' ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-opacity duration-200 group-hover:bg-black/25 group-hover:opacity-100">
          <span className="rounded-full bg-background/90 px-3 py-1 text-xs font-medium text-foreground shadow-sm">
            {hoverLabel}
          </span>
        </div>
      ) : null}
      {busy ? (
        <div className="absolute inset-0 flex items-center justify-center bg-background/50">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden />
        </div>
      ) : null}
    </>
  )

  const cameraIcon = busy ? (
    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
  ) : kind === 'cover' ? (
    <ImagePlus className="h-3.5 w-3.5" aria-hidden />
  ) : (
    <Camera className="h-3.5 w-3.5" aria-hidden />
  )

  const chipClasses = cn(
    'h-8 w-8 rounded-full border border-[var(--border)] bg-background/95 shadow-sm transition-opacity duration-200',
    revealChipOnHover
      ? 'opacity-0 group-hover/photo:opacity-100 group-focus-within/photo:opacity-100'
      : null,
    busy && revealChipOnHover ? 'opacity-100' : null,
    chipClassName,
  )

  if (!canRemove) {
    return (
      <div className="group/photo relative">
        <button
          type="button"
          className={cn('group', surfaceClassName)}
          disabled={busy}
          aria-label={ariaLabel}
          onClick={onUpload}
        >
          {surfaceInner}
        </button>
        {showCornerChip ? (
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            className={chipClasses}
            disabled={busy}
            aria-label={ariaLabel}
            onClick={onUpload}
          >
            {cameraIcon}
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <DropdownMenu>
      <div className="group/photo relative">
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn('group', surfaceClassName)}
            disabled={busy}
            aria-label={ariaLabel}
          >
            {surfaceInner}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            className={chipClasses}
            disabled={busy}
            aria-label={ariaLabel}
          >
            {cameraIcon}
          </Button>
        </DropdownMenuTrigger>
      </div>
      <DropdownMenuContent align="end" className="min-w-[11rem]">
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            onUpload()
          }}
        >
          <ImagePlus className="h-4 w-4" aria-hidden />
          {uploadLabel}
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onSelect={(event) => {
            event.preventDefault()
            onRemove()
          }}
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          {removeLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function StudentHomeHeader({ student, bookLibrary = null, sections }: StudentHomeHeaderProps) {
  const router = useRouter()
  const [imageFailed, setImageFailed] = useState(false)
  const [coverFailed, setCoverFailed] = useState(false)
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false)
  const [coverDialogOpen, setCoverDialogOpen] = useState(false)
  const [startBusy, setStartBusy] = useState(false)

  const avatarSrc = resolveStudentAvatarUrl(student.id, student.avatarUrl)
  const coverSrc = student.coverPhotoUrl?.trim() || ''
  const showCoverImage = Boolean(coverSrc) && !coverFailed

  useEffect(() => {
    setImageFailed(false)
  }, [avatarSrc])

  useEffect(() => {
    setCoverFailed(false)
  }, [coverSrc])

  const spotlight = useMemo(() => resolveSpotlightSession(student), [student])
  const defaultBook = useMemo(
    () => getStudentDefaultBookUnitForReader(student.id, bookLibrary),
    [student.id, bookLibrary],
  )
  const launchableAssignedBookCount = useMemo(() => {
    if (!bookLibrary?.books?.length) return 0
    const booksById = new Map(bookLibrary.books.map((book) => [book.id, book]))
    let count = 0
    for (const bookId of student.assignedBookIds ?? []) {
      const book = booksById.get(bookId)
      if (book?.units?.length) count += 1
    }
    return count
  }, [bookLibrary, student.assignedBookIds])
  const nowMs = Date.now()
  const entry = spotlight ? resolveClassEntryAction(spotlight, nowMs) : 'none'
  const canPrep = spotlight != null && canOpenClassPrep(spotlight)
  const rosterPaused = student.isFormer || student.isOnBreak
  const canEnter =
    !rosterPaused &&
    spotlight != null &&
    spotlight.status !== 'completed' &&
    spotlight.status !== 'cancelled' &&
    (entry === 'enter' || entry === 'continue')
  const canOpenBook = defaultBook != null
  const enterLabel = entry === 'continue' || entry === 'enter' ? classEntryActionLabel(entry) : 'Enter'

  function handlePrepClass() {
    if (!spotlight || !canPrep) return
    clearMapBookOverlayOpenSession(student.id)
    router.push(buildPrepareLessonMapHref(student.id, spotlight.id, bookLibrary))
  }

  async function handleEnterClass() {
    if (!spotlight || !canEnter) {
      toast.error('No upcoming class to enter. Book one on the calendar first.')
      return
    }
    setStartBusy(true)
    try {
      await ensureStudentRecordsHydrated()
      if (spotlight.status !== 'in_progress') {
        const started = startStudentClassSession(student.id, spotlight.id)
        if (!started.ok) {
          toast.error(started.error)
          return
        }
      }
      clearMapBookOverlayOpenSession(student.id)
      router.push(buildPrepareLessonMapHref(student.id, spotlight.id, bookLibrary))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not enter class.')
    } finally {
      setStartBusy(false)
    }
  }

  function handleOpenBook() {
    if (launchableAssignedBookCount <= 0 || !defaultBook) {
      toast.error('Assign a book on the Books tab first.')
      return
    }
    clearMapBookOverlayOpenSession(student.id)
    if (launchableAssignedBookCount > 1) {
      router.push(
        buildStudentMapReaderHref({
          studentId: student.id,
          openBook: false,
        }),
      )
      return
    }
    router.push(
      buildStudentMapReaderHref({
        studentId: student.id,
        bookId: defaultBook.bookId,
        unitId: defaultBook.unitId,
        openBook: true,
      }),
    )
  }

  return (
    <div className="mb-0">
      <StudentAvatarDialog
        open={avatarDialogOpen}
        onOpenChange={setAvatarDialogOpen}
        studentId={student.id}
        studentName={student.name}
        avatarUrl={student.avatarUrl}
      />

      <StudentCoverDialog
        open={coverDialogOpen}
        onOpenChange={setCoverDialogOpen}
        studentId={student.id}
        studentName={student.name}
        coverPhotoUrl={student.coverPhotoUrl}
      />

      {/* Full-bleed cover: cancel AppShell main padding. Overlay controls share max-w-7xl with the profile. */}
      <div className="relative -mx-4 -mt-6 sm:-mx-6 lg:-mx-8">
        <StudentPhotoControl
          kind="cover"
          canRemove={false}
          busy={false}
          hoverLabel="Change cover"
          ariaLabel="Change cover photo"
          hoverCue="reveal-chip"
          showCornerChip={false}
          surfaceClassName={cn(
            'relative block h-48 w-full overflow-hidden rounded-none border-0 text-left sm:h-56',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          )}
          chipClassName=""
          onUpload={() => setCoverDialogOpen(true)}
          onRemove={() => undefined}
        >
          {showCoverImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverSrc}
              alt=""
              className="h-full w-full object-cover"
              onError={() => setCoverFailed(true)}
            />
          ) : (
            <div
              className="h-full w-full bg-[linear-gradient(135deg,color-mix(in_oklab,var(--brand-yellow)_42%,var(--surface-2)),color-mix(in_oklab,var(--brand-green)_28%,var(--surface-3)),color-mix(in_oklab,var(--surface-4)_80%,#6b8cff))]"
              aria-hidden
            />
          )}
        </StudentPhotoControl>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 px-4 pt-3 sm:px-6 lg:px-8">
          <div className="pointer-events-auto mx-auto flex max-w-7xl items-center justify-between gap-3">
            <Link
              href="/students"
              className="inline-flex items-center gap-1 rounded-md bg-black/30 px-2 py-1 text-sm text-white/95 backdrop-blur-[2px] transition-colors hover:bg-black/45"
            >
              <ArrowLeft className="h-3.5 w-3.5 opacity-90" aria-hidden />
              Students
            </Link>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              className="h-7 w-7 rounded-md border-0 bg-black/25 text-white/85 shadow-none backdrop-blur-[2px] hover:bg-black/40 hover:text-white"
              aria-label="Change cover photo"
              onClick={() => setCoverDialogOpen(true)}
            >
              <Image className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </div>
        </div>
      </div>

      {/* Only the avatar overlaps the cover; name/meta/actions stay below the cover edge. */}
      <div className="relative z-[1] mx-auto w-full max-w-7xl">
        <div className="flex items-end gap-4 sm:gap-5">
          <div className="-mt-14 shrink-0 sm:-mt-16">
            <StudentPhotoControl
              kind="avatar"
              canRemove={false}
              busy={false}
              hoverLabel="Change photo"
              ariaLabel={`Change photo for ${student.name}`}
              surfaceClassName={cn(
                'relative block h-28 w-28 shrink-0 overflow-hidden rounded-full border-4 border-background bg-muted shadow-md sm:h-[8.5rem] sm:w-[8.5rem]',
                'ring-1 ring-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
              chipClassName="absolute bottom-1 right-1 z-10 h-7 w-7 border-0 bg-background/80 shadow-none"
              onUpload={() => setAvatarDialogOpen(true)}
              onRemove={() => undefined}
            >
              {!imageFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarSrc}
                  alt=""
                  className="h-full w-full object-cover transition-[filter] duration-200 group-hover:brightness-75"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center bg-muted text-2xl font-semibold text-muted-foreground sm:text-3xl"
                  aria-hidden
                >
                  {initialsFromName(student.name)}
                </div>
              )}
            </StudentPhotoControl>
          </div>

          <div className="min-w-0 flex-1 pb-1 pt-2 sm:pb-5 sm:pt-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="text-2xl font-semibold leading-none tracking-tight text-foreground sm:text-3xl">
                {student.name}
              </h1>
              {student.isFormer ? (
                <span className="rounded-full border border-[var(--line)] bg-[var(--surface-3)] px-2.5 py-0.5 text-[12px] font-medium tracking-tight text-muted-foreground">
                  Former
                </span>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                {canPrep && !rosterPaused ? (
                  <Button type="button" variant="outline" size="sm" onClick={handlePrepClass}>
                    Prepare
                  </Button>
                ) : null}
                {canEnter ? (
                  <Button
                    type="button"
                    size="sm"
                    className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                    disabled={startBusy}
                    onClick={() => void handleEnterClass()}
                    title={enterLabel}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden />
                    {startBusy ? '…' : enterLabel}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  disabled={!canOpenBook}
                  onClick={handleOpenBook}
                  title={
                    canOpenBook
                      ? launchableAssignedBookCount > 1
                        ? 'Choose a book to open'
                        : 'Open book at last stop'
                      : 'Assign a book on the Books tab first'
                  }
                  aria-label={
                    canOpenBook
                      ? launchableAssignedBookCount > 1
                        ? 'Choose which book to open'
                        : 'Open book at last stop'
                      : 'Open book unavailable — assign a book first'
                  }
                >
                  <BookOpen className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {sections ? <div className="mt-10">{sections}</div> : null}
      </div>
    </div>
  )
}
