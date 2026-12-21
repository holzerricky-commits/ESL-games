import { describe, expect, it } from 'vitest'
import {
  applyContentProgressCommand,
  CONTENT_PROGRESS_ERRORS,
  contentProgressPartKey,
  emptyContentProgressStore,
  parseContentProgressDocument,
  type ContentProgressPartRef,
  type ContentProgressStore,
} from '@/lib/students/content-progress'

const NOW = '2026-12-15T20:00:00.000Z'
const LATER = '2026-12-15T20:05:00.000Z'

const STORY: ContentProgressPartRef = {
  bookId: 'wonders',
  unitId: 'u3',
  lessonId: 'lesson-1',
  partId: 'part-story',
}

const SYNONYMS: ContentProgressPartRef = {
  ...STORY,
  partId: 'part-synonyms',
}

function confirm(part: ContentProgressPartRef, overrides: Record<string, unknown> = {}) {
  return {
    action: 'confirm',
    confirmed: true,
    studentId: 'stu_a',
    part,
    status: 'completed',
    source: 'end_class',
    confirmedInSessionId: 'session-14',
    ...overrides,
  }
}

function apply(store: ContentProgressStore, body: unknown, now = NOW) {
  return applyContentProgressCommand(store, body, { now })
}

describe('content progress part identity', () => {
  it('builds a stable key from book, unit, lesson, and part', () => {
    expect(contentProgressPartKey(STORY)).toBe('wonders::u3::lesson-1::part-story')
    expect(contentProgressPartKey(STORY)).toBe(contentProgressPartKey({ ...STORY }))
    expect(contentProgressPartKey(SYNONYMS)).not.toBe(contentProgressPartKey(STORY))
  })

  it('treats ids as case-sensitive', () => {
    const lower = apply(emptyContentProgressStore(), confirm(STORY))
    const upper = apply(
      emptyContentProgressStore(),
      confirm({ ...STORY, bookId: 'Wonders' }),
    )
    expect(lower.ok && upper.ok).toBe(true)
    if (!lower.ok || !upper.ok) return
    expect(lower.partKey).not.toBe(upper.partKey)
  })

  it('requires all four curriculum ids and rejects a key separator inside an id', () => {
    const missingLesson = apply(emptyContentProgressStore(), confirm({ ...STORY, lessonId: '' }))
    const splitId = apply(emptyContentProgressStore(), confirm({ ...STORY, partId: 'a::b' }))
    expect(missingLesson).toMatchObject({ ok: false, error: CONTENT_PROGRESS_ERRORS.partRef })
    expect(splitId).toMatchObject({ ok: false, error: CONTENT_PROGRESS_ERRORS.partRef })
  })
})

