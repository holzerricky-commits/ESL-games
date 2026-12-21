import { beforeEach, describe, expect, it } from 'vitest'
import { CONTENT_PROGRESS_BROWSER_KEY } from '@/lib/students/content-progress'
import { commitCompletedClass, persistEndOfClassReview } from '@/lib/students/class-end-review'
import {
  isCarryEligiblePlanItem,
  reclaimUnfinishedCarriedPlanItems,
  settlePlanCarryOver,
} from '@/lib/students/class-plan-carry'
import type { ClassPlanItem, ClassPlanItemSkipDisposition, ClassPlanItemStatus } from '@/lib/students/class-plan-item'
import {
  cancelClassOccurrence,
  cancelClassSession,
  endStudentClassSession,
  eraseClassOccurrence,
  generateScheduledClassesWindow,
  hardAutoEndStudentClassSession,
  reconcileMissedClassSessions,
  saveClassPlanItemOutcomes,
  saveTeacherWeeklyScheduleConfig,
  updateOneOffClassSession,
  upsertStudentClassSession,
  upsertWeeklySlotAssignment,
} from '@/lib/students/selectors'
import { getStudents, saveStudent, saveStudents } from '@/lib/storage'
import type { StudentClassSession, StudentRecord } from '@/lib/types'

const STORY = {
  bookId: 'wonders',
  unitId: 'u3',
  lessonId: 'lesson-1',
  partId: 'part-story',
  pdfPageStart: 12,
}

class LocalStorageMock {
  private map = new Map<string, string>()
  clear() {
    this.map.clear()
  }
  getItem(key: string) {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null
  }
  removeItem(key: string) {
    this.map.delete(key)
  }
  setItem(key: string, value: string) {
    this.map.set(key, value)
  }
  get length() {
    return this.map.size
  }
}

function item(
  overrides: Partial<ClassPlanItem> & Pick<ClassPlanItem, 'id' | 'label' | 'status'>,
): ClassPlanItem {
  return {
    source: 'curriculum',
    activityType: 'guided-practice',
    minutes: 15,
    objective: 'Keep going',
    curriculumRef: { ...STORY },
    teacherMoves: ['Model the first paragraph'],
    studentOutput: 'Read aloud',
    checkForUnderstanding: 'Retell the page',
    coreOptional: 'core',
    homeworkAssignmentId: 'hw-story',
    ...overrides,
  }
}

function session(
  overrides: Partial<StudentClassSession> & Pick<StudentClassSession, 'id' | 'status' | 'scheduledFor'>,
): StudentClassSession {
  const nowIso = '2026-12-17T09:00:00.000Z'
  return {
    title: 'Class',
    durationMin: 45,
    goals: [],
    activities: [],
    plannedVocabulary: [],
    introducedWords: [],
    practicedWords: [],
    reviewedWords: [],
    learnedWords: [],
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  }
}

function seedStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  const nowIso = '2026-12-17T09:00:00.000Z'
  const deviceTimeZone =
    typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' : 'UTC'
  return {
    id: 'student-1',
    name: 'Lina',
    createdAt: nowIso,
    updatedAt: nowIso,
    assignedQuizIds: [],
    timeZone: deviceTimeZone,
    ...overrides,
  }
}

function readStudent(id = 'student-1'): StudentRecord {
  const student = getStudents().find((row) => row.id === id)
  if (!student) throw new Error(`Missing ${id}`)
  return student
}

function readSession(studentId: string, sessionId: string): StudentClassSession {
  const sessionRow = readStudent(studentId).scheduledClasses?.find((row) => row.id === sessionId)
  if (!sessionRow) throw new Error(`Missing ${sessionId}`)
  return sessionRow
}

function carriedIds(sessionRow: StudentClassSession): string[] {
  return (sessionRow.planItems ?? []).filter((row) => row.carriedFromSessionId).map((row) => row.id)
}

beforeEach(() => {
  const storage = new LocalStorageMock()
  Object.defineProperty(globalThis, 'localStorage', { value: storage, writable: true, configurable: true })
  Object.defineProperty(globalThis, 'window', { value: { localStorage: storage }, writable: true, configurable: true })
})

describe('carry eligibility', () => {
  const rows: Array<[ClassPlanItemStatus, ClassPlanItemSkipDisposition | undefined, boolean]> = [
    ['not_reached', undefined, true],
    ['skipped', 'revisit_later', true],
    ['skipped', 'permanent', false],
    ['skipped', undefined, false],
    ['not_started', undefined, false],
    ['in_progress', undefined, false],
    ['completed', undefined, false],
    ['carried_over', undefined, false],
  ]

  it('carries only not reached and skip for now', () => {
    for (const [status, skipDisposition, eligible] of rows) {
      const row = item({
        id: 'plan-story',
        label: 'Story',
        status,
        ...(skipDisposition ? { skipDisposition } : {}),
      })
      expect(isCarryEligiblePlanItem(row), status).toBe(eligible)
    }
  })

  it('leaves an unreviewed or unmarked session where it is', () => {
    const legacy = session({
      id: 'class-old',
      status: 'completed',
      scheduledFor: '2026-12-10T09:00:00.000Z',
      planItems: [item({ id: 'plan-story', label: 'Story', status: 'not_reached' })],
    })
    const next = session({
      id: 'class-next',
      status: 'planned',
      scheduledFor: '2026-12-24T09:00:00.000Z',
    })
    const settled = settlePlanCarryOver({
      sessions: [legacy, next],
      reviewSourceId: 'class-old',
    })
    expect(carriedIds(settled.sessions.find((row) => row.id === 'class-next')!)).toEqual([])
    expect(settled.pending).toBeUndefined()
    expect(settled.sessions.find((row) => row.id === 'class-old')?.planItems?.[0]?.status).toBe('not_reached')
  })
})

