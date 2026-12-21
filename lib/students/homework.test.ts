import { describe, expect, it } from 'vitest'
import {
  applyHomeworkAnalysis,
  applyHomeworkFile,
  applyHomeworkReview,
  applyHomeworkTeacherDecision,
  applyHomeworkWrap,
  defaultHomeworkWrapDraft,
  emptyHomeworkStore,
  HOMEWORK_ERRORS,
  homeworkAssignmentIdForSession,
  homeworkPolicyToSave,
  parseHomeworkDocument,
  parseHomeworkPolicy,
  readHomeworkPolicy,
  sanitizeHomeworkOutcome,
  validateHomeworkWrapDraft,
  type HomeworkStore,
} from '@/lib/students/homework'

const NOW = '2026-12-17T15:00:00.000Z'
const LATER = '2026-12-17T16:00:00.000Z'
const SESSION = 'class-14'
const ASSIGNMENT_ID = 'hwa_class-14'

function wrap(store: HomeworkStore, body: Record<string, unknown>, now = NOW) {
  return applyHomeworkWrap(store, { action: 'wrap', studentId: 'stu_a', sessionId: SESSION, ...body }, { now })
}

describe('homework policy', () => {
  it('reads a missing policy as optional and rejects a bad value', () => {
    expect(readHomeworkPolicy(undefined)).toBe('optional')
    expect(readHomeworkPolicy(null)).toBe('optional')
    expect(readHomeworkPolicy('')).toBe('optional')
    expect(readHomeworkPolicy('regular')).toBe('regular')
    expect(parseHomeworkPolicy('weekly')).toEqual({ ok: false, error: HOMEWORK_ERRORS.policy })
    expect(parseHomeworkPolicy(undefined)).toEqual({ ok: false, error: HOMEWORK_ERRORS.policy })
    expect(parseHomeworkPolicy('none')).toEqual({ ok: true, policy: 'none' })
  })

  it('does not write the optional default onto a student who has no policy yet', () => {
    expect(homeworkPolicyToSave(undefined, 'optional')).toBeUndefined()
    expect(homeworkPolicyToSave(undefined, 'regular')).toBe('regular')
    expect(homeworkPolicyToSave('none', 'optional')).toBe('optional')
    expect(homeworkPolicyToSave('regular', 'regular')).toBeUndefined()
    expect(homeworkPolicyToSave('weekly', 'optional')).toBe('optional')
  })
})