describe('content progress confirmation', () => {
  it('stores one teacher-confirmed record and ignores page fields on the part', () => {
    const before = emptyContentProgressStore()
    const result = apply(
      before,
      confirm({ ...STORY, pdfPageStart: 12 } as ContentProgressPartRef),
    )
    expect(before).toEqual(emptyContentProgressStore())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.record).toEqual({
      status: 'completed',
      updatedAt: NOW,
      source: 'end_class',
      confirmedInSessionId: 'session-14',
      part: STORY,
    })
    expect(result.record).not.toHaveProperty('page')
    expect(result.store.byStudent.stu_a?.parts[result.partKey]).toBe(result.record)
  })

  it('keeps in_progress distinct from completed', () => {
    const result = apply(emptyContentProgressStore(), confirm(STORY, { status: 'in_progress' }))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.record?.status).toBe('in_progress')
  })

  it('replaces the same part on a later confirmation without adding a second record', () => {
    const first = apply(emptyContentProgressStore(), confirm(STORY, { status: 'in_progress' }))
    if (!first.ok) throw new Error('expected confirm')
    const second = apply(
      first.store,
      confirm(STORY, { status: 'completed', source: 'reader', confirmedInSessionId: undefined }),
      LATER,
    )
    expect(second.ok).toBe(true)
    if (!second.ok || !second.record) return
    expect(Object.keys(second.store.byStudent.stu_a?.parts ?? {})).toEqual([second.partKey])
    expect(second.record.status).toBe('completed')
    expect(second.record.source).toBe('reader')
    expect(second.record.updatedAt).toBe(LATER)
    expect(second.record).not.toHaveProperty('confirmedInSessionId')
  })

  it('keeps only the session id on the latest confirmation', () => {
    const first = apply(emptyContentProgressStore(), confirm(STORY))
    if (!first.ok) throw new Error('expected confirm')
    const omitted = { ...confirm(STORY, { status: 'in_progress' }) }
    delete omitted.confirmedInSessionId
    const second = apply(first.store, omitted, LATER)
    expect(second.ok).toBe(true)
    if (!second.ok || !second.record) return
    expect(second.record.status).toBe('in_progress')
    expect(second.record.updatedAt).toBe(LATER)
    expect(second.record).not.toHaveProperty('confirmedInSessionId')

    const third = apply(second.store, confirm(STORY, { confirmedInSessionId: 'session-15' }), LATER)
    expect(third.ok).toBe(true)
    if (!third.ok || !third.record) return
    expect(third.record.confirmedInSessionId).toBe('session-15')
    expect(Object.keys(third.store.byStudent.stu_a?.parts ?? {})).toEqual([contentProgressPartKey(STORY)])
  })

  it('does not change another student or another part', () => {
    const story = apply(emptyContentProgressStore(), confirm(STORY))
    if (!story.ok) throw new Error('expected confirm')
    const otherStudent = apply(story.store, confirm(STORY, { studentId: 'stu_b', status: 'in_progress' }))
    if (!otherStudent.ok) throw new Error('expected confirm')
    const sibling = apply(otherStudent.store, confirm(SYNONYMS, { status: 'in_progress' }))
    if (!sibling.ok) throw new Error('expected confirm')
    expect(sibling.store.byStudent.stu_a?.parts[contentProgressPartKey(STORY)]?.status).toBe('completed')
    expect(sibling.store.byStudent.stu_b?.parts[contentProgressPartKey(STORY)]?.status).toBe('in_progress')
    expect(sibling.store.byStudent.stu_a?.parts[contentProgressPartKey(SYNONYMS)]?.status).toBe('in_progress')
    expect(sibling.store.byStudent.stu_b?.parts[contentProgressPartKey(SYNONYMS)]).toBeUndefined()
  })

  it('rejects mastery and plan-only statuses', () => {
    expect(apply(emptyContentProgressStore(), confirm(STORY, { status: 'mastered' }))).toMatchObject({
      ok: false,
      error: CONTENT_PROGRESS_ERRORS.status,
    })
    expect(apply(emptyContentProgressStore(), confirm(STORY, { status: 'not_reached' }))).toMatchObject({
      ok: false,
      error: CONTENT_PROGRESS_ERRORS.status,
    })
  })

  it('requires an explicit confirmation flag and a known source', () => {
    const store = emptyContentProgressStore()
    expect(apply(store, confirm(STORY, { confirmed: false })).ok).toBe(false)
    expect(apply(store, confirm(STORY, { confirmed: 'true' }))).toMatchObject({
      error: CONTENT_PROGRESS_ERRORS.confirmationRequired,
    })
    expect(apply(store, confirm(STORY, { source: 'bookmark' }))).toMatchObject({
      error: CONTENT_PROGRESS_ERRORS.source,
    })
    expect(store.byStudent).toEqual({})
  })
})

describe('content progress does not infer completion', () => {
  const store = emptyContentProgressStore()

  it('rejects a last-read bookmark and a page turn', () => {
    expect(
      apply(store, {
        progress: { wonders: { u3: { page: 14, updatedAt: NOW } } },
      }),
    ).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.bookmarks })
    expect(
      apply(store, { bookId: 'wonders', unitId: 'u3', page: 14, updatedAt: NOW }),
    ).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.bookmarks })
    expect(apply(store, { wonders: { u3: { page: 14 } } })).toMatchObject({
      error: CONTENT_PROGRESS_ERRORS.bookmarks,
    })
  })

  it('rejects a session plan and a whole-store dump', () => {
    expect(
      apply(store, {
        id: 'plan-1',
        label: 'Synonyms',
        status: 'completed',
        curriculumRef: STORY,
      }),
    ).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.plans })
    expect(
      apply(store, {
        planItems: [confirm(STORY)],
        prepTimeBlocks: [{ id: 'block-1', title: 'Story' }],
      }),
    ).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.plans })
    expect(
      apply(store, {
        version: 1,
        byStudent: {
          stu_a: {
            parts: {
              [contentProgressPartKey(STORY)]: {
                status: 'completed',
                updatedAt: NOW,
                source: 'end_class',
                part: STORY,
              },
            },
          },
        },
      }),
    ).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.onlyExplicit })
  })

  it('rejects challenge-map progress', () => {
    expect(
      apply(store, {
        stu_a: {
          studentKey: 'stu_a',
          totalCoins: 3,
          challenges: [{ challengeId: 'c1', status: 'completed' }],
        },
      }),
    ).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.challenge })
  })

  it('does not store a page that rides along with an explicit part confirmation', () => {
    const result = apply(store, { ...confirm(STORY), page: 22 })
    expect(result.ok).toBe(true)
    if (!result.ok || !result.record) return
    expect(result.record.part).toEqual(STORY)
    expect(result.record).not.toHaveProperty('page')
    expect(result.record.status).toBe('completed')
  })
})

