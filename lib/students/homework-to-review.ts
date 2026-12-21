/**
 * Derived Dashboard list of submitted homework that still needs the teacher.
 * Nothing here is stored. Postponed, dismissed, and assignment status stay as they are.
 */

import { resolveSessionPlanFields } from '@/lib/students/class-plan-item'
import { latestSucceededAnalysis } from '@/lib/students/homework-analysis'
import type { HomeworkAssignment, HomeworkStore, HomeworkSubmissionRecord } from '@/lib/students/homework'
import { homeworkReviewQueueFor } from '@/lib/students/homework-review'
import { classCanReceiveHomeworkActivity } from '@/lib/students/homework-review-presentation'
import type { StudentClassSession, StudentRecord } from '@/lib/types'

export type HomeworkToReviewGroup = 'needs_reading' | 'ready' | 'postponed'

export type HomeworkToReviewRow = {
  studentId: string
  studentName: string
  avatarUrl?: string
  assignmentId: string
  description: string
  fileCount: number
  group: HomeworkToReviewGroup
  submittedAt: string
  sessionId: string
  canAddToClass: boolean
}

export type HomeworkToReviewList = {
  needsReading: HomeworkToReviewRow[]
  ready: HomeworkToReviewRow[]
  postponed: HomeworkToReviewRow[]
}

export function listHomeworkToReview(
  students: readonly StudentRecord[],
  store: HomeworkStore,
): HomeworkToReviewList {
  const rows: HomeworkToReviewRow[] = []
  for (const student of students) {
    const assignments = store.byStudent[student.id]?.assignments
    if (!assignments) continue
    for (const assignment of Object.values(assignments)) {
      const row = reviewRow(student, assignment)
      if (row) rows.push(row)
    }
  }
  rows.sort(byNewestSubmission)
  return {
    needsReading: rows.filter((row) => row.group === 'needs_reading'),
    ready: rows.filter((row) => row.group === 'ready'),
    postponed: rows.filter((row) => row.group === 'postponed'),
  }
}

export function homeworkToReviewIsEmpty(list: HomeworkToReviewList): boolean {
  return list.needsReading.length === 0 && list.ready.length === 0 && list.postponed.length === 0
}

function reviewRow(student: StudentRecord, assignment: HomeworkAssignment): HomeworkToReviewRow | null {
  if (assignment.status !== 'assigned') return null
  const submissions = (assignment.submissions ?? []).filter((submission) => submission.files.length > 0)
  if (submissions.length === 0) return null
  const mark = homeworkReviewQueueFor(assignment, student.homeworkReviewQueue)
  if (mark === 'dismissed' || mark == null) return null
  const newest = [...submissions].sort(bySubmitted)[0]
  if (!newest) return null
  const host = hostSession(student.scheduledClasses, assignment.id)
  const group: HomeworkToReviewGroup =
    mark === 'postponed' ? 'postponed' : latestSucceededAnalysis(newest) ? 'ready' : 'needs_reading'
  return {
    studentId: student.id,
    studentName: student.name.trim() || 'Student',
    ...(student.avatarUrl ? { avatarUrl: student.avatarUrl } : {}),
    assignmentId: assignment.id,
    description: assignment.description.trim() || 'Homework',
    fileCount: submissions.reduce((sum, submission) => sum + submission.files.length, 0),
    group,
    submittedAt: newest.submittedAt,
    sessionId: host?.id ?? assignment.assignedInSessionId,
    canAddToClass: host != null && classCanReceiveHomeworkActivity(host.status),
  }
}

function hostSession(
  sessions: readonly StudentClassSession[] | undefined,
  assignmentId: string,
): StudentClassSession | null {
  const open = [...(sessions ?? [])]
    .filter((session) => classCanReceiveHomeworkActivity(session.status))
    .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor) || a.id.localeCompare(b.id))
  return open.find((session) => holdsAssignment(session, assignmentId)) ?? null
}

function holdsAssignment(session: StudentClassSession, assignmentId: string): boolean {
  const items = resolveSessionPlanFields(session).planItems ?? []
  return items.some((item) => item.homeworkAssignmentId === assignmentId)
}

function byNewestSubmission(a: HomeworkToReviewRow, b: HomeworkToReviewRow): number {
  const time = b.submittedAt.localeCompare(a.submittedAt)
  if (time !== 0) return time
  return a.assignmentId < b.assignmentId ? -1 : a.assignmentId > b.assignmentId ? 1 : 0
}

function bySubmitted(a: HomeworkSubmissionRecord, b: HomeworkSubmissionRecord): number {
  const time = b.submittedAt.localeCompare(a.submittedAt)
  if (time !== 0) return time
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
}