describe('homework wrap', () => {
  it('uses one assignment id per session', () => {
    expect(homeworkAssignmentIdForSession(SESSION)).toBe(ASSIGNMENT_ID)
    expect(homeworkAssignmentIdForSession('  class-14  ')).toBe(ASSIGNMENT_ID)
    expect(homeworkAssignmentIdForSession('')).toBeNull()
    expect(homeworkAssignmentIdForSession('class::14')).toBeNull()
  })

  it('marks an exception only when the policy is none', () => {
    const none = wrap(emptyHomeworkStore(), { policy: 'none', choice: 'assigned', description: 'Page 12' })
    const regular = wrap(emptyHomeworkStore(), { policy: 'regular', choice: 'assigned', description: 'Page 12' })
    const optional = wrap(emptyHomeworkStore(), { policy: 'optional', choice: 'assigned', description: 'Page 12' })
    expect(none.ok && regular.ok && optional.ok).toBe(true)
    if (!none.ok || !regular.ok || !optional.ok) return
    expect(none.assignment).toMatchObject({
      id: ASSIGNMENT_ID,
      status: 'assigned',
      policyException: true,
      description: 'Page 12',
    })
    expect(none.assignment).not.toHaveProperty('submission')
    expect(regular.assignment).not.toHaveProperty('policyException')
    expect(optional.assignment).not.toHaveProperty('policyException')
    expect(none.outcome).toEqual({ kind: 'assigned', assignmentId: ASSIGNMENT_ID })
  })

  it('updates the same row on a retry and removes it when the choice is no homework or later', () => {
    const first = wrap(emptyHomeworkStore(), { policy: 'optional', choice: 'assigned', description: 'Read the story' })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    const second = wrap(first.store, { policy: 'optional', choice: 'assigned', description: 'Read story 2' }, LATER)
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(Object.keys(second.store.byStudent.stu_a?.assignments ?? {})).toEqual([ASSIGNMENT_ID])
    expect(second.assignment).toMatchObject({ description: 'Read story 2', assignedAt: NOW, status: 'assigned' })

    const cleared = wrap(second.store, { policy: 'optional', choice: 'none_explicit' })
    expect(cleared.ok).toBe(true)
    if (!cleared.ok) return
    expect(cleared.store.byStudent.stu_a).toBeUndefined()
    expect(cleared.outcome).toEqual({ kind: 'none_explicit' })
    expect(cleared.assignment).toBeNull()

    const again = wrap(second.store, { policy: 'regular', choice: 'assigned', description: 'Words' })
    expect(again.ok).toBe(true)
    if (!again.ok) return
    const deferred = wrap(again.store, { policy: 'optional', choice: 'deferred' })
    expect(deferred.ok).toBe(true)
    if (!deferred.ok) return
    expect(deferred.store.byStudent.stu_a).toBeUndefined()
    expect(deferred.outcome).toEqual({ kind: 'deferred' })
  })

  it('refuses decide-later unless homework is optional, and refuses an empty assignment', () => {
    const before = emptyHomeworkStore()
    expect(wrap(before, { policy: 'regular', choice: 'deferred' })).toMatchObject({
      ok: false,
      error: HOMEWORK_ERRORS.deferredPolicy,
    })
    expect(wrap(before, { policy: 'none', choice: 'deferred' })).toMatchObject({
      ok: false,
      error: HOMEWORK_ERRORS.deferredPolicy,
    })
    expect(wrap(before, { policy: 'regular', choice: 'assigned', description: '   ' })).toMatchObject({
      ok: false,
      error: HOMEWORK_ERRORS.descriptionRequired,
    })
    expect(wrap(before, { policy: 'weekly', choice: 'assigned', description: 'Page 4' })).toMatchObject({
      ok: false,
      error: HOMEWORK_ERRORS.policy,
    })
    expect(before).toEqual(emptyHomeworkStore())
  })

  it('does not invent a submission or a second row for another class', () => {
    const first = wrap(emptyHomeworkStore(), { policy: 'optional', choice: 'assigned', description: 'Story' })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    const other = applyHomeworkWrap(
      first.store,
      {
        action: 'wrap',
        studentId: 'stu_a',
        sessionId: 'class-15',
        policy: 'optional',
        choice: 'assigned',
        description: 'Workbook',
      },
      { now: LATER },
    )
    expect(other.ok).toBe(true)
    if (!other.ok) return
    expect(Object.keys(other.store.byStudent.stu_a?.assignments ?? {}).sort()).toEqual([
      'hwa_class-14',
      'hwa_class-15',
    ])
    expect(other.assignment).not.toHaveProperty('submission')
    expect(other.assignment).not.toHaveProperty('dueAt')
    expect(other.assignment).not.toHaveProperty('curriculumRef')
  })
})

describe('homework outcome sanitize', () => {
  it('keeps a valid outcome and drops a broken one', () => {
    expect(sanitizeHomeworkOutcome({ kind: 'none_explicit', note: 'extra' })).toEqual({ kind: 'none_explicit' })
    expect(sanitizeHomeworkOutcome({ kind: 'deferred' })).toEqual({ kind: 'deferred' })
    expect(sanitizeHomeworkOutcome({ kind: 'assigned', assignmentId: ' hwa_class-14 ' })).toEqual({
      kind: 'assigned',
      assignmentId: ASSIGNMENT_ID,
    })
    expect(sanitizeHomeworkOutcome(undefined)).toBeUndefined()
    expect(sanitizeHomeworkOutcome({ kind: 'assigned' })).toBeUndefined()
    expect(sanitizeHomeworkOutcome({ kind: 'assigned', assignmentId: 'class-14' })).toBeUndefined()
    expect(sanitizeHomeworkOutcome({ kind: 'forgot' })).toBeUndefined()
  })
})

describe('homework document', () => {
  it('keeps a later status and a submission, and skips a broken row', () => {
    const loaded = parseHomeworkDocument({
      version: 1,
      byStudent: {
        stu_a: {
          assignments: {
            [ASSIGNMENT_ID]: {
              id: ASSIGNMENT_ID,
              studentId: 'stu_a',
              assignedInSessionId: SESSION,
              description: 'Story',
              status: 'reviewed',
              completion: 'completed',
              assignedAt: NOW,
              teacherReviewNote: 'Needed the first question repeated',
              submission: { submittedAt: LATER, text: 'Done' },
            },
            hwa_broken: { id: 'hwa_broken', description: '' },
          },
        },
      },
    })
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(loaded.store.byStudent.stu_a?.assignments[ASSIGNMENT_ID]).toMatchObject({
      status: 'reviewed',
      completion: 'completed',
      teacherReviewNote: 'Needed the first question repeated',
      submission: { submittedAt: LATER, text: 'Done' },
    })
    expect(loaded.store.byStudent.stu_a?.assignments.hwa_broken).toBeUndefined()
  })
})

