import type { BookFocusZoomPhase } from '@/lib/books/focus-zoom-types'

export type PinchZoomShortcut = 'fit' | 'in' | 'out'

/**
 * Plain-key zoom shortcuts on the open book: `0` fit, `+`/`=` zoom in, `-`/`_` zoom out.
 * Alt is reserved for stamp shortcuts (Alt+1–5); Ctrl/Cmd stay with the browser.
 */
export function resolveBookZoomShortcut(e: {
  key: string
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}): PinchZoomShortcut | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null
  if (e.key === '0') return 'fit'
  if (e.key === '+' || e.key === '=') return 'in'
  if (e.key === '-' || e.key === '_') return 'out'
  return null
}

/** Elements where a double-click means something else (edit text, press a button, select ink…). */
export const BOOK_DOUBLE_CLICK_RESET_IGNORE_SELECTOR =
  'button, a, input, textarea, select, [contenteditable="true"], [data-annotation-id], [data-book-overlay-modal]'

/** Double-click on the empty page while zoomed in returns to fit. */
export function shouldResetZoomOnDoubleClick(args: {
  /** Only true in non-drawing (select) mode. */
  enabled: boolean
  zoomActive: boolean
  focusPhase: BookFocusZoomPhase
  inPageArea: boolean
  onLessonBoard: boolean
  onInteractiveElement: boolean
}): boolean {
  return (
    args.enabled &&
    args.zoomActive &&
    args.focusPhase === 'off' &&
    args.inPageArea &&
    !args.onLessonBoard &&
    !args.onInteractiveElement
  )
}
