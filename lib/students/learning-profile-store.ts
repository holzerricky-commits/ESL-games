import { getStudents, saveStudent } from '@/lib/storage'
import {
  LEARNING_PROFILE_ERRORS,
  type LearningProfileResult,
} from '@/lib/students/learning-profile'
import { notifyStudentLocalDataChanged } from '@/lib/students/selectors'
import type { StudentRecord } from '@/lib/types'

/**
 * Apply one profile change to one student and save it through the normal student path.
 * Only the four profile fields can change here; the change function gets the stored
 * record and returns the next one. A refused change saves nothing.
 */
export function applyLearningProfileChange(
  studentId: string,
  change: (student: StudentRecord, nowIso: string) => LearningProfileResult,
): { ok: true } | { ok: false; error: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Not available.' }
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return { ok: false, error: LEARNING_PROFILE_ERRORS.studentMissing }
  const result = change(student, new Date().toISOString())
  if (!result.ok) return result
  if (result.student === student) return { ok: true }
  try {
    saveStudent(result.student)
  } catch (error) {
    const message = error instanceof Error && error.message.trim() ? error.message : 'Could not save.'
    return { ok: false, error: message }
  }
  notifyStudentLocalDataChanged(studentId)
  return { ok: true }
}
