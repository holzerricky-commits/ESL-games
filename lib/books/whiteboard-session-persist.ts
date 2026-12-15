import {
  getAnnotationsForStorageKey,
  setAnnotationsForStorageKey,
} from '@/lib/books/annotation-storage'
import type { AnnotationCommand } from '@/lib/books/annotation-command-types'
import { isInkSessionPageFlushEnabled } from '@/lib/books/ink-session-flush-gate'
import {
  hydrateWhiteboardSessionFromLegacyStorage,
  legacyStorageCommandsWithoutDelegatedInk,
} from '@/lib/books/whiteboard-session-hydrate'
import {
  saveWhiteboardSessionCheckpoint,
  type WhiteboardSessionStorageAdapter,
} from '@/lib/books/whiteboard-session-storage'
import {
  syncLessonBoardActivePageToCommands,
  syncLessonBoardCommandsToActivePage,
} from '@/lib/books/lesson-board-types'
import type { WhiteboardSessionDocument } from '@/lib/books/whiteboard-session-types'

export type FlushWhiteboardSessionToLegacyParams = {
  doc: WhiteboardSessionDocument
  studentId: string
  bookId: string
  unitId: string
  storagePageKey: string
}

/** Tier B: persist whiteboard session doc to `bookWhiteboardInkSessionV1`. */
export function checkpointWhiteboardSessionDocument(
  doc: WhiteboardSessionDocument,
  storage?: WhiteboardSessionStorageAdapter,
): void {
  saveWhiteboardSessionCheckpoint(doc, storage)
}

/**
 * Tier C: project session commands (canvas + text/sticky/image) into legacy whiteboard storage.
 * Canonical truth stays in `bookWhiteboardInkSessionV1`; this merge is for readers/export.
 */
export function flushWhiteboardSessionDocumentToLegacyStorage({
  doc,
  studentId,
  bookId,
  unitId,
  storagePageKey,
}: FlushWhiteboardSessionToLegacyParams): void {
  if (!isInkSessionPageFlushEnabled()) return
  const key = storagePageKey.trim()
  if (!key) return
  const existing = getAnnotationsForStorageKey(studentId, bookId, unitId, key)
  const withoutDelegatedInk = legacyStorageCommandsWithoutDelegatedInk(existing)
  const merged = mergeWhiteboardLegacyWithSession(withoutDelegatedInk, doc.commands)
  setAnnotationsForStorageKey(studentId, bookId, unitId, key, merged)
}

export function mergeWhiteboardLegacyWithSession(
  pageLayerCommands: readonly AnnotationCommand[],
  sessionCommands: readonly AnnotationCommand[],
): AnnotationCommand[] {
  if (sessionCommands.length === 0) return [...pageLayerCommands]
  return [...pageLayerCommands, ...sessionCommands]
}

export function resolveWhiteboardSessionCommandsOnMount(
  sessionCommands: readonly AnnotationCommand[],
  legacyCommands: readonly AnnotationCommand[],
): AnnotationCommand[] {
  const fromLegacy = hydrateWhiteboardSessionFromLegacyStorage(legacyCommands)
  if (sessionCommands.length === 0) return fromLegacy
  if (fromLegacy.length === 0) return [...sessionCommands]
  const byId = new Map<string, AnnotationCommand>()
  for (const cmd of fromLegacy) byId.set(cmd.id, cmd)
  for (const cmd of sessionCommands) byId.set(cmd.id, cmd)
  return [...byId.values()]
}

/**
 * Recover ink that exists only in the shared legacy key.
 * That key is one list for the whole notebook (the last flush), not one list per page.
 * Never pour it onto a page that already has marks, and never re-add strokes that
 * already live on any page — that stacked a later page onto the previous one.
 */
export function mergeLegacyInkIntoLessonBoardSession(
  doc: WhiteboardSessionDocument,
  legacyCommands: readonly AnnotationCommand[],
): WhiteboardSessionDocument {
  const synced = syncLessonBoardActivePageToCommands(doc)
  const fromLegacy = hydrateWhiteboardSessionFromLegacyStorage(legacyCommands)
  if (fromLegacy.length === 0) return synced
  if (synced.commands.length > 0) return synced

  const knownIds = new Set<string>()
  for (const page of synced.pages) {
    for (const cmd of page.commands) knownIds.add(cmd.id)
  }
  for (const cmd of synced.commands) knownIds.add(cmd.id)
  const novel = fromLegacy.filter((cmd) => !knownIds.has(cmd.id))
  if (novel.length === 0) return synced

  return syncLessonBoardCommandsToActivePage({ ...synced, commands: novel })
}

export function lessonBoardSessionInkChanged(
  before: WhiteboardSessionDocument,
  after: WhiteboardSessionDocument,
): boolean {
  if (before.pages.length !== after.pages.length) return true
  if (before.activePageId !== after.activePageId) return true
  if (before.commands.length !== after.commands.length) return true
  for (let i = 0; i < before.pages.length; i++) {
    if ((before.pages[i]?.commands.length ?? 0) !== (after.pages[i]?.commands.length ?? 0)) {
      return true
    }
  }
  return false
}
