'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
import { BookOpen, ImageIcon, Languages, ListChecks, Presentation, Settings, Smartphone, SquareDashedMousePointer, Vault, Volume2, Wrench, X } from 'lucide-react'
import { BookOverlayPageListButton } from '@/components/students/fullscreen-book-overlay/sections/BookOverlayPageListButton'
import {
  FloatingSideToolbarButton,
  FloatingSideToolbarDivider,
  FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE,
  FLOATING_SIDE_TOOLBAR_ICON,
} from '@/components/students/fullscreen-book-overlay/FloatingSideToolbar'
import { BOOK_OVERLAY_SHORTCUT_LABELS as SC } from '@/lib/books/book-overlay-keyboard-shortcuts'
import { bookPageNavigationChromeEnabled } from '@/lib/books/feature-flags'
import {
  getVaultDrag,
  LESSON_VAULT_DROP_ATTR,
  LESSON_VAULT_RAIL_ATTR,
  subscribeVaultDrag,
} from '@/lib/lesson-vault/vault-drag'
import { cn } from '@/lib/utils'

interface BookWorkspaceLeftBarProps {
  hasResolvedUnit: boolean
  numPages: number | null
  suppressChrome: boolean
  isPageListOpen: boolean
  onTogglePageList: () => void
  isWhiteboardOpen: boolean
  isWhiteboardSessionOpen: boolean
  isWhiteboardMinimized: boolean
  notebookFocus?: boolean
  onWhiteboardClick: () => void
  translateDockOpen: boolean
  onTranslateDockToggle: () => void
  /** Picture search for the lesson board (class-tool drawer). */
  picturesDockOpen?: boolean
  onPicturesDockToggle?: () => void
  onOpenCoachDialog: () => void
  onClose: () => void
  /** Lesson settings drawer (praise style, etc.). */
  lessonSettingsOpen?: boolean
  onLessonSettingsToggle?: () => void
  /** In-class toolbox menu / floating mini-app panel. */
  toolboxOpen?: boolean
  onToolboxToggle?: () => void
  /** When set, shows a Vocabulary launcher on this spread. */
  hasInteractiveVocab?: boolean
  interactiveVocabOpen?: boolean
  onInteractiveVocabToggle?: () => void
  /** When set, shows Reading checks launcher for an approved story pack. */
  hasReadingChecks?: boolean
  readingChecksOpen?: boolean
  onReadingChecksToggle?: () => void
  /** Book listening playlist (when tracks are attached). */
  hasBookAudio?: boolean
  bookAudioOpen?: boolean
  bookAudioPlaying?: boolean
  onBookAudioToggle?: () => void
  /** Workbook exercise boxes on the page. */
  bookExercisesOpen?: boolean
  onBookExercisesToggle?: () => void
  /** Lesson vault drawer; count is for the lesson of the page on screen. */
  vaultOpen?: boolean
  vaultCount?: number
  onVaultToggle?: () => void
}

function RailIconStack({ children }: { children: ReactNode }) {
  return <div className="flex w-full flex-col items-center gap-0.5 px-0 py-1">{children}</div>
}

const VAULT_TARGET_ATTRS = { [LESSON_VAULT_RAIL_ATTR]: '', [LESSON_VAULT_DROP_ATTR]: '' }

function VaultRailButton({
  vaultOpen,
  vaultCount,
  onVaultToggle,
}: {
  vaultOpen: boolean
  vaultCount: number
  onVaultToggle: () => void
}) {
  const drag = useSyncExternalStore(subscribeVaultDrag, getVaultDrag, () => null)
  return (
    <FloatingSideToolbarButton
      {...VAULT_TARGET_ATTRS}
      className={cn(
        vaultOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE,
        'transition-[box-shadow,scale] duration-150 motion-reduce:transition-none',
        drag && !drag.overVault && 'ring-2 ring-sky-400/50',
        drag?.overVault && 'scale-110 ring-2 ring-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.6)]',
      )}
      aria-label={vaultOpen ? 'Close vault' : `Open vault (${vaultCount} words)`}
      aria-pressed={vaultOpen}
      title="Vault — words saved for this lesson. Drag a word here to save it."
      onClick={onVaultToggle}
    >
      <Vault className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
      {vaultCount > 0 ? (
        <span
          key={vaultCount}
          className="pointer-events-none absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-semibold leading-none text-white animate-in zoom-in-50 duration-300 motion-reduce:animate-none"
        >
          {vaultCount}
        </span>
      ) : null}
    </FloatingSideToolbarButton>
  )
}

