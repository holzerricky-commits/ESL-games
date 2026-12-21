import { describe, expect, it } from 'vitest'
import { currentHomeworkReading, latestSucceededAnalysis, parseModelHomeworkAnalysis } from '@/lib/students/homework-analysis'
import { applyHomeworkFile, applyHomeworkWrap, emptyHomeworkStore, type HomeworkStore } from '@/lib/students/homework'

const NOW = '2026-12-17T15:00:00.000Z'
const LATER = '2026-12-17T16:00:00.000Z'

function withSubmission(): HomeworkStore {
  const wrapped = applyHomeworkWrap(
    emptyHomeworkStore(),
    {
      action: 'wrap',
      studentId: 'stu_a',
      sessionId: 'class-14',
      policy: 'optional',
      choice: 'assigned',
      description: 'Page 2',
    },
    { now: NOW },
  )
  if (!wrapped.ok) throw new Error(wrapped.error)
  const saved = applyHomeworkFile(wrapped.store, {
    action: 'file',
    studentId: 'stu_a',
    assignmentId: 'hwa_class-14',
    newSubmissionId: 'hws_abcdefgh',
    file: {
      id: 'hwf_abcdefgh',
      originalName: 'page.jpg',
      mime: 'image/jpeg',
      byteSize: 10,
      uploadedAt: LATER,
    },
  })
  if (!saved.ok) throw new Error(saved.error)
  return saved.store
}

describe('homework analysis selection', () => {
  it('picks the newest succeeded reading and keeps the failed run', () => {
    const store = withSubmission()
    const assignment = store.byStudent.stu_a?.assignments['hwa_class-14']
    if (!assignment?.submissions) throw new Error('missing')
    assignment.submissions[0] = {
      ...assignment.submissions[0]!,
      analyses: [
        {
          id: 'hwi_bbbbbbbb',
          submissionId: 'hws_abcdefgh',
          createdAt: '2026-12-17T17:00:00.000Z',
          model: 'gemini-2.5-flash',
          status: 'succeeded',
          result: { items: [], patterns: ['old'], suggestions: [] },
        },
        {
          id: 'hwi_cccccccc',
          submissionId: 'hws_abcdefgh',
          createdAt: '2026-12-17T18:00:00.000Z',
          model: 'gemini-2.5-flash',
          status: 'failed',
          error: 'Could not read',
        },
        {
          id: 'hwi_dddddddd',
          submissionId: 'hws_abcdefgh',
          createdAt: '2026-12-17T17:00:00.000Z',
          model: 'gemini-2.5-flash',
          status: 'succeeded',
          result: { items: [], patterns: ['same time, later id'], suggestions: [] },
        },
      ],
    }
    const latest = latestSucceededAnalysis(assignment.submissions[0])
    expect(latest?.id).toBe('hwi_dddddddd')
    expect(currentHomeworkReading(assignment)?.analysis.id).toBe('hwi_dddddddd')
    expect(assignment.submissions[0]?.analyses).toHaveLength(3)
  })

  it('reads the model JSON and mints suggestion ids', () => {
    let n = 0
    const parsed = parseModelHomeworkAnalysis(
      JSON.stringify({
        items: [{ studentAnswer: 'cat', verdict: 'incorrect', reason: 'It is a dog.' }],
        patterns: ['Animals'],
        suggestions: [{ label: 'Sort the pictures', detail: 'Use two photos.' }],
      }),
      () => `hwg_abc${String(++n).padStart(5, '0')}`,
    )
    expect(parsed?.suggestions[0]).toEqual({
      id: 'hwg_abc00001',
      label: 'Sort the pictures',
      detail: 'Use two photos.',
    })
    expect(parsed?.items[0]?.verdict).toBe('incorrect')
  })
})
