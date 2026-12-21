import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getStudents, saveStudents } from '@/lib/storage'
import type { ClassPlanItem } from '@/lib/students/class-plan-item'
import {
  latestClassPlanItems,
  listClassroomHomeworkReviewItems,
} from '@/lib/students/classroom-homework-review'
import { HOMEWORK_BROWSER_KEY, type HomeworkAssignment, type HomeworkStore } from '@/lib/students/homework'
import { homeworkReviewPlanItemId } from '@/lib/students/homework-review'
import {
  addHomeworkSuggestionPlanItem,
  STUDENT_LOCAL_DATA_CHANGED_EVENT,
} from '@/lib/students/selectors'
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

const AT = '2026-12-01T10:00:00.000Z'
const STUDENT = 'student-live'
const LIVE = 'class-live'

const dispatched: Event[] = []

beforeEach(() => {
  dispatched.length = 0
  const storage = new LocalStorageMock()
  Object.defineProperty(globalThis, 'localStorage', { value: storage, writable: true, configurable: true })
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: storage,
      dispatchEvent: vi.fn((event: Event) => {
        dispatched.push(event)
        return true
      }),
    },
    writable: true,
    configurable: true,
  })
})

function reviewRow(assignmentId: string, label: string): ClassPlanItem {
  return {
    id: homeworkReviewPlanItemId(assignmentId),
    label,
    source: 'homework_review',
    status: 'not_started',
    activityType: 'review',
    homeworkAssignmentId: assignmentId,
  }
}

function teacherRow(id: string, label: string): ClassPlanItem {
  return { id, label, source: 'teacher', status: 'not_started' }
}

function liveSession(planItems: ClassPlanItem[]): StudentClassSession {
  return {
    id: LIVE,
    title: 'Class',
    scheduledFor: '2026-12-20T10:00:00.000Z',
    durationMin: 45,
    status: 'in_progress',
    goals: [],
    activities: [],
    plannedVocabulary: [],
    introducedWords: [],
    practicedWords: [],
    reviewedWords: [],
    learnedWords: [],
    vocabularyReviewPlan: [],
    practiceItems: [],
    planItems,
    createdAt: AT,
    updatedAt: AT,
  }
}

function assignment(id: string, overrides: Partial<HomeworkAssignment> = {}): HomeworkAssignment {
  return {
    id,
    studentId: STUDENT,
    assignedInSessionId: id.slice('hwa_'.length),
    description: `Homework ${id}`,
    status: 'assigned',
    assignedAt: AT,
    ...overrides,
  }
}

function seed(planItems: ClassPlanItem[], rows: HomeworkAssignment[]) {
  const record: StudentRecord = {
    id: STUDENT,
    name: 'Lina',
    createdAt: AT,
    updatedAt: AT,
    assignedQuizIds: [],
    scheduledClasses: [liveSession(planItems)],
  }
  saveStudents([record])
  const store: HomeworkStore = {
    version: 1,
    byStudent: { [STUDENT]: { assignments: Object.fromEntries(rows.map((row) => [row.id, row])) } },
  }
  localStorage.setItem(HOMEWORK_BROWSER_KEY, JSON.stringify(store))
}

function storedSession(): StudentClassSession | undefined {
  return getStudents().find((row) => row.id === STUDENT)?.scheduledClasses?.find((row) => row.id === LIVE)
}

function storedAssignment(id: string): HomeworkAssignment | undefined {
  const store = JSON.parse(localStorage.getItem(HOMEWORK_BROWSER_KEY) ?? '{}') as HomeworkStore
  return store.byStudent?.[STUDENT]?.assignments[id]
}