describe('settle plan carry over', () => {
  function reviewedPair(planItems: ClassPlanItem[]) {
    return [
      session({
        id: 'class-done',
        status: 'completed',
        scheduledFor: '2026-12-17T09:00:00.000Z',
        planReviewCompletedAt: '2026-12-17T10:00:00.000Z',
        classEndedAt: '2026-12-17T10:00:00.000Z',
        bookmarkAtEnd: { bookId: 'wonders', pdfPage: 14, unitId: 'u3' },
        planItems,
      }),
      session({
        id: 'class-next',
        status: 'planned',
        scheduledFor: '2026-12-24T09:00:00.000Z',
        planItems: [item({ id: 'plan-own', label: 'New work', status: 'not_started' })],
      }),
      session({
        id: 'class-later',
        status: 'planned',
        scheduledFor: '2026-12-31T09:00:00.000Z',
      }),
      session({
        id: 'class-earlier',
        status: 'planned',
        scheduledFor: '2026-12-10T09:00:00.000Z',
      }),
      session({
        id: 'class-live-next',
        status: 'in_progress',
        scheduledFor: '2026-12-20T09:00:00.000Z',
      }),
      session({
        id: 'class-cancelled',
        status: 'cancelled',
        scheduledFor: '2026-12-22T09:00:00.000Z',
      }),
    ]
  }

  const matrix = [
    item({ id: 'plan-reached', label: 'Story', status: 'not_reached' }),
    item({ id: 'plan-later', label: 'Warm-up', status: 'skipped', skipDisposition: 'revisit_later' }),
    item({ id: 'plan-permanent', label: 'Drill', status: 'skipped', skipDisposition: 'permanent' }),
    item({ id: 'plan-bare', label: 'Game', status: 'skipped' }),
    item({ id: 'plan-open', label: 'Speaking', status: 'not_started' }),
    item({ id: 'plan-doing', label: 'Questions', status: 'in_progress' }),
    item({ id: 'plan-done', label: 'Review', status: 'completed' }),
  ]

  it('copies eligible rows once onto the next planned class and leaves history alone', () => {
    const sessions = reviewedPair(matrix)
    const snapshot = structuredClone(sessions)
    const settled = settlePlanCarryOver({ sessions, reviewSourceId: 'class-done' })
    expect(sessions).toEqual(snapshot)

    const source = settled.sessions.find((row) => row.id === 'class-done')
    expect(source?.planItems?.map((row) => [row.id, row.status, row.skipDisposition ?? null])).toEqual([
      ['plan-reached', 'not_reached', null],
      ['plan-later', 'skipped', 'revisit_later'],
      ['plan-permanent', 'skipped', 'permanent'],
      ['plan-bare', 'skipped', null],
      ['plan-open', 'not_started', null],
      ['plan-doing', 'in_progress', null],
      ['plan-done', 'completed', null],
    ])
    expect(source?.planItems?.every((row) => row.status !== 'carried_over')).toBe(true)

    const next = settled.sessions.find((row) => row.id === 'class-next')
    expect(next?.status).toBe('prepared')
    expect(next?.planItems?.map((row) => row.id)).toEqual(['plan-reached', 'plan-later', 'plan-own'])
    for (const id of ['plan-reached', 'plan-later']) {
      const copy = next?.planItems?.find((row) => row.id === id)
      expect(copy).toMatchObject({
        id,
        status: 'not_started',
        carriedFromSessionId: 'class-done',
        curriculumRef: STORY,
        objective: 'Keep going',
        teacherMoves: ['Model the first paragraph'],
        studentOutput: 'Read aloud',
        checkForUnderstanding: 'Retell the page',
        homeworkAssignmentId: 'hw-story',
      })
      expect(copy?.skipDisposition).toBeUndefined()
    }
    expect(next?.prepTimeBlocks?.map((row) => row.id)).toEqual(['plan-reached', 'plan-later', 'plan-own'])
    expect(carriedIds(settled.sessions.find((row) => row.id === 'class-later')!)).toEqual([])
    expect(carriedIds(settled.sessions.find((row) => row.id === 'class-earlier')!)).toEqual([])
    expect(carriedIds(settled.sessions.find((row) => row.id === 'class-live-next')!)).toEqual([])
    expect(carriedIds(settled.sessions.find((row) => row.id === 'class-cancelled')!)).toEqual([])
    expect(settled.pending).toBeUndefined()

    const again = settlePlanCarryOver({
      sessions: settled.sessions,
      pending: settled.pending,
      reviewSourceId: 'class-done',
    })
    expect(again.sessions.find((row) => row.id === 'class-next')?.planItems?.map((row) => row.id)).toEqual([
      'plan-reached',
      'plan-later',
      'plan-own',
    ])
    expect(again.pending).toBeUndefined()
  })

  it('holds rows until a later session exists, then places each id once', () => {
    const source = session({
      id: 'class-done',
      status: 'completed',
      scheduledFor: '2026-12-17T09:00:00.000Z',
      planReviewCompletedAt: '2026-12-17T10:00:00.000Z',
      planItems: [item({ id: 'plan-reached', label: 'Story', status: 'not_reached' })],
    })
    const waiting = settlePlanCarryOver({ sessions: [source], reviewSourceId: 'class-done' })
    expect(waiting.sessions[0]?.planItems?.[0]?.status).toBe('not_reached')
    expect(waiting.pending?.map((row) => [row.id, row.status, row.carriedFromSessionId])).toEqual([
      ['plan-reached', 'not_started', 'class-done'],
    ])

    const parked = session({
      id: 'class-before',
      status: 'planned',
      scheduledFor: '2026-12-10T09:00:00.000Z',
    })
    const tooEarly = settlePlanCarryOver({
      sessions: [source, parked],
      pending: waiting.pending,
    })
    expect(carriedIds(tooEarly.sessions.find((row) => row.id === 'class-before')!)).toEqual([])
    expect(tooEarly.pending).toHaveLength(1)

    const next = session({
      id: 'class-next',
      status: 'planned',
      scheduledFor: '2026-12-24T09:00:00.000Z',
    })
    const placed = settlePlanCarryOver({
      sessions: [...tooEarly.sessions, next],
      pending: tooEarly.pending,
    })
    expect(placed.pending).toBeUndefined()
    expect(placed.sessions.find((row) => row.id === 'class-next')?.planItems?.[0]?.id).toBe('plan-reached')
    const replay = settlePlanCarryOver({
      sessions: placed.sessions,
      pending: [
        item({
          id: 'plan-reached',
          label: 'Story',
          status: 'not_started',
          carriedFromSessionId: 'class-done',
        }),
      ],
      reviewSourceId: 'class-done',
    })
    expect(replay.sessions.find((row) => row.id === 'class-next')?.planItems?.filter((row) => row.id === 'plan-reached')).toHaveLength(1)
    expect(replay.pending).toBeUndefined()
  })

  it('carries the same id forward from the next review without copying it twice', () => {
    const first = settlePlanCarryOver({
      sessions: [
        session({
          id: 'class-a',
          status: 'completed',
          scheduledFor: '2026-12-17T09:00:00.000Z',
          planReviewCompletedAt: '2026-12-17T10:00:00.000Z',
          planItems: [item({ id: 'plan-story', label: 'Story', status: 'not_reached' })],
        }),
        session({ id: 'class-b', status: 'planned', scheduledFor: '2026-12-24T09:00:00.000Z' }),
        session({ id: 'class-c', status: 'planned', scheduledFor: '2026-12-31T09:00:00.000Z' }),
        session({ id: 'class-d', status: 'planned', scheduledFor: '2027-01-07T09:00:00.000Z' }),
      ],
      reviewSourceId: 'class-a',
    })
    const classB = first.sessions.find((row) => row.id === 'class-b')
    const reviewedB = {
      ...classB!,
      status: 'completed' as const,
      planReviewCompletedAt: '2026-12-24T10:00:00.000Z',
      planItems: classB!.planItems?.map((row) =>
        row.id === 'plan-story' ? { ...row, status: 'not_reached' as const } : row,
      ),
    }
    const second = settlePlanCarryOver({
      sessions: first.sessions.map((row) => (row.id === 'class-b' ? reviewedB : row)),
      reviewSourceId: 'class-b',
    })
    const again = settlePlanCarryOver({ sessions: second.sessions, reviewSourceId: 'class-b' })
    expect(second.sessions.find((row) => row.id === 'class-a')?.planItems?.[0]?.status).toBe('not_reached')
    expect(second.sessions.find((row) => row.id === 'class-b')?.planItems?.[0]).toMatchObject({
      id: 'plan-story',
      status: 'not_reached',
      carriedFromSessionId: 'class-a',
    })
    expect(second.sessions.find((row) => row.id === 'class-c')?.planItems?.[0]).toMatchObject({
      id: 'plan-story',
      status: 'not_started',
      carriedFromSessionId: 'class-b',
    })
    expect(second.sessions.find((row) => row.id === 'class-d')?.planItems ?? []).toEqual([])
    expect(again.sessions.find((row) => row.id === 'class-c')?.planItems).toHaveLength(1)
  })
})