describe('content progress clear', () => {
  it('removes only the named part and is safe to repeat', () => {
    const first = apply(emptyContentProgressStore(), confirm(STORY))
    if (!first.ok) throw new Error('expected confirm')
    const both = apply(first.store, confirm(SYNONYMS, { status: 'in_progress' }))
    if (!both.ok) throw new Error('expected confirm')
    const cleared = apply(both.store, {
      action: 'clear',
      confirmed: true,
      studentId: 'stu_a',
      part: STORY,
    })
    expect(cleared.ok).toBe(true)
    if (!cleared.ok) return
    expect(cleared.record).toBeNull()
    expect(cleared.store.byStudent.stu_a?.parts[contentProgressPartKey(STORY)]).toBeUndefined()
    expect(cleared.store.byStudent.stu_a?.parts[contentProgressPartKey(SYNONYMS)]?.status).toBe(
      'in_progress',
    )
    const again = apply(cleared.store, {
      action: 'clear',
      confirmed: true,
      studentId: 'stu_a',
      part: STORY,
    })
    expect(again).toMatchObject({ ok: true, store: cleared.store })
  })

  it('does not clear without teacher confirmation', () => {
    const saved = apply(emptyContentProgressStore(), confirm(STORY))
    if (!saved.ok) throw new Error('expected confirm')
    const blocked = apply(saved.store, {
      action: 'clear',
      confirmed: false,
      studentId: 'stu_a',
      part: STORY,
    })
    expect(blocked).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.confirmationRequired })
    expect(saved.store.byStudent.stu_a?.parts[contentProgressPartKey(STORY)]?.status).toBe('completed')
  })
})

describe('content progress document parsing', () => {
  it('loads a key-only record and fills the part reference', () => {
    const loaded = parseContentProgressDocument({
      version: 1,
      byStudent: {
        stu_a: {
          parts: {
            'wonders::u3::lesson-1::part-story': {
              status: 'completed',
              updatedAt: NOW,
              source: 'end_class',
            },
          },
        },
      },
    })
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(loaded.store.byStudent.stu_a?.parts[contentProgressPartKey(STORY)]?.part).toEqual(STORY)
  })

  it('drops invalid, mismatched, and page-only records instead of marking them complete', () => {
    const loaded = parseContentProgressDocument({
      version: 1,
      byStudent: {
        stu_a: {
          parts: {
            'wonders::u3::lesson-1::part-story': {
              status: 'done',
              updatedAt: NOW,
              source: 'end_class',
              page: 9,
            },
            'wonders::u3::lesson-1::part-synonyms': {
              status: 'completed',
              updatedAt: NOW,
              source: 'end_class',
              page: 4,
              part: STORY,
            },
            'wonders::u3::lesson-1::part-vocab': {
              status: 'in_progress',
              updatedAt: NOW,
              source: 'end_class',
              page: 2,
            },
          },
        },
      },
    })
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    const keys = Object.keys(loaded.store.byStudent.stu_a?.parts ?? {})
    expect(keys).toEqual(['wonders::u3::lesson-1::part-vocab'])
    expect(loaded.store.byStudent.stu_a?.parts['wonders::u3::lesson-1::part-vocab']).not.toHaveProperty(
      'page',
    )
    expect(loaded.store.byStudent.stu_a?.parts['wonders::u3::lesson-1::part-vocab']?.status).toBe(
      'in_progress',
    )
  })

  it('does not treat bookmark or challenge documents as curriculum completion', () => {
    expect(
      parseContentProgressDocument({
        progress: { wonders: { u3: { page: 8, updatedAt: NOW } } },
      }),
    ).toEqual({ ok: true, store: emptyContentProgressStore() })
    expect(
      parseContentProgressDocument({
        stu_a: { studentKey: 'stu_a', totalCoins: 1, challenges: [], updatedAt: NOW, version: 1 },
      }),
    ).toEqual({ ok: true, store: emptyContentProgressStore() })
  })

  it('refuses a future document version', () => {
    expect(parseContentProgressDocument({ version: 2, byStudent: {} })).toEqual({
      ok: false,
      error: CONTENT_PROGRESS_ERRORS.unsupportedVersion,
    })
  })
})
