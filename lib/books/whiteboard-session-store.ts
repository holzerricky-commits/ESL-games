import { createInkSessionStore, type InkSessionStore } from '@/lib/books/ink-session-store'
import type { SelectionMoveClampContext } from '@/lib/books/annotation-scale'
import { INK_SESSION_AUTOSAVE_MS } from '@/lib/books/ink-session-persist-config'
import {
  appendLessonBoardPage,
  applyLessonBoardPagePrimaryLinks,
  deleteLessonBoardPage,
  extendLessonBoardActivePageContentHeight,
  goToAdjacentLessonBoardPage,
  setLessonBoardActivePageContentHeight,
  setLessonBoardActivePageId,
  setLessonBoardPageBookPageHint,
  setLessonBoardPagePrimaryLink,
  setLessonBoardPageTitle,
} from '@/lib/books/lesson-board-session-ops'
import {
  prepareLessonBoardSessionForPersist,
  syncLessonBoardCommandsToActivePage,
} from '@/lib/books/lesson-board-types'
import type { AnnotationCommand } from '@/lib/books/annotation-command-types'
import {
  loadStudentNotebookSession,
  isStudentNotebookSessionKey,
  type StudentNotebookMergeSource,
} from '@/lib/books/student-notebook-merge'
import {
  loadWhiteboardSessionBestMatch,
  saveWhiteboardSessionCheckpoint,
  type WhiteboardSessionStorageAdapter,
} from '@/lib/books/whiteboard-session-storage'
import type { LessonBoardPagePrimaryLink } from '@/lib/books/lesson-board-types'
import type { WhiteboardSessionDocument, WhiteboardSessionKey } from '@/lib/books/whiteboard-session-types'

export type WhiteboardSessionStore = InkSessionStore<WhiteboardSessionDocument> & {
  appendLessonBoardPage: (options?: {
    bookPageHint?: number
    viewportHeightPx?: number
    slotWidthPx?: number
  }) => void
  setActiveLessonBoardPage: (pageId: string) => boolean
  goToAdjacentLessonBoardPage: (delta: -1 | 1) => boolean
  setActiveLessonBoardContentHeightPx: (contentHeightPx: number) => void
  extendActiveLessonBoardRunway: (viewportHeightPx: number) => void
  setLessonBoardPageTitle: (pageId: string, title: string | undefined) => boolean
  setLessonBoardPageBookPageHint: (pageId: string, bookPageHint: number) => boolean
  setLessonBoardPagePrimaryLink: (pageId: string, link: LessonBoardPagePrimaryLink | null) => boolean
  applyLessonBoardPagePrimaryLinks: (linksByPageId: ReadonlyMap<string, LessonBoardPagePrimaryLink>) => boolean
  deleteLessonBoardPage: (pageId: string) => boolean
}

export type CreateWhiteboardSessionStoreOptions = {
  storage?: WhiteboardSessionStorageAdapter
  /** Try each key on load (class session + local fallback). */
  storageKeyCandidates?: readonly string[]
  /** Book/unit boards to copy-merge on first student-notebook load. */
  mergeSources?: readonly StudentNotebookMergeSource[]
  autosaveMs?: number
  now?: () => number
  getSelectionMoveClamp?: () => SelectionMoveClampContext | null
}