describe('reviewed class finish', () => {
  function teachableStudent(id: string, name: string): StudentRecord {
    return seedStudent({
      id,
      name,
      scheduledClasses: [
        session({
          id: `${id}-live`,
          status: 'in_progress',
          scheduledFor: '2026-12-17T09:00:00.000Z',
          planItems: [
            item({ id: 'plan-reached', label: 'Story', status: 'not_started' }),
            item({ id: 'plan-later', label: 'Warm-up', status: 'not_started' }),
            item({ id: 'plan-permanent', label: 'Drill', status: 'not_started' }),
            item({ id: 'plan-bare', label: 'Game', status: 'not_started' }),
            item({ id: 'plan-open', label: 'Speaking', status: 'not_started' }),
            item({ id: 'plan-doing', label: 'Questions', status: 'in_progress' }),
            item({ id: 'plan-done', label: 'Review', status: 'completed' }),
          ],
        }),
        session({
          id: `${id}-next`,
          status: 'planned',
          scheduledFor: '2026-12-24T09:00:00.000Z',
          planItems: [item({ id: 'plan-own', label: 'New work', status: 'not_started' })],
        }),
        session({
          id: `${id}-old`,
          status: 'completed',
          scheduledFor: '2026-12-01T09:00:00.000Z',
          classEndedAt: '2026-12-01T10:00:00.000Z',
          planItems: [item({ id: 'plan-old', label: 'Old story', status: 'not_reached' })],
        }),
      ],
    })
  }

  function saveOutcomes(studentId: string) {
    return saveClassPlanItemOutcomes(studentId, `${studentId}-live`, [
      { id: 'plan-reached', status: 'not_reached' },
      { id: 'plan-later', status: 'skipped', skipDisposition: 'revisit_later' },
      { id: 'plan-permanent', status: 'skipped', skipDisposition: 'permanent' },
      { id: 'plan-bare', status: 'skipped' },
      { id: 'plan-open', status: 'not_started' },
      { id: 'plan-doing', status: 'in_progress' },
      { id: 'plan-done', status: 'completed' },
    ])
  }

  it('marks a teacher review, carries eligible rows, and does not carry a legacy class', () => {
    saveStudents([teachableStudent('student-1', 'Lina'), teachableStudent('student-2', 'Mei')])
    const otherBefore = structuredClone(readStudent('student-2'))
    expect(saveOutcomes('student-1')).toEqual({ ok: true })
    expect(readSession('student-1', 'student-1-live').planReviewCompletedAt).toBeUndefined()
    expect(readSession('student-1', 'student-1-live').status).toBe('in_progress')

    const sourceItems = structuredClone(readSession('student-1', 'student-1-live').planItems)
    const ended = endStudentClassSession('student-1', 'student-1-live', {
      planReviewCompleted: true,
      bookmarkAtEnd: { bookId: 'wonders', pdfPage: 14, unitId: 'u3' },
    })
    expect(ended).toEqual({ ok: true })

    const source = readSession('student-1', 'student-1-live')
    expect(source.status).toBe('completed')
    expect(source.planReviewCompletedAt).toBe(source.classEndedAt)
    expect(source.planItems).toEqual(sourceItems)
    expect(source.bookmarkAtEnd).toEqual({ bookId: 'wonders', pdfPage: 14, unitId: 'u3' })

    const next = readSession('student-1', 'student-1-next')
    expect(next.planItems?.map((row) => row.id)).toEqual(['plan-reached', 'plan-later', 'plan-own'])
    expect(next.planItems?.find((row) => row.id === 'plan-reached')).toMatchObject({
      status: 'not_started',
      carriedFromSessionId: 'student-1-live',
      curriculumRef: STORY,
    })
    expect(readSession('student-1', 'student-1-old').planItems?.[0]?.status).toBe('not_reached')
    expect(readSession('student-1', 'student-1-old').planReviewCompletedAt).toBeUndefined()
    expect(readStudent('student-1').pendingPlanCarryOver).toBeUndefined()
    expect(localStorage.getItem(CONTENT_PROGRESS_BROWSER_KEY)).toBeNull()
    expect(readStudent('student-2')).toEqual(otherBefore)

    expect(endStudentClassSession('student-1', 'student-1-live', { planReviewCompleted: true }).ok).toBe(false)
    expect(readSession('student-1', 'student-1-next').planItems?.map((row) => row.id)).toEqual([
      'plan-reached',
      'plan-later',
      'plan-own',
    ])
  })

  it('does not review or carry when the class ends without the review flag', () => {
    saveStudents([teachableStudent('student-1', 'Lina')])
    expect(saveOutcomes('student-1')).toEqual({ ok: true })
    expect(
      endStudentClassSession('student-1', 'student-1-live', {
        bookmarkAtEnd: { bookId: 'wonders', pdfPage: 14, unitId: 'u3' },
      }),
    ).toEqual({ ok: true })
    const source = readSession('student-1', 'student-1-live')
    expect(source.status).toBe('completed')
    expect(source.planReviewCompletedAt).toBeUndefined()
    expect(source.planItems?.find((row) => row.id === 'plan-reached')?.status).toBe('not_reached')
    expect(carriedIds(readSession('student-1', 'student-1-next'))).toEqual([])
    expect(readStudent('student-1').pendingPlanCarryOver).toBeUndefined()
  })

  it('does not review or carry on hard auto-end', () => {
    saveStudents([teachableStudent('student-1', 'Lina')])
    expect(saveOutcomes('student-1')).toEqual({ ok: true })
    const auto = hardAutoEndStudentClassSession('student-1', 'student-1-live')
    expect(auto.ok).toBe(true)
    const source = readSession('student-1', 'student-1-live')
    expect(source.status).toBe('completed')
    expect(source.planReviewCompletedAt).toBeUndefined()
    expect(source.planItems?.find((row) => row.id === 'plan-reached')?.status).toBe('not_reached')
    expect(carriedIds(readSession('student-1', 'student-1-next'))).toEqual([])
    expect(localStorage.getItem(CONTENT_PROGRESS_BROWSER_KEY)).toBeNull()
  })

  it('stores pending carry-over when nothing later is planned, then the next created class receives it once', () => {
    const student = teachableStudent('student-1', 'Lina')
    student.scheduledClasses = student.scheduledClasses?.filter((row) => row.id === 'student-1-live')
    const other = teachableStudent('student-2', 'Mei')
    other.pendingPlanCarryOver = [
      item({
        id: 'plan-other',
        label: 'Mei story',
        status: 'not_started',
        carriedFromSessionId: 'student-2-old',
      }),
    ]
    saveStudents([student, other])
    expect(saveOutcomes('student-1')).toEqual({ ok: true })
    expect(endStudentClassSession('student-1', 'student-1-live', { planReviewCompleted: true })).toEqual({ ok: true })

    const pending = readStudent('student-1').pendingPlanCarryOver ?? []
    expect(pending.map((row) => row.id)).toEqual(['plan-reached', 'plan-later'])
    expect(pending.every((row) => row.carriedFromSessionId === 'student-1-live' && row.status === 'not_started')).toBe(
      true,
    )
    expect(readSession('student-1', 'student-1-live').planItems?.find((row) => row.id === 'plan-reached')?.status).toBe(
      'not_reached',
    )
    expect(readStudent('student-2').pendingPlanCarryOver?.map((row) => row.id)).toEqual(['plan-other'])

    const created = upsertStudentClassSession('student-1', {
      title: 'Next',
      scheduledFor: '2026-12-24T09:00:00.000Z',
      durationMin: 45,
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return
    expect(created.session.planItems?.map((row) => row.id)).toEqual(['plan-reached', 'plan-later'])
    expect(created.session.status).toBe('prepared')
    expect(readStudent('student-1').pendingPlanCarryOver).toBeUndefined()

    const second = upsertStudentClassSession('student-1', {
      title: 'After',
      scheduledFor: '2026-12-31T09:00:00.000Z',
      durationMin: 45,
    })
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(second.session.planItems ?? []).toEqual([])
    expect(readStudent('student-1').scheduledClasses?.find((row) => row.id === created.session.id)?.planItems).toHaveLength(
      2,
    )
    expect(readStudent('student-2').pendingPlanCarryOver?.map((row) => row.id)).toEqual(['plan-other'])
  })

  it('does not mark the session reviewed when curriculum progress fails to save', async () => {
    saveStudents([teachableStudent('student-1', 'Lina')])
    const result = await persistEndOfClassReview(
      {
        studentId: 'student-1',
        sessionId: 'student-1-live',
        items: readSession('student-1', 'student-1-live').planItems ?? [],
        outcomes: [{ id: 'plan-reached', status: 'not_reached', confirmCurriculum: true }],
      },
      {
        saveOutcomes: saveClassPlanItemOutcomes,
        flushStudents: async () => {},
        confirmProgress: async () => ({ ok: false, error: 'Could not save curriculum progress.' }),
      },
    )
    expect(result.ok).toBe(false)
    const live = readSession('student-1', 'student-1-live')
    expect(live.status).toBe('in_progress')
    expect(live.planReviewCompletedAt).toBeUndefined()
    expect(live.planItems?.find((row) => row.id === 'plan-reached')?.status).toBe('not_reached')
    expect(carriedIds(readSession('student-1', 'student-1-next'))).toEqual([])
    expect(readStudent('student-1').pendingPlanCarryOver).toBeUndefined()
  })

  it('drops a review marker when the finished-class save is restored', async () => {
    saveStudents([teachableStudent('student-1', 'Lina')])
    expect(saveOutcomes('student-1')).toEqual({ ok: true })
    const snapshot = structuredClone(readStudent('student-1'))
    const result = await commitCompletedClass({
      endClass: () => endStudentClassSession('student-1', 'student-1-live', { planReviewCompleted: true }),
      flushStudents: async () => {
        throw new Error('disk down')
      },
      restoreInProgress: async () => {
        saveStudent(snapshot)
      },
    })
    expect(result.ok).toBe(false)
    expect(readSession('student-1', 'student-1-live').status).toBe('in_progress')
    expect(readSession('student-1', 'student-1-live').planReviewCompletedAt).toBeUndefined()
    expect(carriedIds(readSession('student-1', 'student-1-next'))).toEqual([])

    expect(endStudentClassSession('student-1', 'student-1-live', { planReviewCompleted: true })).toEqual({ ok: true })
    expect(readSession('student-1', 'student-1-live').planReviewCompletedAt).toBeTruthy()
    expect(readSession('student-1', 'student-1-next').planItems?.map((row) => row.id)).toEqual([
      'plan-reached',
      'plan-later',
      'plan-own',
    ])
  })
})

describe('scheduling receives pending carry-over', () => {
  it('places a waiting row on the generated class and keeps the review marker', () => {
    saveStudents([
      seedStudent({
        pendingPlanCarryOver: [
          item({
            id: 'plan-story',
            label: 'Story',
            status: 'not_started',
            carriedFromSessionId: 'class-done',
          }),
        ],
        scheduledClasses: [
          session({
            id: 'class-done',
            status: 'completed',
            scheduledFor: '2020-01-06T09:00:00.000Z',
            planReviewCompletedAt: '2020-01-06T10:00:00.000Z',
            classEndedAt: '2020-01-06T10:00:00.000Z',
            planItems: [item({ id: 'plan-story', label: 'Story', status: 'not_reached' })],
          }),
          session({
            id: 'class-far',
            status: 'planned',
            scheduledFor: '2099-01-06T09:00:00.000Z',
          }),
        ],
      }),
    ])
    saveTeacherWeeklyScheduleConfig({
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      startMinute: 8 * 60,
      endMinute: 20 * 60,
      slotMinutes: 30,
    })
    const slot = upsertWeeklySlotAssignment({
      dayOfWeek: new Date().getDay(),
      startMinute: 10 * 60,
      durationMinutes: 30,
      studentId: 'student-1',
    })
    expect(slot.ok).toBe(true)

    const holders = () =>
      (readStudent().scheduledClasses ?? []).filter((row) => row.planItems?.some((item) => item.carriedFromSessionId))
    expect(holders()).toHaveLength(1)
    expect(holders()[0]?.id).not.toBe('class-done')
    expect(holders()[0]?.planItems?.filter((row) => row.id === 'plan-story')).toHaveLength(1)
    expect(readStudent().pendingPlanCarryOver).toBeUndefined()
    expect(readSession('student-1', 'class-done').planReviewCompletedAt).toBe('2020-01-06T10:00:00.000Z')
    expect(readSession('student-1', 'class-done').planItems?.[0]?.status).toBe('not_reached')

    generateScheduledClassesWindow(30)
    expect(holders()).toHaveLength(1)
    expect(readSession('student-1', 'class-done').planReviewCompletedAt).toBe('2020-01-06T10:00:00.000Z')
  })

  it('gives a waiting row to a later class that is already on the schedule', () => {
    saveStudents([
      seedStudent({
        pendingPlanCarryOver: [
          item({
            id: 'plan-story',
            label: 'Story',
            status: 'not_started',
            carriedFromSessionId: 'class-done',
          }),
        ],
        scheduledClasses: [
          session({
            id: 'class-done',
            status: 'completed',
            scheduledFor: '2026-12-17T09:00:00.000Z',
            planReviewCompletedAt: '2026-12-17T10:00:00.000Z',
            planItems: [item({ id: 'plan-story', label: 'Story', status: 'not_reached' })],
          }),
          session({
            id: 'class-next',
            status: 'planned',
            scheduledFor: '2026-12-24T09:00:00.000Z',
          }),
        ],
      }),
    ])
    generateScheduledClassesWindow(30)
    const next = readSession('student-1', 'class-next')
    expect(next.planItems?.map((row) => row.id)).toEqual(['plan-story'])
    expect(next.planItems?.[0]?.carriedFromSessionId).toBe('class-done')
    expect(next.status).toBe('prepared')
    expect(readStudent().pendingPlanCarryOver).toBeUndefined()
    generateScheduledClassesWindow(30)
    expect(readSession('student-1', 'class-next').planItems).toHaveLength(1)
    expect(readSession('student-1', 'class-done').planItems?.[0]?.status).toBe('not_reached')
  })

  it('does not mine an old reviewed class during schedule generation', () => {
    saveStudents([
      seedStudent({
        scheduledClasses: [
          session({
            id: 'class-done',
            status: 'completed',
            scheduledFor: '2026-12-01T09:00:00.000Z',
            planReviewCompletedAt: '2026-12-01T10:00:00.000Z',
            planItems: [item({ id: 'plan-story', label: 'Story', status: 'not_reached' })],
          }),
          session({
            id: 'class-next',
            status: 'planned',
            scheduledFor: '2026-12-24T09:00:00.000Z',
          }),
        ],
      }),
    ])
    generateScheduledClassesWindow(30)
    expect(readSession('student-1', 'class-next').planItems ?? []).toEqual([])
    expect(readSession('student-1', 'class-done').planReviewCompletedAt).toBe('2026-12-01T10:00:00.000Z')
    expect(readStudent().pendingPlanCarryOver).toBeUndefined()
  })
})

describe('reclaim unfinished carried rows', () => {
  function carried(
    id: string,
    label: string,
    status: ClassPlanItemStatus,
    skipDisposition?: ClassPlanItemSkipDisposition,
  ): ClassPlanItem {
    return item({
      id,
      label,
      status,
      carriedFromSessionId: 'class-done',
      ...(skipDisposition ? { skipDisposition } : {}),
    })
  }

  function closingClass(): StudentClassSession {
    return session({
      id: 'class-next',
      status: 'in_progress',
      scheduledFor: '2026-12-24T09:00:00.000Z',
      planItems: [
        carried('plan-open', 'Story', 'not_started'),
        carried('plan-doing', 'Questions', 'in_progress'),
        carried('plan-reached', 'Page', 'not_reached'),
        carried('plan-later', 'Warm-up', 'skipped', 'revisit_later'),
        carried('plan-done', 'Review', 'completed'),
        carried('plan-permanent', 'Drill', 'skipped', 'permanent'),
        carried('plan-bare', 'Game', 'skipped'),
        item({ id: 'plan-own', label: 'New work', status: 'not_started' }),
      ],
    })
  }

  function sourceClass(): StudentClassSession {
    return session({
      id: 'class-done',
      status: 'completed',
      scheduledFor: '2026-12-17T09:00:00.000Z',
      planReviewCompletedAt: '2026-12-17T10:00:00.000Z',
      planItems: [item({ id: 'plan-open', label: 'Story', status: 'not_reached' })],
    })
  }

  it('returns only unfinished carried rows and can be repeated', () => {
    const sessions = [sourceClass(), closingClass()]
    const first = reclaimUnfinishedCarriedPlanItems({
      session: sessions[1]!,
      sessions,
    })
    expect(first.session.planItems?.map((row) => row.id)).toEqual([
      'plan-done',
      'plan-permanent',
      'plan-bare',
      'plan-own',
    ])
    expect(first.session.planItems?.find((row) => row.id === 'plan-own')?.carriedFromSessionId).toBeUndefined()
    expect(first.pending?.map((row) => row.id)).toEqual(['plan-open', 'plan-doing', 'plan-reached', 'plan-later'])
    for (const row of first.pending ?? []) {
      expect(row).toMatchObject({
        status: 'not_started',
        carriedFromSessionId: 'class-next',
        curriculumRef: STORY,
        teacherMoves: ['Model the first paragraph'],
      })
      expect(row.skipDisposition).toBeUndefined()
    }
    expect(sessions[0]?.planItems?.[0]?.status).toBe('not_reached')

    const again = reclaimUnfinishedCarriedPlanItems({
      session: sessions[1]!,
      sessions,
      pending: first.pending,
    })
    expect(again.pending?.filter((row) => row.id === 'plan-open')).toHaveLength(1)
    expect(again.session.planItems?.some((row) => row.id === 'plan-open')).toBe(false)
  })

  it('does not queue a row that already continued onto a later class', () => {
    const closed = session({
      id: 'class-next',
      status: 'completed',
      scheduledFor: '2026-12-24T09:00:00.000Z',
      planReviewCompletedAt: '2026-12-24T10:00:00.000Z',
      planItems: [
        carried('plan-open', 'Story', 'not_reached'),
        carried('plan-done', 'Review', 'completed'),
        carried('plan-reached', 'Page', 'not_reached'),
      ],
    })
    const later = session({
      id: 'class-later',
      status: 'planned',
      scheduledFor: '2026-12-31T09:00:00.000Z',
      planItems: [
        item({
          id: 'plan-open',
          label: 'Story',
          status: 'not_started',
          carriedFromSessionId: 'class-next',
        }),
      ],
    })
    const reclaimed = reclaimUnfinishedCarriedPlanItems({
      session: closed,
      sessions: [sourceClass(), closed, later],
    })
    expect(reclaimed.pending?.map((row) => row.id)).toEqual(['plan-reached'])
    expect(reclaimed.session.planItems?.map((row) => row.id)).toEqual(['plan-open', 'plan-done'])
  })
})

describe('closed classes return unfinished carry-over', () => {
  function taughtPair(): StudentRecord {
    return seedStudent({
      scheduledClasses: [
        session({
          id: 'class-done',
          status: 'completed',
          scheduledFor: '2026-12-17T09:00:00.000Z',
          planReviewCompletedAt: '2026-12-17T10:00:00.000Z',
          planItems: [item({ id: 'plan-open', label: 'Story', status: 'not_reached' })],
        }),
        session({
          id: 'class-between',
          status: 'planned',
          scheduledFor: '2026-12-20T09:00:00.000Z',
        }),
        session({
          id: 'class-next',
          status: 'prepared',
          scheduledFor: '2026-12-24T09:00:00.000Z',
          planItems: [
            item({
              id: 'plan-open',
              label: 'Story',
              status: 'not_started',
              carriedFromSessionId: 'class-done',
            }),
          ],
        }),
        session({
          id: 'class-later',
          status: 'planned',
          scheduledFor: '2026-12-31T09:00:00.000Z',
        }),
      ],
    })
  }

  it('returns a cancelled class’s unfinished row once, then the following class receives it', () => {
    const other = seedStudent({
      id: 'student-2',
      name: 'Mei',
      pendingPlanCarryOver: [
        item({ id: 'plan-other', label: 'Mei story', status: 'not_started', carriedFromSessionId: 'class-mei' }),
      ],
    })
    saveStudents([taughtPair(), other])
    const otherBefore = structuredClone(readStudent('student-2'))
    expect(cancelClassOccurrence('student-1', 'class-next')).toEqual({ ok: true })
    const source = readSession('student-1', 'class-done')
    expect(source.planItems?.[0]?.status).toBe('not_reached')
    expect(readSession('student-1', 'class-next').planItems ?? []).toEqual([])
    expect(readStudent('student-1').pendingPlanCarryOver?.map((row) => row.id)).toEqual(['plan-open'])
    expect(readStudent('student-1').pendingPlanCarryOver?.[0]?.carriedFromSessionId).toBe('class-next')
    expect(readStudent('student-2')).toEqual(otherBefore)

    expect(cancelClassOccurrence('student-1', 'class-next').ok).toBe(false)
    expect(readStudent('student-1').pendingPlanCarryOver).toHaveLength(1)

    generateScheduledClassesWindow(30)
    expect(readSession('student-1', 'class-between').planItems ?? []).toEqual([])
    expect(readSession('student-1', 'class-later').planItems?.map((row) => row.id)).toEqual(['plan-open'])
    expect(readStudent('student-1').pendingPlanCarryOver).toBeUndefined()
    generateScheduledClassesWindow(30)
    expect(readSession('student-1', 'class-later').planItems?.filter((row) => row.id === 'plan-open')).toHaveLength(1)
    expect(readStudent('student-2')).toEqual(otherBefore)
  })

  it('returns the same way when the class is marked missed', () => {
    saveStudents([
      seedStudent({
        scheduledClasses: [
          session({
            id: 'class-done',
            status: 'completed',
            scheduledFor: '2020-05-01T09:00:00.000Z',
            planItems: [item({ id: 'plan-open', label: 'Story', status: 'not_reached' })],
          }),
          session({
            id: 'class-next',
            status: 'prepared',
            scheduledFor: '2020-06-01T09:00:00.000Z',
            planItems: [
              item({
                id: 'plan-open',
                label: 'Story',
                status: 'not_started',
                carriedFromSessionId: 'class-done',
              }),
              item({ id: 'plan-own', label: 'New work', status: 'not_started' }),
            ],
          }),
        ],
      }),
    ])
    const missed = reconcileMissedClassSessions(Date.parse('2026-12-17T12:00:00.000Z'))
    expect(missed.missed.map((row) => row.sessionId)).toEqual(['class-next'])
    expect(readSession('student-1', 'class-next').status).toBe('missed')
    expect(readSession('student-1', 'class-next').planItems?.map((row) => row.id)).toEqual(['plan-own'])
    expect(readStudent().pendingPlanCarryOver?.map((row) => [row.id, row.carriedFromSessionId])).toEqual([
      ['plan-open', 'class-next'],
    ])
    expect(readSession('student-1', 'class-done').planItems?.[0]?.status).toBe('not_reached')
    reconcileMissedClassSessions(Date.parse('2026-12-17T12:00:00.000Z'))
    expect(readStudent().pendingPlanCarryOver).toHaveLength(1)
  })

  it('returns unfinished rows before a class is deleted, including a reviewed destination', () => {
    saveStudents([
      seedStudent({
        scheduledClasses: [
          session({
            id: 'class-done',
            status: 'completed',
            scheduledFor: '2026-12-17T09:00:00.000Z',
            planReviewCompletedAt: '2026-12-17T10:00:00.000Z',
            planItems: [item({ id: 'plan-open', label: 'Story', status: 'not_reached' })],
          }),
          session({
            id: 'class-next',
            status: 'completed',
            scheduledFor: '2026-12-24T09:00:00.000Z',
            planReviewCompletedAt: '2026-12-24T10:00:00.000Z',
            planItems: [
              item({
                id: 'plan-open',
                label: 'Story',
                status: 'not_reached',
                carriedFromSessionId: 'class-done',
              }),
              item({
                id: 'plan-done',
                label: 'Review',
                status: 'completed',
                carriedFromSessionId: 'class-done',
              }),
              item({
                id: 'plan-permanent',
                label: 'Drill',
                status: 'skipped',
                skipDisposition: 'permanent',
                carriedFromSessionId: 'class-done',
              }),
              item({
                id: 'plan-reached',
                label: 'Page',
                status: 'not_reached',
                carriedFromSessionId: 'class-done',
              }),
            ],
          }),
          session({
            id: 'class-later',
            status: 'planned',
            scheduledFor: '2026-12-31T09:00:00.000Z',
            planItems: [
              item({
                id: 'plan-open',
                label: 'Story',
                status: 'not_started',
                carriedFromSessionId: 'class-next',
              }),
            ],
          }),
        ],
      }),
    ])
    expect(eraseClassOccurrence('student-1', 'class-next')).toEqual({ ok: true })
    expect(readStudent().scheduledClasses?.some((row) => row.id === 'class-next')).toBe(false)
    expect(readStudent().pendingPlanCarryOver?.map((row) => row.id)).toEqual(['plan-reached'])
    expect(readSession('student-1', 'class-done').planItems?.[0]?.status).toBe('not_reached')
    expect(readSession('student-1', 'class-later').planItems?.map((row) => row.id)).toEqual(['plan-open'])

    const created = upsertStudentClassSession('student-1', {
      title: 'After',
      scheduledFor: '2027-01-07T09:00:00.000Z',
      durationMin: 45,
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return
    const holders = () =>
      (readStudent().scheduledClasses ?? []).filter((session) =>
        session.planItems?.some((row) => row.id === 'plan-reached'),
      )
    expect(holders()).toHaveLength(1)
    expect(holders()[0]?.planItems?.filter((row) => row.id === 'plan-reached')).toHaveLength(1)
    expect(readStudent().pendingPlanCarryOver).toBeUndefined()
    const second = upsertStudentClassSession('student-1', {
      title: 'After that',
      scheduledFor: '2027-01-14T09:00:00.000Z',
      durationMin: 45,
    })
    expect(second.ok).toBe(true)
    expect(holders()).toHaveLength(1)
  })

  it('keeps carried rows on a class that is only rescheduled', () => {
    saveStudents([taughtPair()])
    saveTeacherWeeklyScheduleConfig({
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      startMinute: 8 * 60,
      endMinute: 20 * 60,
      slotMinutes: 30,
    })
    const moved = updateOneOffClassSession('student-1', 'class-next', new Date(2027, 0, 6), 10 * 60, 45)
    expect(moved.ok).toBe(true)
    const next = readSession('student-1', 'class-next')
    expect(next.planItems?.map((row) => row.id)).toEqual(['plan-open'])
    expect(next.planItems?.[0]?.carriedFromSessionId).toBe('class-done')
    expect(readStudent().pendingPlanCarryOver).toBeUndefined()
  })

  it('returns a row when the class is cancelled through the status change', () => {
    saveStudents([taughtPair()])
    expect(cancelClassSession('student-1', 'class-next')).toEqual({ ok: true })
    expect(readSession('student-1', 'class-next').status).toBe('cancelled')
    expect(readSession('student-1', 'class-next').planItems ?? []).toEqual([])
    expect(readStudent().pendingPlanCarryOver?.map((row) => row.id)).toEqual(['plan-open'])
    expect(readSession('student-1', 'class-done').planItems?.[0]?.status).toBe('not_reached')
  })
})
