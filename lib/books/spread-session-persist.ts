import { setAnnotationsForPage } from '@/lib/books/annotation-storage'
import { isInkSessionPageFlushEnabled } from '@/lib/books/ink-session-flush-gate'
import { projectSpreadSessionToOwnerPages } from '@/lib/books/spread-session-commit'
import { saveSpreadSessionCheckpoint, type SpreadSessionStorageAdapter } from '@/lib/books/spread-session-storage'
import type { SpreadSessionDocument, SpreadSessionKey } from '@/lib/books/spread-session-types'
import { spreadInkLayoutIsMeasured, type SpreadInkLayout } from '@/lib/books/spread-stroke-split'

export type FlushSpreadSessionToPagesParams = {
  doc: SpreadSessionDocument
  key: Pick<SpreadSessionKey, 'leftPage' | 'rightPage'>
  layout: SpreadInkLayout
  studentId: string
  bookId: string
  unitId: string
  /**
   * False until disk (or browser fallback) annotations are the source of truth.
   * An empty pre-hydrate session must not replace stored page marks.
   */
  storageReady?: boolean
}

/** Last-page spread uses the same page index for left and right session key slots. */
export function isLastPageSpreadKey(key: Pick<SpreadSessionKey, 'leftPage' | 'rightPage'>): boolean {
  return key.rightPage === key.leftPage
}

/** Tier B: persist spread-normalized commands to `bookSpreadSessionV1` immediately. */
export function checkpointSpreadSessionDocument(
  doc: SpreadSessionDocument,
  storage?: SpreadSessionStorageAdapter,
): void {
  saveSpreadSessionCheckpoint(doc, storage)
}

/**
 * Tier C: project spread commands onto left/right per-page annotation storage
 * (for legacy readers / export — not on every stroke).
 */
export function flushSpreadSessionDocumentToPageStorage({
  doc,
  key,
  layout,
  studentId,
  bookId,
  unitId,
  storageReady = true,
}: FlushSpreadSessionToPagesParams): void {
  if (!storageReady) return
  if (!isInkSessionPageFlushEnabled()) return
  // A 0×0 layout maps every point to the origin and makes the right page look empty.
  if (!spreadInkLayoutIsMeasured(layout)) return
  const pages = { leftPage: key.leftPage, rightPage: key.rightPage }
  const lastPageOnly = isLastPageSpreadKey(pages)

  // A fresh empty session (revision 0) has not loaded yet — do not wipe stored pages.
  // A saved clear (revision > 0, no commands) must remove the page backup so it cannot
  // come back on the next open.
  if (doc.commands.length === 0) {
    if (doc.meta.revision <= 0) return
    setAnnotationsForPage(studentId, bookId, unitId, pages.leftPage, [], 'pdf')
    if (!lastPageOnly) {
      setAnnotationsForPage(studentId, bookId, unitId, pages.rightPage, [], 'pdf')
    }
    return
  }

  const projected = projectSpreadSessionToOwnerPages(doc.commands, layout)
  // Layout is measured and this session has commands, so an empty side is real.
  setAnnotationsForPage(studentId, bookId, unitId, pages.leftPage, projected.left, 'pdf')
  if (!lastPageOnly) {
    setAnnotationsForPage(studentId, bookId, unitId, pages.rightPage, projected.right, 'pdf')
  }
}