function withLessonBoardPageApi(
  store: InkSessionStore<WhiteboardSessionDocument>,
): WhiteboardSessionStore {
  const applyDoc = (next: WhiteboardSessionDocument) => {
    store.replaceDoc(prepareLessonBoardSessionForPersist(next))
  }

  const syncRootCommandsToPages = (commands: readonly AnnotationCommand[]) => {
    const doc = store.getState().doc
    applyDoc(syncLessonBoardCommandsToActivePage({ ...doc, commands: [...commands] }))
  }

  /** Pen, eraser, undo, and moves update root `commands` only. Copy them onto the active page before anything else can save that list onto a different page. */
  const syncActivePageIfRevisionChanged = (revisionBefore: number) => {
    const doc = store.getState().doc
    if (doc.meta.revision === revisionBefore) return
    applyDoc(doc)
  }

  return {
    ...store,
    appendCommand: (cmd) => {
      store.appendCommand(cmd)
      applyDoc(store.getState().doc)
    },
    appendPenWithAutoGroup: (cmd, opts) => {
      const revisionBefore = store.getState().doc.meta.revision
      store.appendPenWithAutoGroup(cmd, opts)
      syncActivePageIfRevisionChanged(revisionBefore)
    },
    commitEraserLine: (points, widthScale) => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.commitEraserLine(points, widthScale)
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    clearCommands: () => {
      const revisionBefore = store.getState().doc.meta.revision
      store.clearCommands()
      syncActivePageIfRevisionChanged(revisionBefore)
    },
    deleteSelected: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.deleteSelected()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    moveSelectedBy: (dx, dy) => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.moveSelectedBy(dx, dy)
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    alignSelected: (axis) => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.alignSelected(axis)
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    commitNudgePreview: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.commitNudgePreview()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    pasteFromClipboard: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.pasteFromClipboard()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    duplicateSelected: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.duplicateSelected()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    moveSelectedForward: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.moveSelectedForward()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    moveSelectedBackward: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.moveSelectedBackward()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    toggleGroupSelected: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.toggleGroupSelected()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    removeFromGroupSelected: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.removeFromGroupSelected()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    undo: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.undo()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    redo: () => {
      const revisionBefore = store.getState().doc.meta.revision
      const changed = store.redo()
      if (changed) syncActivePageIfRevisionChanged(revisionBefore)
      return changed
    },
    setCommands: (commands) => {
      store.setCommands(commands)
      applyDoc(store.getState().doc)
    },
    patchCommands: (updater) => {
      store.patchCommands(updater)
      applyDoc(store.getState().doc)
    },
    syncCommands: (commands) => {
      syncRootCommandsToPages(commands)
    },
    appendLessonBoardPage: (opts) => {
      const doc = store.getState().doc
      applyDoc(
        appendLessonBoardPage(doc, {
          viewportHeightPx: opts?.viewportHeightPx,
          slotWidthPx: opts?.slotWidthPx,
          bookPageHint: opts?.bookPageHint,
        }),
      )
    },
    setActiveLessonBoardPage: (pageId) => {
      const next = setLessonBoardActivePageId(store.getState().doc, pageId)
      if (!next) return false
      applyDoc(next)
      return true
    },
    goToAdjacentLessonBoardPage: (delta) => {
      const next = goToAdjacentLessonBoardPage(store.getState().doc, delta)
      if (!next) return false
      applyDoc(next)
      return true
    },
    setActiveLessonBoardContentHeightPx: (contentHeightPx) => {
      applyDoc(setLessonBoardActivePageContentHeight(store.getState().doc, contentHeightPx))
    },
    extendActiveLessonBoardRunway: (viewportHeightPx) => {
      applyDoc(extendLessonBoardActivePageContentHeight(store.getState().doc, viewportHeightPx))
    },
    setLessonBoardPageTitle: (pageId, title) => {
      const next = setLessonBoardPageTitle(store.getState().doc, pageId, title)
      if (!next) return false
      applyDoc(next)
      return true
    },
    setLessonBoardPageBookPageHint: (pageId, bookPageHint) => {
      const next = setLessonBoardPageBookPageHint(store.getState().doc, pageId, bookPageHint)
      if (!next) return false
      applyDoc(next)
      return true
    },
    setLessonBoardPagePrimaryLink: (pageId, link) => {
      const next = setLessonBoardPagePrimaryLink(store.getState().doc, pageId, link)
      if (!next) return false
      applyDoc(next)
      return true
    },
    applyLessonBoardPagePrimaryLinks: (linksByPageId) => {
      const next = applyLessonBoardPagePrimaryLinks(store.getState().doc, linksByPageId)
      if (!next) return false
      applyDoc(next)
      return true
    },
    deleteLessonBoardPage: (pageId) => {
      const next = deleteLessonBoardPage(store.getState().doc, pageId)
      if (!next) return false
      applyDoc(next)
      return true
    },
  }
}

export function createWhiteboardSessionStore(
  key: WhiteboardSessionKey,
  options: CreateWhiteboardSessionStoreOptions = {},
): WhiteboardSessionStore {
  const storage = options.storage
  const candidates = options.storageKeyCandidates ?? [key.storagePageKey]
  const mergeSources = options.mergeSources ?? []
  const store = createInkSessionStore<WhiteboardSessionDocument>({
    loadInitialDoc: () =>
      isStudentNotebookSessionKey(key)
        ? loadStudentNotebookSession(key.studentId, mergeSources, storage)
        : loadWhiteboardSessionBestMatch(key, candidates, storage),
    saveCheckpoint: (doc) =>
      saveWhiteboardSessionCheckpoint(prepareLessonBoardSessionForPersist(doc), storage),
    autosaveMs: options.autosaveMs ?? INK_SESSION_AUTOSAVE_MS,
    persistEnabled: true,
    now: options.now,
    getSelectionMoveClamp: options.getSelectionMoveClamp,
  })
  return withLessonBoardPageApi(store)
}