describe('end-of-class homework draft', () => {
  it('starts optional and none on no homework, and regular on an empty assignment', () => {
    expect(defaultHomeworkWrapDraft('optional')).toEqual({
      policy: 'optional',
      choice: 'none_explicit',
      description: '',
    })
    expect(defaultHomeworkWrapDraft('none').choice).toBe('none_explicit')
    expect(defaultHomeworkWrapDraft('regular')).toEqual({
      policy: 'regular',
      choice: 'assigned',
      description: '',
    })
    expect(validateHomeworkWrapDraft(defaultHomeworkWrapDraft('regular'))).toMatchObject({
      ok: false,
      error: HOMEWORK_ERRORS.descriptionRequired,
    })
    expect(validateHomeworkWrapDraft(defaultHomeworkWrapDraft('optional'))).toEqual({
      ok: true,
      policy: 'optional',
      choice: { kind: 'none_explicit' },
    })
    expect(
      validateHomeworkWrapDraft({ policy: 'none', choice: 'assigned', description: 'One sentence' }),
    ).toEqual({
      ok: true,
      policy: 'none',
      choice: { kind: 'assigned', description: 'One sentence' },
    })
  })
})

describe('homework review record', () => {
  function assignedStore(): HomeworkStore {
    const wrapped = wrap(emptyHomeworkStore(), { policy: 'optional', choice: 'assigned', description: 'Read page 2' })
    if (!wrapped.ok) throw new Error(wrapped.error)
    return wrapped.store
  }

  it('sets reviewed and the student result on the same assignment', () => {
    const reviewed = applyHomeworkReview(assignedStore(), {
      action: 'review',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      sessionId: 'class-20',
      completion: 'not_completed',
    })
    expect(reviewed.ok).toBe(true)
    if (!reviewed.ok) return
    expect(reviewed.assignment).toMatchObject({
      id: ASSIGNMENT_ID,
      description: 'Read page 2',
      status: 'reviewed',
      completion: 'not_completed',
      reviewedInSessionId: 'class-20',
      assignedAt: NOW,
    })
    expect(Object.keys(reviewed.store.byStudent.stu_a?.assignments ?? {})).toEqual([ASSIGNMENT_ID])

    const again = applyHomeworkReview(reviewed.store, {
      action: 'review',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      sessionId: 'class-20',
      completion: 'not_completed',
    })
    expect(again.ok).toBe(true)
    if (!again.ok) return
    expect(again.store).toBe(reviewed.store)
  })

  it('refuses a missing assignment and does not review a closed one from another class', () => {
    const missing = applyHomeworkReview(emptyHomeworkStore(), {
      action: 'review',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      sessionId: 'class-20',
      completion: 'completed',
    })
    expect(missing).toMatchObject({ ok: false, error: HOMEWORK_ERRORS.reviewMissing })

    const reviewed = applyHomeworkReview(assignedStore(), {
      action: 'review',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      sessionId: 'class-20',
      completion: 'completed',
    })
    if (!reviewed.ok) throw new Error(reviewed.error)
    const otherClass = applyHomeworkReview(reviewed.store, {
      action: 'review',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      sessionId: 'class-21',
      completion: 'not_completed',
    })
    expect(otherClass).toMatchObject({ ok: false, error: HOMEWORK_ERRORS.reviewNotWaiting })
    expect(reviewed.store.byStudent.stu_a?.assignments[ASSIGNMENT_ID]?.status).toBe('reviewed')
    expect(reviewed.store.byStudent.stu_a?.assignments[ASSIGNMENT_ID]?.completion).toBe('completed')
  })
})

