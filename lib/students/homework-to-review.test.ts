import { describe, expect, it } from 'vitest'
import type { ClassPlanItem } from '@/lib/students/class-plan-item'
import {
  HOMEWORK_VERSION,
  type HomeworkAssignment,
  type HomeworkFileRecord,
  type HomeworkStore,
  type HomeworkSubmissionRecord,
} from '@/lib/students/homework'
import { listHomeworkToReview } from '@/lib/students/homework-to-review'
import type { StudentClassSession, StudentRecord } from '@/lib/types'

const AT = '2026-12-01T10:00:00.000Z'

describe('homework to review', () => {
  it('keeps postponed out of the other groups and drops closed or empty work', () => {
    const store = storeFor({
      plain: assignment('hwa_plain0001', { submissions: [batch('hws_plain0001', '2026-12-17T09:00:00.000Z', [photo('hwf_plain001')], 'failed')] }),
      ready: assignment('hwa_ready0001', {
        submissions: [batch('hws_ready0001', '2026-12-17T08:00:00.000Z', [photo('hwf_ready001')], 'succeeded')],
        suggestionDecisions: { hwg_suggest1: 'rejected' },
        teacherReviewNote: 'Look at question 2',
      }),
      postponed: assignment('hwa_postp0001', {
        submissions: [batch('hws_postp0001', '2026-12-17T11:00:00.000Z', [photo('hwf_postp001')], 'succeeded')],
      }),
      dismissed: assignment('hwa_dismis001', {
        submissions: [batch('hws_dismis001', '2026-12-17T12:00:00.000Z', [photo('hwf_dismis01')], 'succeeded')],
      }),
      empty: assignment('hwa_empty0001'),
      reviewed: assignment('hwa_review001', {
        status: 'reviewed',
        submissions: [batch('hws_review001', '2026-12-17T07:00:00.000Z', [photo('hwf_review01')], 'succeeded')],
      }),
      newer: assignment('hwa_newer0001', {
        submissions: [
          batch('hws_older0001', '2026-12-16T09:00:00.000Z', [photo('hwf_older001')], 'succeeded'),
          batch('hws_newer0001', '2026-12-17T13:00:00.000Z', [photo('hwf_newer001'), photo('hwf_newer002')], 'failed'),
        ],
      }),
    })
    const student = person('stu_a', 'Ada', {
      homeworkReviewQueue: { hwa_postp0001: 'postponed', hwa_dismis001: 'dismissed' },
      scheduledClasses: [
        session('class-later', 'planned', '2026-12-20T10:00:00.000Z', reviewItem('hwa_plain0001')),
        session('class-soon', 'prepared', '2026-12-18T10:00:00.000Z', reviewItem('hwa_plain0001')),
        session('class-done', 'completed', '2026-12-10T10:00:00.000Z', reviewItem('hwa_ready0001')),
      ],
    })

    const list = listHomeworkToReview([student], store)

    expect(list.needsReading.map((row) => row.assignmentId)).toEqual(['hwa_newer0001', 'hwa_plain0001'])
    expect(list.ready.map((row) => row.assignmentId)).toEqual(['hwa_ready0001'])
    expect(list.postponed.map((row) => row.assignmentId)).toEqual(['hwa_postp0001'])
    expect(list.needsReading[0]?.fileCount).toBe(3)
    expect(list.needsReading.find((row) => row.assignmentId === 'hwa_plain0001')).toMatchObject({
      sessionId: 'class-soon',
      canAddToClass: true,
      studentName: 'Ada',
    })
    expect(list.ready[0]).toMatchObject({
      sessionId: 'class-14',
      canAddToClass: false,
      description: 'Page 12',
    })
    expect(list.postponed[0]?.group).toBe('postponed')
    expect([...list.needsReading, ...list.ready].some((row) => row.assignmentId === 'hwa_postp0001')).toBe(false)
  })

  it('leaves a postponed assignment with no files off the list', () => {
    const store = storeFor({
      postponed: assignment('hwa_postp0001'),
    })
    const list = listHomeworkToReview(
      [person('stu_a', 'Ada', { homeworkReviewQueue: { hwa_postp0001: 'postponed' } })],
      store,
    )
    expect(list.needsReading).toEqual([])
    expect(list.ready).toEqual([])
    expect(list.postponed).toEqual([])
  })
})

function storeFor(assignments: Record<string, HomeworkAssignment>): HomeworkStore {
  const byId: Record<string, HomeworkAssignment> = {}
  for (const assignment of Object.values(assignments)) byId[assignment.id] = assignment
  return {
    version: HOMEWORK_VERSION,
    byStudent: { stu_a: { assignments: byId } },
  }
}

function assignment(id: string, partial: Partial<HomeworkAssignment> = {}): HomeworkAssignment {
  return {
    id,
    studentId: 'stu_a',
    assignedInSessionId: 'class-14',
    description: 'Page 12',
    status: 'assigned',
    assignedAt: AT,
    ...partial,
  }
}

function photo(id: string): HomeworkFileRecord {
  return { id, originalName: `${id}.jpg`, mime: 'image/jpeg', byteSize: 10, uploadedAt: AT }
}

function batch(
  id: string,
  submittedAt: string,
  files: HomeworkFileRecord[],
  reading?: 'succeeded' | 'failed',
): HomeworkSubmissionRecord {
  return {
    id,
    submittedAt,
    uploadedBy: 'teacher',
    files,
    ...(reading
      ? {
          analyses: [
            {
              id: `hwi_${id.slice(4)}`,
              submissionId: id,
              createdAt: submittedAt,
              model: 'm',
              status: reading,
              ...(reading === 'failed' ? { error: 'Could not read' } : { result: { items: [], patterns: [], suggestions: [] } }),
            },
          ],
        }
      : {}),
  }
}

function person(id: string, name: string, partial: Partial<StudentRecord> = {}): StudentRecord {
  return {
    id,
    name,
    createdAt: AT,
    updatedAt: AT,
    assignedQuizIds: [],
    ...partial,
  }
}

function session(
  id: string,
  status: StudentClassSession['status'],
  scheduledFor: string,
  item: ClassPlanItem,
): StudentClassSession {
  return {
    id,
    title: 'Class',
    scheduledFor,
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
    planItems: [item],
    createdAt: AT,
    updatedAt: AT,
  }
}

function reviewItem(assignmentId: string): ClassPlanItem {
  return {
    id: `hwr_${assignmentId}`,
    label: 'Page 12',
    minutes: 5,
    objective: 'Review the homework.',
    activityType: 'review',
    source: 'homework_review',
    status: 'not_started',
    homeworkAssignmentId: assignmentId,
  }
}
