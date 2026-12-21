import { beforeEach, describe, expect, it } from 'vitest'
import { getStudents, saveStudents } from '@/lib/storage'
import { HOMEWORK_BROWSER_KEY, type HomeworkAssignment, type HomeworkStore } from '@/lib/students/homework'
import {
  homeworkReviewPlanItemId,
  homeworkReviewQueueFor,
  placeHomeworkReviewRows,
  queueAfterOutlineRemoval,
  queueAfterPlanReview,
} from '@/lib/students/homework-review'
import {
  cancelClassOccurrence,
  endStudentClassSession,
  eraseClassOccurrence,
  generateScheduledClassesWindow,
  moveClassOccurrence,
  saveClassPlanItemOutcomes,
  saveTeacherWeeklyScheduleConfig,
  startStudentClassSession,
  updateStudentClassPrep,
  upsertStudentClassSession,
} from '@/lib/students/selectors'
import type { ClassPlanItem } from '@/lib/students/class-plan-item'
import type { StudentClassSession, StudentRecord } from '@/lib/types'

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

const ASSIGNED_AT = '2026-12-01T10:00:00.000Z'
const LATER_AT = '2026-12-02T10:00:00.000Z'

function student(id: string, name: string): StudentRecord {
  return {
    id,
    name,
    createdAt: ASSIGNED_AT,
    updatedAt: ASSIGNED_AT,
    assignedQuizIds: [],
  }
}

function session(id: string, status: StudentClassSession['status'], when: string, planItems?: ClassPlanItem[]): StudentClassSession {
  return {
    id,
    title: 'Class',
    scheduledFor: when,
    durationMin: 45,
    status,
    goals: [],
    activities: [],
    plannedVocabulary: [],
    introducedWords: [],
    practicedWords: [],
    reviewedWords: [],
    learnedWords: [],
    vocabularyReviewPlan: [],
    practiceItems: [],
    ...(planItems ? { planItems } : {}),
    createdAt: ASSIGNED_AT,
    updatedAt: ASSIGNED_AT,
  }
}

function assignment(
  id: string,
  studentId: string,
  overrides: Partial<HomeworkAssignment> = {},
): HomeworkAssignment {
  const assignedInSessionId = id.slice('hwa_'.length)
  return {
    id,
    studentId,
    assignedInSessionId,
    description: `Homework ${id}`,
    status: 'assigned',
    assignedAt: ASSIGNED_AT,
    ...overrides,
  }
}

function reviewItems(rows: readonly StudentClassSession[] | undefined) {
  return (rows ?? []).flatMap((row) => (row.planItems ?? []).filter((item) => item.source === 'homework_review'))
}

beforeEach(() => {
  const storage = new LocalStorageMock()
  Object.defineProperty(globalThis, 'localStorage', { value: storage, writable: true, configurable: true })
  Object.defineProperty(globalThis, 'window', { value: { localStorage: storage }, writable: true, configurable: true })
})

