import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getStudents, saveStudents } from '@/lib/storage'
import {
  addedHomeworkSuggestionIds,
  canRemoveAddedHomeworkItem,
  listClassCardPlanRows,
} from '@/lib/students/class-card-plan'
import type { ClassPlanItem } from '@/lib/students/class-plan-item'
import { latestClassPlanItems } from '@/lib/students/classroom-homework-review'
import { HOMEWORK_BROWSER_KEY, type HomeworkAssignment, type HomeworkStore } from '@/lib/students/homework'
import { homeworkReviewPlanItemId } from '@/lib/students/homework-review'
import {
  addHomeworkSuggestionPlanItem,
  removeHomeworkSuggestionPlanItem,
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
const STUDENT = 'student-card'
const NEXT = 'class-next'
const OTHER = 'class-other'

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

function teacherRow(id: string, label: string, extra: Partial<ClassPlanItem> = {}): ClassPlanItem {
  return { id, label, source: 'teacher', status: 'not_started', ...extra }
}

function session(
  id: string,
  planItems: ClassPlanItem[],
  status: StudentClassSession['status'] = 'planned',
): StudentClassSession {
  return {
    id,
    title: 'Class',
    scheduledFor: '2026-12-20T10:00:00.000Z',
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
    ...(planItems.length ? { planItems } : {}),
    createdAt: AT,
    updatedAt: AT,
  }
}

function assignment(id: string, overrides: Partial<HomeworkAssignment> = {}): HomeworkAssignment {
  return {
    id,
    studentId: STUDENT,
    assignedInSessionId: 'class-earlier',
    description: `Homework ${id}`,
    status: 'assigned',
    assignedAt: AT,
    ...overrides,
  }
}

function seed(sessions: StudentClassSession[], rows: HomeworkAssignment[] = [assignment('hwa_one')]) {
  const record: StudentRecord = {
    id: STUDENT,
    name: 'Lina',
    createdAt: AT,
    updatedAt: AT,
    assignedQuizIds: [],
    scheduledClasses: sessions,
  }
  saveStudents([record])
  const store: HomeworkStore = {
    version: 1,
    byStudent: { [STUDENT]: { assignments: Object.fromEntries(rows.map((row) => [row.id, row])) } },
  }
  localStorage.setItem(HOMEWORK_BROWSER_KEY, JSON.stringify(store))
}

function stored(classId: string): StudentClassSession | undefined {
  return getStudents().find((row) => row.id === STUDENT)?.scheduledClasses?.find((row) => row.id === classId)
}

function add(classId: string, suggestionId: string, label: string) {
  return addHomeworkSuggestionPlanItem(STUDENT, classId, {
    label,
    objective: 'Practise it.',
    homeworkAssignmentId: 'hwa_one',
    homeworkAnalysisId: 'hwi_analysis01',
    homeworkSuggestionId: suggestionId,
  })
}

function addedId(classId: string, suggestionId: string): string {
  const row = stored(classId)?.planItems?.find((item) => item.homeworkSuggestionId === suggestionId)
  if (!row) throw new Error('Added row not found')
  return row.id
}

describe('class card plan rows', () => {
  it('lists nothing for a class with no plan', () => {
    expect(listClassCardPlanRows(null)).toEqual([])
    expect(listClassCardPlanRows(session(NEXT, []))).toEqual([])
  })

  it('shows an added activity on its own class and not on another class', () => {
    seed([session(NEXT, [teacherRow('plan-a', 'Story')]), session(OTHER, [teacherRow('plan-b', 'Song')])])
    expect(add(NEXT, 'hwg_added001', 'Practise past tense').ok).toBe(true)
    expect(listClassCardPlanRows(stored(NEXT)).map((row) => row.label)).toEqual(['Story', 'Practise past tense'])
    expect(listClassCardPlanRows(stored(OTHER)).map((row) => row.label)).toEqual(['Song'])
  })

  it('keeps plan order and the existing rows when several activities are added', () => {
    seed([session(NEXT, [teacherRow('plan-a', 'Story'), teacherRow('plan-b', 'Song')])])
    add(NEXT, 'hwg_added001', 'First added')
    add(NEXT, 'hwg_added002', 'Second added')
    expect(listClassCardPlanRows(stored(NEXT)).map((row) => row.label)).toEqual([
      'Story',
      'Song',
      'First added',
      'Second added',
    ])
  })

  it('lists a homework review row and a carried item once each, in plan position', () => {
    const rows = listClassCardPlanRows(
      session(NEXT, [
        teacherRow('plan-a', 'Story'),
        reviewRow('hwa_one', 'Read page 2'),
        { ...reviewRow('hwa_one', 'Read page 2 again'), id: 'duplicate-review' },
        teacherRow('plan-c', 'Unfinished song', { carriedFromSessionId: 'class-earlier' }),
        teacherRow('plan-c', 'Unfinished song'),
      ]),
    )
    expect(rows.map((row) => row.label)).toEqual(['Story', 'Read page 2', 'Unfinished song'])
    expect(rows[1]?.homeworkReviewAssignmentId).toBe('hwa_one')
    expect(rows[0]?.homeworkReviewAssignmentId).toBeUndefined()
    expect(rows[2]).toMatchObject({ carriedOver: true, removable: false })
  })

  it('adds the same suggestion once', () => {
    seed([session(NEXT, [teacherRow('plan-a', 'Story')])])
    add(NEXT, 'hwg_added001', 'Practise past tense')
    add(NEXT, 'hwg_added001', 'Practise past tense')
    expect(listClassCardPlanRows(stored(NEXT)).filter((row) => row.addedFromHomework)).toHaveLength(1)
  })

  it('tells the page to refresh when an activity is added or removed', () => {
    seed([session(NEXT, [teacherRow('plan-a', 'Story')])])
    add(NEXT, 'hwg_added001', 'Practise past tense')
    expect(dispatched.map((event) => event.type)).toEqual([STUDENT_LOCAL_DATA_CHANGED_EVENT])
    expect((dispatched[0] as CustomEvent<{ studentId?: string }>).detail?.studentId).toBe(STUDENT)
    removeHomeworkSuggestionPlanItem(STUDENT, NEXT, addedId(NEXT, 'hwg_added001'))
    expect(dispatched.map((event) => event.type)).toEqual([
      STUDENT_LOCAL_DATA_CHANGED_EVENT,
      STUDENT_LOCAL_DATA_CHANGED_EVENT,
    ])
  })
})

describe('removing an added activity before class', () => {
  it('drops only that row and leaves homework, suggestions, readings and the queue alone', () => {
    const analysisRecord = {
      id: 'hwi_analysis01',
      submissionId: 'hws_one00001',
      createdAt: AT,
      model: 'gemini-test',
      status: 'succeeded' as const,
      result: {
        items: [],
        patterns: [],
        suggestions: [{ id: 'hwg_added001', label: 'Practise past tense', detail: 'Do it.' }],
      },
    }
    const withWork = assignment('hwa_one', {
      suggestionDecisions: { hwg_added001: 'accepted' },
      submissions: [
        {
          id: 'hws_one00001',
          submittedAt: AT,
          uploadedBy: 'teacher',
          files: [{ id: 'hwf_one00001', originalName: 'p.jpg', mime: 'image/jpeg', byteSize: 10, uploadedAt: AT }],
          analyses: [analysisRecord],
        },
      ],
    })
    seed([session(NEXT, [teacherRow('plan-a', 'Story'), reviewRow('hwa_one', 'Read page 2')])], [withWork])
    add(NEXT, 'hwg_added001', 'Practise past tense')
    const homeworkBefore = localStorage.getItem(HOMEWORK_BROWSER_KEY)
    const queueBefore = JSON.stringify(getStudents()[0]?.homeworkReviewQueue ?? null)

    expect(removeHomeworkSuggestionPlanItem(STUDENT, NEXT, addedId(NEXT, 'hwg_added001'))).toEqual({ ok: true })

    expect(listClassCardPlanRows(stored(NEXT)).map((row) => row.label)).toEqual(['Story', 'Read page 2'])
    expect(localStorage.getItem(HOMEWORK_BROWSER_KEY)).toBe(homeworkBefore)
    const store = JSON.parse(homeworkBefore ?? '{}') as HomeworkStore
    const kept = store.byStudent?.[STUDENT]?.assignments.hwa_one
    expect(kept?.status).toBe('assigned')
    expect(kept?.suggestionDecisions).toEqual({ hwg_added001: 'accepted' })
    expect(kept?.submissions?.[0]?.analyses?.[0]?.result?.suggestions?.[0]?.id).toBe('hwg_added001')
    expect(JSON.stringify(getStudents()[0]?.homeworkReviewQueue ?? null)).toBe(queueBefore)
  })

  it('only removes from the chosen class', () => {
    seed([session(NEXT, []), session(OTHER, [])])
    add(NEXT, 'hwg_added001', 'Practise past tense')
    add(OTHER, 'hwg_added001', 'Practise past tense')
    removeHomeworkSuggestionPlanItem(STUDENT, NEXT, addedId(NEXT, 'hwg_added001'))
    expect(stored(NEXT)?.planItems ?? []).toHaveLength(0)
    expect(stored(OTHER)?.planItems).toHaveLength(1)
  })

  it('does not remove a carried-over, ordinary, in-progress or completed row', () => {
    const carried = teacherRow('plan-carried', 'Unfinished', {
      homeworkSuggestionId: 'hwg_carried01',
      carriedFromSessionId: 'class-earlier',
    })
    const ordinary = teacherRow('plan-a', 'Story')
    const added = teacherRow('plan-added', 'Added', { homeworkSuggestionId: 'hwg_added001' })
    seed([
      session(NEXT, [carried, ordinary, added]),
      session('class-live', [added], 'in_progress'),
      session('class-done', [added], 'completed'),
    ])
    expect(removeHomeworkSuggestionPlanItem(STUDENT, NEXT, 'plan-carried').ok).toBe(false)
    expect(removeHomeworkSuggestionPlanItem(STUDENT, NEXT, 'plan-a').ok).toBe(false)
    expect(removeHomeworkSuggestionPlanItem(STUDENT, 'class-live', 'plan-added').ok).toBe(false)
    expect(removeHomeworkSuggestionPlanItem(STUDENT, 'class-done', 'plan-added').ok).toBe(false)
    expect(removeHomeworkSuggestionPlanItem(STUDENT, NEXT, 'missing').ok).toBe(false)
    expect(stored(NEXT)?.planItems).toHaveLength(3)
    expect(stored('class-live')?.planItems).toHaveLength(1)
    expect(stored('class-done')?.planItems).toHaveLength(1)
    expect(dispatched).toHaveLength(0)
  })

  it('marks only added, uncarried rows on planned or prepared classes as removable', () => {
    const added = { homeworkSuggestionId: 'hwg_added001' }
    expect(canRemoveAddedHomeworkItem(added, 'planned')).toBe(true)
    expect(canRemoveAddedHomeworkItem(added, 'prepared')).toBe(true)
    expect(canRemoveAddedHomeworkItem(added, 'in_progress')).toBe(false)
    expect(canRemoveAddedHomeworkItem(added, 'completed')).toBe(false)
    expect(canRemoveAddedHomeworkItem({}, 'planned')).toBe(false)
    expect(canRemoveAddedHomeworkItem({ ...added, carriedFromSessionId: 'x' }, 'planned')).toBe(false)
  })
})

describe('added suggestion feedback', () => {
  it('lists added suggestion ids and drops them after removal', () => {
    seed([session(NEXT, [teacherRow('plan-a', 'Story')])])
    expect(addedHomeworkSuggestionIds(stored(NEXT)).size).toBe(0)
    add(NEXT, 'hwg_added001', 'Practise past tense')
    expect([...addedHomeworkSuggestionIds(stored(NEXT))]).toEqual(['hwg_added001'])
    removeHomeworkSuggestionPlanItem(STUDENT, NEXT, addedId(NEXT, 'hwg_added001'))
    expect(addedHomeworkSuggestionIds(stored(NEXT)).size).toBe(0)
    expect(addedHomeworkSuggestionIds(null).size).toBe(0)
  })
})

describe('END CLASS plan', () => {
  it('includes the added activity and drops it again after removal', () => {
    seed([session(NEXT, [teacherRow('plan-a', 'Story')], 'prepared')])
    const stale = session(NEXT, [teacherRow('plan-a', 'Story')], 'prepared')
    add(NEXT, 'hwg_added001', 'Practise past tense')
    expect(latestClassPlanItems(STUDENT, stale).map((item) => item.label)).toEqual(['Story', 'Practise past tense'])
    removeHomeworkSuggestionPlanItem(STUDENT, NEXT, addedId(NEXT, 'hwg_added001'))
    expect(latestClassPlanItems(STUDENT, stale).map((item) => item.label)).toEqual(['Story'])
  })
})
