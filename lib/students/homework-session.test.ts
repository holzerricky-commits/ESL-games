import { beforeEach, describe, expect, it } from 'vitest'
import { getStudents, saveStudents } from '@/lib/storage'
import {
  endStudentClassSession,
  getStudentProfileView,
  hardAutoEndStudentClassSession,
  startStudentClassSession,
  upsertStudentClassSession,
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

function seedStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  const nowIso = '2026-04-20T10:00:00.000Z'
  return {
    id: 'student-1',
    name: 'Lina',
    createdAt: nowIso,
    updatedAt: nowIso,
    assignedQuizIds: [],
    ...overrides,
  }
}

beforeEach(() => {
  const storage = new LocalStorageMock()
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    writable: true,
    configurable: true,
  })
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage },
    writable: true,
    configurable: true,
  })
})

function startLive(title: string, scheduledFor: string) {
  const created = upsertStudentClassSession('student-1', {
    title,
    scheduledFor,
    durationMin: 45,
  })
  if (!created.ok) throw new Error(created.error)
  const started = startStudentClassSession('student-1', created.session.id)
  if (!started.ok) throw new Error(started.error)
  return created.session.id
}

describe('homework on class finish', () => {
  it('keeps a teacher outcome through session sanitize and leaves a missing policy missing', () => {
    saveStudents([seedStudent()])
    const sessionId = startLive('Live', '2026-04-25T09:00')
    expect(
      endStudentClassSession('student-1', sessionId, {
        homeworkOutcome: { kind: 'none_explicit' },
      }).ok,
    ).toBe(true)
    const row = getStudentProfileView('student-1')?.scheduledClasses.find((session) => session.id === sessionId)
    expect(row?.status).toBe('completed')
    expect(row?.homeworkOutcome).toEqual({ kind: 'none_explicit' })
    expect(row?.planReviewCompletedAt).toBeUndefined()
    expect(getStudents()[0]?.homeworkPolicy).toBeUndefined()
  })

  it('saves a changed policy and an assignment outcome together', () => {
    saveStudents([seedStudent()])
    const sessionId = startLive('Live', '2026-04-25T09:00')
    expect(
      endStudentClassSession('student-1', sessionId, {
        homeworkOutcome: { kind: 'assigned', assignmentId: `hwa_${sessionId}` },
        homeworkPolicy: 'none',
      }).ok,
    ).toBe(true)
    const row = getStudentProfileView('student-1')?.scheduledClasses.find((session) => session.id === sessionId)
    expect(row?.homeworkOutcome).toEqual({ kind: 'assigned', assignmentId: `hwa_${sessionId}` })
    expect(getStudents()[0]?.homeworkPolicy).toBe('none')
  })

  it('drops a broken stored outcome and refuses a broken finish choice', () => {
    const nowIso = '2026-04-20T10:00:00.000Z'
    const broken: StudentClassSession = {
      id: 'class-broken',
      title: 'Done',
      scheduledFor: '2026-04-25T09:00:00.000Z',
      durationMin: 45,
      status: 'completed',
      goals: [],
      activities: [],
      plannedVocabulary: [],
      introducedWords: [],
      practicedWords: [],
      reviewedWords: [],
      learnedWords: [],
      homeworkOutcome: { kind: 'assigned' } as StudentClassSession['homeworkOutcome'],
      createdAt: nowIso,
      updatedAt: nowIso,
    }
    saveStudents([seedStudent({ scheduledClasses: [broken] })])
    const row = getStudentProfileView('student-1')?.scheduledClasses.find((session) => session.id === 'class-broken')
    expect(row?.homeworkOutcome).toBeUndefined()

    saveStudents([seedStudent()])
    const sessionId = startLive('Live', '2026-04-25T09:00')
    const refused = endStudentClassSession('student-1', sessionId, {
      homeworkOutcome: { kind: 'assigned', assignmentId: 'not-an-assignment' },
    })
    expect(refused).toEqual({ ok: false, error: 'That homework choice is not available.' })
    expect(getStudentProfileView('student-1')?.scheduledClasses.find((session) => session.id === sessionId)?.status).toBe(
      'in_progress',
    )
  })

  it('leaves the outcome unset when a class ends without the end-of-class dialog', () => {
    saveStudents([seedStudent()])
    const first = startLive('First', '2026-04-25T09:00')
    const second = upsertStudentClassSession('student-1', {
      title: 'Second',
      scheduledFor: '2026-04-26T09:00',
      durationMin: 45,
    })
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(startStudentClassSession('student-1', second.session.id).ok).toBe(true)
    const endedByStart = getStudentProfileView('student-1')?.scheduledClasses.find((session) => session.id === first)
    expect(endedByStart?.status).toBe('completed')
    expect(endedByStart?.homeworkOutcome).toBeUndefined()

    const auto = hardAutoEndStudentClassSession('student-1', second.session.id)
    expect(auto.ok).toBe(true)
    const endedByClock = getStudentProfileView('student-1')?.scheduledClasses.find(
      (session) => session.id === second.session.id,
    )
    expect(endedByClock?.status).toBe('completed')
    expect(endedByClock?.homeworkOutcome).toBeUndefined()
    expect(endedByClock?.planReviewCompletedAt).toBeUndefined()
  })
})