describe('homework review placement', () => {
  it('adds one stable row per outstanding assignment and does not add it twice', () => {
    const first = assignment('hwa_class-a', 'student-1', { description: 'Read page 2', assignedAt: ASSIGNED_AT })
    const second = assignment('hwa_class-b', 'student-1', { description: 'Write three sentences', assignedAt: LATER_AT })
    const planned = session('class-next', 'planned', '2026-12-20T10:00:00.000Z')
    const placed = placeHomeworkReviewRows({
      sessions: [planned],
      assignments: [second, first],
      queue: undefined,
    })
    expect(placed.changed).toBe(true)
    expect(placed.sessions[0]?.status).toBe('prepared')
    expect(placed.sessions[0]?.planItems?.map((item) => item.id)).toEqual([
      homeworkReviewPlanItemId(first.id),
      homeworkReviewPlanItemId(second.id),
    ])
    expect(placed.sessions[0]?.planItems?.[0]).toMatchObject({
      source: 'homework_review',
      homeworkAssignmentId: first.id,
      status: 'not_started',
      label: 'Read page 2',
    })
    const again = placeHomeworkReviewRows({
      sessions: placed.sessions,
      assignments: [first, second],
      queue: undefined,
    })
    expect(again.changed).toBe(false)
    expect(again.sessions[0]?.planItems).toHaveLength(2)
  })

  it('leaves a completed class unchanged and skips closed assignments', () => {
    const history = session('class-old', 'completed', '2026-12-10T10:00:00.000Z', [
      {
        id: 'plan-story',
        label: 'Story',
        source: 'teacher',
        status: 'completed',
        activityType: 'practice',
      },
    ])
    const next = session('class-next', 'planned', '2026-12-20T10:00:00.000Z')
    const reviewed = assignment('hwa_class-old', 'student-1', { status: 'reviewed', completion: 'completed' })
    const closed = placeHomeworkReviewRows({
      sessions: [history, next],
      assignments: [reviewed, assignment('hwa_class-x', 'student-1', { status: 'not_completed' })],
    })
    expect(closed.changed).toBe(false)
    expect(closed.sessions[0]).toBe(history)
    expect(reviewItems(closed.sessions)).toEqual([])

    const stillAssigned = assignment('hwa_class-old', 'student-1')
    const moved = placeHomeworkReviewRows({
      sessions: [history, next],
      assignments: [stillAssigned],
    })
    expect(moved.sessions[0]).toBe(history)
    expect(moved.sessions[1]?.planItems?.map((item) => item.homeworkAssignmentId)).toEqual(['hwa_class-old'])
  })

  it('does not reinsert a dismissed assignment and does reinsert a postponed one once', () => {
    const next = session('class-next', 'planned', '2026-12-20T10:00:00.000Z')
    const row = assignment('hwa_class-a', 'student-1')
    expect(homeworkReviewQueueFor(row, { [row.id]: 'dismissed' })).toBe('dismissed')
    const dismissed = placeHomeworkReviewRows({
      sessions: [next],
      assignments: [row],
      queue: { [row.id]: 'dismissed' },
    })
    expect(dismissed.changed).toBe(false)
    expect(reviewItems(dismissed.sessions)).toEqual([])

    const postponed = placeHomeworkReviewRows({
      sessions: [next],
      assignments: [row],
      queue: { [row.id]: 'postponed' },
    })
    expect(postponed.sessions[0]?.planItems).toHaveLength(1)
    const second = placeHomeworkReviewRows({
      sessions: postponed.sessions,
      assignments: [row],
      queue: { [row.id]: 'postponed' },
    })
    expect(second.changed).toBe(false)
  })

  it('moves an unfinished row off a cancelled class and keeps a linked active row', () => {
    const review = {
      id: homeworkReviewPlanItemId('hwa_class-a'),
      label: 'Read page 2',
      source: 'homework_review' as const,
      status: 'not_started' as const,
      activityType: 'review',
      homeworkAssignmentId: 'hwa_class-a',
    }
    const cancelled = session('class-old', 'cancelled', '2026-12-10T10:00:00.000Z', [review])
    const next = session('class-next', 'planned', '2026-12-20T10:00:00.000Z')
    const moved = placeHomeworkReviewRows({
      sessions: [cancelled, next],
      assignments: [assignment('hwa_class-a', 'student-1', { description: 'Read page 2' })],
    })
    expect(reviewItems([moved.sessions[0]!])).toEqual([])
    expect(moved.sessions[1]?.planItems?.map((item) => item.id)).toEqual([review.id])

    const linked = placeHomeworkReviewRows({
      sessions: [
        session('class-early', 'planned', '2026-12-18T10:00:00.000Z'),
        session('class-later', 'prepared', '2026-12-25T10:00:00.000Z', [review]),
      ],
      assignments: [assignment('hwa_class-a', 'student-1')],
    })
    expect(linked.changed).toBe(false)
    expect(reviewItems([linked.sessions[0]!])).toEqual([])
    expect(reviewItems([linked.sessions[1]!])).toHaveLength(1)
  })

  it('keeps two students on their own assignments', () => {
    const next = session('class-next', 'planned', '2026-12-20T10:00:00.000Z')
    const one = placeHomeworkReviewRows({
      sessions: [next],
      assignments: [assignment('hwa_class-a', 'student-1', { description: 'Lina homework' })],
    })
    const two = placeHomeworkReviewRows({
      sessions: [session('class-other', 'planned', '2026-12-20T11:00:00.000Z')],
      assignments: [assignment('hwa_class-b', 'student-2', { description: 'Mei homework' })],
    })
    expect(one.sessions[0]?.planItems?.[0]?.homeworkAssignmentId).toBe('hwa_class-a')
    expect(two.sessions[0]?.planItems?.[0]?.homeworkAssignmentId).toBe('hwa_class-b')
  })

  it('marks outline removal as dismissed and a permanent skip as dismissed without a result', () => {
    const review: ClassPlanItem = {
      id: homeworkReviewPlanItemId('hwa_class-a'),
      label: 'Read page 2',
      source: 'homework_review',
      status: 'not_started',
      activityType: 'review',
      homeworkAssignmentId: 'hwa_class-a',
    }
    expect(queueAfterOutlineRemoval(undefined, [review], [])).toEqual({ 'hwa_class-a': 'dismissed' })
    expect(queueAfterOutlineRemoval(undefined, [review], [review])).toBeUndefined()
    const skipped = { ...review, status: 'skipped' as const, skipDisposition: 'permanent' as const }
    expect(queueAfterPlanReview(undefined, [skipped], [assignment('hwa_class-a', 'student-1')])).toEqual({
      'hwa_class-a': 'dismissed',
    })
    const deferred = { ...review, status: 'not_reached' as const }
    expect(queueAfterPlanReview(undefined, [deferred], [assignment('hwa_class-a', 'student-1')])).toEqual({
      'hwa_class-a': 'postponed',
    })
    const reviewed = assignment('hwa_class-a', 'student-1', { status: 'reviewed', completion: 'completed' })
    expect(queueAfterPlanReview({ 'hwa_class-a': 'postponed' }, [{ ...review, status: 'completed' }], [reviewed])).toBeUndefined()
  })
})

