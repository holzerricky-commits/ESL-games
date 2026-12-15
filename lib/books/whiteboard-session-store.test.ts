import { describe, expect, it } from 'vitest'
import { createWhiteboardSessionStore } from '@/lib/books/whiteboard-session-store'
import {
  createMemoryWhiteboardSessionStorage,
  loadWhiteboardSession,
} from '@/lib/books/whiteboard-session-storage'
import type { WhiteboardSessionKey } from '@/lib/books/whiteboard-session-types'

const key: WhiteboardSessionKey = {
  studentId: 's1',
  bookId: 'b1',
  unitId: 'u1',
  storagePageKey: 'wb:session:local:b1:u1',
}

function penStroke(id: string, y: number) {
  return {
    kind: 'stroke' as const,
    id,
    tool: 'pen' as const,
    points: [
      [0.1, y],
      [0.3, y],
    ] as [number, number][],
  }
}

describe('whiteboard session page ink', () => {
  it('keeps pen marks on the page they were drawn on after leaving and reopening', () => {
    const storage = createMemoryWhiteboardSessionStorage()
    const store = createWhiteboardSessionStore(key, { storage, autosaveMs: 60_000 })
    const page1Id = store.getState().doc.activePageId

    store.appendPenWithAutoGroup(penStroke('page-1-mark', 0.2), {
      penAutoGroupConnected: false,
      widthPx: 400,
      heightPx: 800,
    })
    expect(store.getState().doc.pages[0]?.commands.map((c) => c.id)).toEqual(['page-1-mark'])

    store.appendLessonBoardPage({ viewportHeightPx: 400, slotWidthPx: 320 })
    const page2Id = store.getState().doc.activePageId
    expect(page2Id).not.toBe(page1Id)
    expect(store.getState().doc.commands).toHaveLength(0)
    expect(store.getState().doc.pages[0]?.commands.map((c) => c.id)).toEqual(['page-1-mark'])

    store.appendPenWithAutoGroup(penStroke('page-2-mark', 0.7), {
      penAutoGroupConnected: false,
      widthPx: 400,
      heightPx: 800,
    })
    expect(store.getState().doc.pages.find((p) => p.id === page2Id)?.commands.map((c) => c.id)).toEqual([
      'page-2-mark',
    ])

    expect(store.goToAdjacentLessonBoardPage(-1)).toBe(true)
    const onFirst = store.getState().doc
    expect(onFirst.activePageId).toBe(page1Id)
    expect(onFirst.commands.map((c) => c.id)).toEqual(['page-1-mark'])
    expect(onFirst.pages.find((p) => p.id === page2Id)?.commands.map((c) => c.id)).toEqual(['page-2-mark'])

    store.checkpointNow()
    store.destroy()

    const reloaded = loadWhiteboardSession(key, storage)
    expect(reloaded.pages.find((p) => p.id === page1Id)?.commands.map((c) => c.id)).toEqual(['page-1-mark'])
    expect(reloaded.pages.find((p) => p.id === page2Id)?.commands.map((c) => c.id)).toEqual(['page-2-mark'])
    expect(reloaded.activePageId).toBe(page1Id)
    expect(reloaded.commands.map((c) => c.id)).toEqual(['page-1-mark'])
  })

  it('undo removes a pen mark from the page record, not only the live list', () => {
    const storage = createMemoryWhiteboardSessionStorage()
    const store = createWhiteboardSessionStore(key, { storage, autosaveMs: 60_000 })
    store.appendPenWithAutoGroup(penStroke('mark', 0.4), {
      penAutoGroupConnected: false,
      widthPx: 400,
      heightPx: 800,
    })
    expect(store.undo()).toBe(true)
    expect(store.getState().doc.commands).toHaveLength(0)
    expect(store.getState().doc.pages[0]?.commands).toHaveLength(0)
    store.destroy()
  })
})