describe('homework submissions', () => {
  const file = {
    id: 'hwf_abcdefgh',
    originalName: 'page.jpg',
    mime: 'image/jpeg',
    byteSize: 1200,
    uploadedAt: LATER,
  }

  function assigned() {
    const wrapped = wrap(emptyHomeworkStore(), { policy: 'optional', choice: 'assigned', description: 'Read page 2' })
    if (!wrapped.ok) throw new Error(wrapped.error)
    return wrapped
  }

  it('keeps an old assignment that has no submissions', () => {
    const loaded = parseHomeworkDocument({
      version: 1,
      byStudent: {
        stu_a: {
          assignments: {
            [ASSIGNMENT_ID]: {
              id: ASSIGNMENT_ID,
              studentId: 'stu_a',
              assignedInSessionId: SESSION,
              description: 'Story',
              status: 'assigned',
              assignedAt: NOW,
            },
          },
        },
      },
    })
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(loaded.store.byStudent.stu_a?.assignments[ASSIGNMENT_ID]?.submissions).toBeUndefined()
  })

  it('appends a second submission without changing status or dropping the first', () => {
    const first = applyHomeworkFile(assigned().store, {
      action: 'file',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      newSubmissionId: 'hws_abcdefgh',
      file,
    })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    expect(first.assignment.status).toBe('assigned')
    expect(first.assignment.completion).toBeUndefined()
    const second = applyHomeworkFile(first.store, {
      action: 'file',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      newSubmissionId: 'hws_ijklmnop',
      file: { ...file, id: 'hwf_ijklmnop', uploadedAt: '2026-12-17T17:00:00.000Z' },
    })
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(second.assignment.submissions?.map((row) => row.id)).toEqual(['hws_abcdefgh', 'hws_ijklmnop'])
    expect(second.assignment.status).toBe('assigned')
  })

  it('keeps submissions when the assignment is saved again and refuses to delete them', () => {
    const saved = applyHomeworkFile(assigned().store, {
      action: 'file',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      newSubmissionId: 'hws_abcdefgh',
      file,
    })
    if (!saved.ok) throw new Error(saved.error)
    const again = wrap(saved.store, { policy: 'optional', choice: 'assigned', description: 'Read page 3' }, LATER)
    expect(again.ok).toBe(true)
    if (!again.ok) return
    expect(again.assignment?.description).toBe('Read page 3')
    expect(again.assignment?.submissions?.[0]?.id).toBe('hws_abcdefgh')
    expect(again.assignment?.status).toBe('assigned')
    const removed = wrap(again.store, { policy: 'optional', choice: 'none_explicit' })
    expect(removed).toMatchObject({ ok: false, error: HOMEWORK_ERRORS.submissionsPresent })
    expect(again.store.byStudent.stu_a?.assignments[ASSIGNMENT_ID]?.submissions).toHaveLength(1)
  })

  it('appends a reading on that submission and leaves status and files alone', () => {
    const saved = applyHomeworkFile(assigned().store, {
      action: 'file',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      newSubmissionId: 'hws_abcdefgh',
      file,
    })
    if (!saved.ok) throw new Error(saved.error)
    const analysis = {
      id: 'hwi_abcdefgh',
      submissionId: 'hws_abcdefgh',
      createdAt: LATER,
      model: 'gemini-2.5-flash',
      status: 'succeeded',
      result: {
        items: [{ studentAnswer: 'cat', verdict: 'incorrect', reason: 'The picture is a dog.' }],
        patterns: ['Articles'],
        suggestions: [{ id: 'hwg_abcdefgh', label: 'Sort cat and dog' }],
      },
    }
    const first = applyHomeworkAnalysis(saved.store, {
      action: 'analysis',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      analysis,
    })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    const failed = applyHomeworkAnalysis(first.store, {
      action: 'analysis',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      analysis: {
        id: 'hwi_ijklmnop',
        submissionId: 'hws_abcdefgh',
        createdAt: '2026-12-17T18:00:00.000Z',
        model: 'gemini-2.5-flash',
        status: 'failed',
        error: 'Could not read',
      },
    })
    expect(failed.ok).toBe(true)
    if (!failed.ok) return
    const readings = failed.assignment.submissions?.[0]?.analyses ?? []
    expect(readings.map((row) => row.id)).toEqual(['hwi_abcdefgh', 'hwi_ijklmnop'])
    expect(failed.assignment.submissions?.[0]?.files).toEqual(saved.assignment.submissions?.[0]?.files)
    expect(failed.assignment.status).toBe('assigned')
    const before = JSON.parse(JSON.stringify(readings[0]))
    const decided = applyHomeworkTeacherDecision(failed.store, {
      action: 'decide',
      studentId: 'stu_a',
      assignmentId: ASSIGNMENT_ID,
      note: 'Start with the picture',
      decisions: { hwg_abcdefgh: 'accepted' },
    })
    expect(decided.ok).toBe(true)
    if (!decided.ok) return
    expect(decided.assignment.teacherReviewNote).toBe('Start with the picture')
    expect(decided.assignment.suggestionDecisions).toEqual({ hwg_abcdefgh: 'accepted' })
    expect(decided.assignment.submissions?.[0]?.analyses?.[0]).toEqual(before)
    expect(decided.assignment.status).toBe('assigned')
    expect(decided.assignment.completion).toBeUndefined()
  })
})