describe('homework review in class preparation', () => {
  function writeHomework(studentId: string, rows: HomeworkAssignment[]) {
    const store: HomeworkStore = {
      version: 1,
      byStudent: {
        [studentId]: { assignments: Object.fromEntries(rows.map((row) => [row.id, row])) },
      },
    }
    localStorage.setItem(HOMEWORK_BROWSER_KEY, JSON.stringify(store))
  }

  function readHomework(studentId: string, assignmentId: string): HomeworkAssignment | undefined {
    const raw = localStorage.getItem(HOMEWORK_BROWSER_KEY)
    if (!raw) return undefined
    const store = JSON.parse(raw) as HomeworkStore
    return store.byStudent[studentId]?.assignments[assignmentId]
  }

  function addClass(studentId: string, dayOffset: number, hour = 10) {
    const when = new Date()
    when.setDate(when.getDate() + dayOffset)
    when.setHours(hour, 0, 0, 0)
    const created = upsertStudentClassSession(studentId, {
      title: 'Class',
      scheduledFor: when.toISOString(),
      durationMin: 45,
    })
    if (!created.ok) throw new Error(created.error)
    return created.session.id
  }

  function rowsFor(studentId: string, sessionId?: string) {
    const record = getStudents().find((row) => row.id === studentId)
    const sessions = record?.scheduledClasses ?? []
    return reviewItems(sessionId ? sessions.filter((row) => row.id === sessionId) : sessions)
  }

  it('prepares the next class once, keeps the assignment, and survives a repeat and a reschedule', () => {
    saveStudents([student('student-1', 'Lina')])
    const homework = assignment('hwa_class-given', 'student-1', { description: 'Read page 2' })
    writeHomework('student-1', [homework])
    const classId = addClass('student-1', 3)
    expect(rowsFor('student-1', classId)).toHaveLength(1)
    expect(rowsFor('student-1', classId)[0]).toMatchObject({
      id: homeworkReviewPlanItemId(homework.id),
      homeworkAssignmentId: homework.id,
      source: 'homework_review',
    })
    expect(readHomework('student-1', homework.id)).toMatchObject({ status: 'assigned' })
    expect(readHomework('student-1', homework.id)).not.toHaveProperty('completion')

    const prepared = getStudents()[0]?.scheduledClasses?.find((row) => row.id === classId)
    const block = prepared?.prepTimeBlocks?.[0]
    expect(block).toBeTruthy()
    expect(
      updateStudentClassPrep('student-1', classId, {
        prepTimeBlocks: [{ ...block!, label: 'Check page 2' }],
      }).ok,
    ).toBe(true)
    expect(
      updateStudentClassPrep('student-1', classId, {
        prepTimeBlocks: [{ ...block!, label: 'Check page 2' }],
      }).ok,
    ).toBe(true)
    const edited = rowsFor('student-1', classId)
    expect(edited).toHaveLength(1)
    expect(edited[0]).toMatchObject({
      label: 'Check page 2',
      source: 'homework_review',
      homeworkAssignmentId: homework.id,
    })
    expect(readHomework('student-1', homework.id)?.status).toBe('assigned')

    saveTeacherWeeklyScheduleConfig({
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      startMinute: 8 * 60,
      endMinute: 20 * 60,
      slotMinutes: 30,
    })
    const later = new Date()
    later.setDate(later.getDate() + 12)
    later.setHours(0, 0, 0, 0)
    const moved = moveClassOccurrence('student-1', classId, later, 11 * 60, 45)
    expect(moved.ok).toBe(true)
    const afterMove = rowsFor('student-1', classId)
    expect(afterMove).toHaveLength(1)
    expect(afterMove[0]?.id).toBe(homeworkReviewPlanItemId(homework.id))
    generateScheduledClassesWindow(30)
    const activeHosts = (getStudents()[0]?.scheduledClasses ?? []).filter(
      (row) =>
        (row.status === 'planned' || row.status === 'prepared' || row.status === 'in_progress') &&
        (row.planItems ?? []).some((item) => item.homeworkAssignmentId === homework.id),
    )
    expect(activeHosts).toHaveLength(1)
  })

  it('does not bring back a row the teacher removed or skipped permanently', () => {
    saveStudents([student('student-1', 'Lina')])
    const homework = assignment('hwa_class-given', 'student-1', { description: 'Read page 2' })
    writeHomework('student-1', [homework])
    const early = addClass('student-1', 4, 9)
    const later = addClass('student-1', 11, 9)
    expect(rowsFor('student-1', early)).toHaveLength(1)
    expect(rowsFor('student-1', later)).toHaveLength(0)

    expect(updateStudentClassPrep('student-1', early, { prepTimeBlocks: [] }).ok).toBe(true)
    expect(getStudents()[0]?.homeworkReviewQueue).toEqual({ [homework.id]: 'dismissed' })
    expect(rowsFor('student-1')).toHaveLength(0)
    generateScheduledClassesWindow(30)
    expect(rowsFor('student-1')).toHaveLength(0)
    expect(readHomework('student-1', homework.id)).toMatchObject({ status: 'assigned' })
    expect(readHomework('student-1', homework.id)).not.toHaveProperty('completion')

    saveStudents([student('student-1', 'Lina')])
    writeHomework('student-1', [homework])
    const source = addClass('student-1', 5, 9)
    const following = addClass('student-1', 12, 9)
    expect(startStudentClassSession('student-1', source).ok).toBe(true)
    const reviewId = rowsFor('student-1', source)[0]?.id
    expect(reviewId).toBeTruthy()
    expect(
      saveClassPlanItemOutcomes('student-1', source, [
        { id: reviewId!, status: 'skipped', skipDisposition: 'permanent' },
      ]).ok,
    ).toBe(true)
    expect(endStudentClassSession('student-1', source, { planReviewCompleted: true }).ok).toBe(true)
    const finished = getStudents()[0]?.scheduledClasses?.find((row) => row.id === source)
    expect(finished?.planItems?.[0]).toMatchObject({ status: 'skipped', skipDisposition: 'permanent' })
    expect(rowsFor('student-1', following)).toHaveLength(0)
    expect(getStudents()[0]?.homeworkReviewQueue).toEqual({ [homework.id]: 'dismissed' })
    expect(readHomework('student-1', homework.id)?.status).toBe('assigned')
  })

  it('postpones a row that was not reached and leaves the finished class as it was', () => {
    saveStudents([student('student-1', 'Lina')])
    const homework = assignment('hwa_class-given', 'student-1', { description: 'Read page 2' })
    writeHomework('student-1', [homework])
    const source = addClass('student-1', 6, 9)
    const following = addClass('student-1', 13, 9)
    expect(startStudentClassSession('student-1', source).ok).toBe(true)
    const reviewId = rowsFor('student-1', source)[0]?.id ?? ''
    expect(saveClassPlanItemOutcomes('student-1', source, [{ id: reviewId, status: 'not_reached' }]).ok).toBe(true)
    const beforeEnd = getStudents()[0]?.scheduledClasses?.find((row) => row.id === source)
    expect(endStudentClassSession('student-1', source, { planReviewCompleted: true }).ok).toBe(true)
    const after = getStudents()[0]
    const finished = after?.scheduledClasses?.find((row) => row.id === source)
    expect(finished?.planItems?.map((item) => [item.id, item.status])).toEqual(beforeEnd?.planItems?.map((item) => [item.id, item.status]))
    expect(rowsFor('student-1', following).map((item) => item.id)).toEqual([reviewId])
    expect(after?.homeworkReviewQueue).toEqual({ [homework.id]: 'postponed' })
    expect(readHomework('student-1', homework.id)?.status).toBe('assigned')
  })

  it('cancels, erases, and keeps a second student separate', () => {
    saveStudents([student('student-1', 'Lina'), student('student-2', 'Mei')])
    const lina = assignment('hwa_class-lina', 'student-1', { description: 'Lina page' })
    const mei = assignment('hwa_class-mei', 'student-2', { description: 'Mei page' })
    const store: HomeworkStore = {
      version: 1,
      byStudent: {
        'student-1': { assignments: { [lina.id]: lina } },
        'student-2': { assignments: { [mei.id]: mei } },
      },
    }
    localStorage.setItem(HOMEWORK_BROWSER_KEY, JSON.stringify(store))
    const early = addClass('student-1', 4, 9)
    const later = addClass('student-1', 11, 9)
    const meiClass = addClass('student-2', 4, 11)
    expect(rowsFor('student-2', meiClass)[0]?.homeworkAssignmentId).toBe(mei.id)
    expect(rowsFor('student-1').every((row) => row.homeworkAssignmentId === lina.id)).toBe(true)

    expect(cancelClassOccurrence('student-1', early).ok).toBe(true)
    const afterCancel = getStudents().find((row) => row.id === 'student-1')
    expect(rowsFor('student-1', early)).toHaveLength(0)
    expect(afterCancel?.scheduledClasses?.find((row) => row.id === early)?.status).toBe('cancelled')
    expect(rowsFor('student-1', later)).toHaveLength(1)
    expect(getStudents().find((row) => row.id === 'student-2')?.homeworkReviewQueue).toBeUndefined()
    expect(readHomework('student-1', lina.id)?.status).toBe('assigned')

    expect(eraseClassOccurrence('student-1', later).ok).toBe(true)
    const replacement = addClass('student-1', 18, 9)
    expect(rowsFor('student-1', replacement)).toHaveLength(1)
    expect(readHomework('student-1', lina.id)?.status).toBe('assigned')
    expect(rowsFor('student-2', meiClass)).toHaveLength(1)
  })

  it('does not add a row when the assignment is already reviewed', () => {
    saveStudents([student('student-1', 'Lina')])
    writeHomework('student-1', [
      assignment('hwa_class-given', 'student-1', {
        status: 'reviewed',
        completion: 'completed',
        reviewedInSessionId: 'class-old',
      }),
    ])
    const classId = addClass('student-1', 3)
    expect(rowsFor('student-1', classId)).toHaveLength(0)
    const record = getStudents()[0]?.scheduledClasses?.find((row) => row.id === classId)
    expect(record?.planItems).toBeUndefined()
  })
})