describe('classroom homework review items', () => {
  it('lists nothing when the class has no homework review rows', () => {
    expect(listClassroomHomeworkReviewItems(null)).toEqual([])
    expect(listClassroomHomeworkReviewItems(undefined)).toEqual([])
    expect(listClassroomHomeworkReviewItems({})).toEqual([])
    expect(listClassroomHomeworkReviewItems(liveSession([teacherRow('plan-a', 'Story')]))).toEqual([])
  })

  it('lists one assignment from this class only', () => {
    const items = listClassroomHomeworkReviewItems(
      liveSession([teacherRow('plan-a', 'Story'), reviewRow('hwa_class-a', 'Unit 3 vocabulary')]),
    )
    expect(items).toEqual([
      { assignmentId: 'hwa_class-a', planItemId: homeworkReviewPlanItemId('hwa_class-a'), label: 'Unit 3 vocabulary' },
    ])
  })

  it('keeps several assignments in plan order, including ones with no work, without repeats', () => {
    const items = listClassroomHomeworkReviewItems(
      liveSession([
        reviewRow('hwa_class-b', 'Write three sentences'),
        teacherRow('plan-a', 'Story'),
        reviewRow('hwa_class-a', 'Read page 2'),
        { ...reviewRow('hwa_class-a', 'Read page 2 again'), id: 'duplicate-row' },
      ]),
    )
    expect(items.map((item) => item.assignmentId)).toEqual(['hwa_class-b', 'hwa_class-a'])
  })

  it('ignores a review row that has no assignment id', () => {
    const row: ClassPlanItem = { ...reviewRow('hwa_class-a', 'Broken'), homeworkAssignmentId: undefined }
    expect(listClassroomHomeworkReviewItems(liveSession([row]))).toEqual([])
  })
})

describe('adding a homework activity during the live class', () => {
  const review = reviewRow('hwa_class-a', 'Read page 2')

  function add(suggestionId = 'hwg_suggest01') {
    return addHomeworkSuggestionPlanItem(STUDENT, LIVE, {
      label: 'Practise past tense',
      objective: 'Use the verbs from page 2.',
      homeworkAssignmentId: 'hwa_class-a',
      homeworkAnalysisId: 'hwi_analysis01',
      homeworkSuggestionId: suggestionId,
    })
  }

  it('saves the activity on the live class, tells the classroom, and leaves everything else alone', () => {
    seed([review], [assignment('hwa_class-a')])
    expect(add()).toEqual({ ok: true })

    const session = storedSession()
    expect(session?.status).toBe('in_progress')
    expect(session?.planItems?.map((item) => item.id)).toContain(review.id)
    const added = session?.planItems?.find((item) => item.homeworkSuggestionId === 'hwg_suggest01')
    expect(added).toMatchObject({
      label: 'Practise past tense',
      source: 'ai',
      status: 'not_started',
      homeworkAssignmentId: 'hwa_class-a',
    })
    expect(session?.planItems?.find((item) => item.id === review.id)?.status).toBe('not_started')
    expect(session?.planItems?.some((item) => item.status === 'completed')).toBe(false)

    expect(storedAssignment('hwa_class-a')).toMatchObject({ status: 'assigned' })
    expect(storedAssignment('hwa_class-a')).not.toHaveProperty('completion')
    expect(getStudents()[0]?.homeworkReviewQueue).toBeUndefined()

    expect(dispatched).toHaveLength(1)
    expect(dispatched[0]?.type).toBe(STUDENT_LOCAL_DATA_CHANGED_EVENT)
    expect((dispatched[0] as CustomEvent<{ studentId?: string }>).detail?.studentId).toBe(STUDENT)
  })

  it('adds the same suggestion once', () => {
    seed([review], [assignment('hwa_class-a')])
    expect(add().ok).toBe(true)
    expect(add().ok).toBe(true)
    const rows = storedSession()?.planItems?.filter((item) => item.homeworkSuggestionId === 'hwg_suggest01')
    expect(rows).toHaveLength(1)
  })

  it('gives END CLASS the latest saved plan even when the session in hand is stale', () => {
    seed([review], [assignment('hwa_class-a')])
    const stale = liveSession([review])
    expect(latestClassPlanItems(STUDENT, stale).map((item) => item.id)).toEqual([review.id])

    expect(add().ok).toBe(true)
    const latest = latestClassPlanItems(STUDENT, stale)
    expect(latest).toHaveLength(2)
    expect(latest.map((item) => item.homeworkSuggestionId).filter(Boolean)).toEqual(['hwg_suggest01'])
    expect(latest.find((item) => item.id === review.id)?.status).toBe('not_started')
  })

  it('falls back to the session in hand when it is not saved', () => {
    const only = liveSession([review])
    expect(latestClassPlanItems('missing-student', only).map((item) => item.id)).toEqual([review.id])
  })
})