/** Full-height dark left strip — no scroll; navigation top, assist tools bottom. */
export function BookWorkspaceLeftBar({
  hasResolvedUnit,
  numPages,
  suppressChrome,
  isPageListOpen,
  onTogglePageList,
  isWhiteboardOpen,
  isWhiteboardSessionOpen: _isWhiteboardSessionOpen,
  isWhiteboardMinimized,
  notebookFocus = false,
  onWhiteboardClick,
  translateDockOpen,
  onTranslateDockToggle,
  picturesDockOpen = false,
  onPicturesDockToggle,
  onOpenCoachDialog,
  onClose,
  lessonSettingsOpen = false,
  onLessonSettingsToggle,
  toolboxOpen = false,
  onToolboxToggle,
  hasInteractiveVocab = false,
  interactiveVocabOpen = false,
  onInteractiveVocabToggle,
  hasReadingChecks = false,
  readingChecksOpen = false,
  onReadingChecksToggle,
  hasBookAudio = false,
  bookAudioOpen = false,
  bookAudioPlaying = false,
  onBookAudioToggle,
  bookExercisesOpen = false,
  onBookExercisesToggle,
  vaultOpen = false,
  vaultCount = 0,
  onVaultToggle,
}: BookWorkspaceLeftBarProps) {
  if (!bookPageNavigationChromeEnabled) return null
  if (!hasResolvedUnit || numPages == null) return null

  return (
    <div
      className={cn(
        'book-workspace-left-bar floating-side-toolbar floating-side-toolbar--full-height pointer-events-auto fixed inset-y-0 left-0 z-[55] flex flex-col items-center justify-between overflow-hidden py-2',
        suppressChrome && 'pointer-events-none invisible opacity-0',
      )}
      role="toolbar"
      aria-label="Workspace tools"
    >
      <RailIconStack>
        <FloatingSideToolbarButton
          aria-label="Close book overlay"
          title={`Close book (${SC.closePanelOrBook})`}
          onClick={onClose}
        >
          <X className={FLOATING_SIDE_TOOLBAR_ICON} strokeWidth={2} aria-hidden />
        </FloatingSideToolbarButton>
        <FloatingSideToolbarDivider />
        <BookOverlayPageListButton
          numPages={numPages}
          isPageListOpen={isPageListOpen}
          onToggle={onTogglePageList}
        />
        <FloatingSideToolbarDivider />
        <FloatingSideToolbarButton
          className={cn(
            isWhiteboardOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE,
            isWhiteboardMinimized && 'floating-side-toolbar__btn--active opacity-90',
          )}
          aria-label={!isWhiteboardOpen || notebookFocus ? 'Pin notebook' : 'Hide notebook'}
          aria-pressed={isWhiteboardOpen}
          title={
            !isWhiteboardOpen || notebookFocus
              ? `Pin notebook (${SC.whiteboard})`
              : `Hide notebook (${SC.whiteboard})`
          }
          onClick={onWhiteboardClick}
        >
          <Presentation className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
        </FloatingSideToolbarButton>
        {hasInteractiveVocab && onInteractiveVocabToggle ? (
          <FloatingSideToolbarButton
            className={cn(interactiveVocabOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE)}
            aria-label={interactiveVocabOpen ? 'Close vocabulary' : 'Open vocabulary'}
            aria-pressed={interactiveVocabOpen}
            title="Vocabulary for this spread"
            onClick={onInteractiveVocabToggle}
          >
            <BookOpen className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
          </FloatingSideToolbarButton>
        ) : null}
        {hasReadingChecks && onReadingChecksToggle ? (
          <FloatingSideToolbarButton
            className={cn(readingChecksOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE)}
            aria-label={readingChecksOpen ? 'Close reading checks' : 'Open reading checks'}
            aria-pressed={readingChecksOpen}
            title="Reading checks for this story"
            onClick={onReadingChecksToggle}
          >
            <ListChecks className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
          </FloatingSideToolbarButton>
        ) : null}
        {onVaultToggle ? (
          <VaultRailButton vaultOpen={vaultOpen} vaultCount={vaultCount} onVaultToggle={onVaultToggle} />
        ) : null}
      </RailIconStack>

      <RailIconStack>
        {onToolboxToggle ? (
          <FloatingSideToolbarButton
            className={cn(toolboxOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE)}
            aria-label={toolboxOpen ? 'Close toolbox' : 'Open toolbox'}
            aria-pressed={toolboxOpen}
            title="Toolbox"
            onClick={onToolboxToggle}
            data-class-toolbox-anchor
          >
            <Wrench className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
          </FloatingSideToolbarButton>
        ) : null}
        {hasBookAudio && onBookAudioToggle ? (
          <FloatingSideToolbarButton
            className={cn(
              (bookAudioOpen || bookAudioPlaying) && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE,
            )}
            aria-label={bookAudioOpen ? 'Close listening playlist' : 'Open listening playlist'}
            aria-pressed={bookAudioOpen}
            title="Listening tracks"
            onClick={onBookAudioToggle}
          >
            <Volume2 className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
          </FloatingSideToolbarButton>
        ) : null}
        {onBookExercisesToggle ? (
          <FloatingSideToolbarButton
            className={cn(bookExercisesOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE)}
            aria-label={bookExercisesOpen ? 'Close exercises' : 'Open exercises'}
            aria-pressed={bookExercisesOpen}
            title="Exercises"
            onClick={onBookExercisesToggle}
          >
            <SquareDashedMousePointer className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
          </FloatingSideToolbarButton>
        ) : null}
        {onPicturesDockToggle ? (
          <FloatingSideToolbarButton
            className={cn(picturesDockOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE)}
            aria-label={picturesDockOpen ? 'Close pictures' : 'Open pictures'}
            aria-pressed={picturesDockOpen}
            title="Find pictures for the book or lesson board"
            onClick={onPicturesDockToggle}
            data-book-pictures-anchor
          >
            <ImageIcon className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
          </FloatingSideToolbarButton>
        ) : null}
        <FloatingSideToolbarButton
          className={cn(translateDockOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE)}
          aria-label={translateDockOpen ? 'Close translate' : 'Open translate'}
          aria-pressed={translateDockOpen}
          title={`Translate to Chinese (${SC.translate})`}
          onPointerDown={(e) => {
            // Keep focus free for the Translate search field on open (mouse + pen/touch).
            if (!translateDockOpen) e.preventDefault()
          }}
          onClick={onTranslateDockToggle}
          data-book-translate-anchor
        >
          <Languages className={FLOATING_SIDE_TOOLBAR_ICON} />
        </FloatingSideToolbarButton>
        <FloatingSideToolbarButton
          aria-label="Open teacher coach on phone"
          title="Coach on phone (same Wi‑Fi)"
          onClick={onOpenCoachDialog}
        >
          <Smartphone className={FLOATING_SIDE_TOOLBAR_ICON} />
        </FloatingSideToolbarButton>
        {onLessonSettingsToggle ? (
          <FloatingSideToolbarButton
            className={cn(lessonSettingsOpen && FLOATING_SIDE_TOOLBAR_BUTTON_ACTIVE)}
            aria-label={lessonSettingsOpen ? 'Close lesson settings' : 'Open lesson settings'}
            aria-pressed={lessonSettingsOpen}
            title="Lesson settings"
            onClick={onLessonSettingsToggle}
          >
            <Settings className={FLOATING_SIDE_TOOLBAR_ICON} aria-hidden />
          </FloatingSideToolbarButton>
        ) : null}
      </RailIconStack>
    </div>
  )
}
