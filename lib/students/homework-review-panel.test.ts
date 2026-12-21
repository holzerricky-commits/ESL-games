import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { HomeworkReviewPanel } from '@/components/students/homework-review-panel'
import { HomeworkReviewWorkspace } from '@/components/students/homework-review-workspace'
import { HOMEWORK_DISK_FILES_MESSAGE } from '@/lib/students/homework-review-presentation'
import type { HomeworkAnalysisRecord, HomeworkAssignment, HomeworkFileRecord, HomeworkSubmissionRecord } from '@/lib/students/homework'

describe('homework review panel', () => {
  it('keeps the class card to a compact row', () => {
    const html = renderToStaticMarkup(
      createElement(HomeworkReviewPanel, {
        studentId: 'stu_a',
        sessionId: 'class-20',
        assignmentId: 'hwa_class-14',
        label: 'Page 12',
      }),
    )
    expect(html).toContain('Review homework: Page 12')
    expect(html).not.toContain('Homework review')
    expect(html).not.toMatch(/uppercase/)
    expect(html).toContain('Open')
    expect(html).not.toContain('Add photos or a PDF')
    expect(html).not.toContain('No work uploaded yet')
    expect(html).not.toContain('Read this work')
  })
})

describe('homework review workspace', () => {
  it('shows the empty upload state and the disk warning', () => {
    const html = renderWorkspace({ assignment: null, diskReady: false, diskWarning: true })
    expect(html).toContain('No work uploaded yet')
    expect(html).toContain('Add photos or a PDF')
    expect(html).toContain('Review note')
    expect(html).toContain(HOMEWORK_DISK_FILES_MESSAGE)
    expect(html).toMatch(/disabled[^>]*>Add photos or a PDF/)
  })

  it('says the work has not been read', () => {
    const html = renderWorkspace({
      assignment: assignment({
        submissions: [submission('hws_newbatch1', '2026-12-17T10:00:00.000Z', [file('hwf_photo0001', 'page.jpg')])],
      }),
    })
    expect(html).toContain('Not read yet.')
    expect(html).toContain('Read this work')
    expect(html).toContain('page.jpg')
    expect(html).toContain('Add to this submission')
    expect(html).toContain('New submission')
    expect(html).not.toContain('No work uploaded yet')
  })

  it('shows a failed reading and keeps the retry control', () => {
    const html = renderWorkspace({
      assignment: assignment({
        submissions: [
          submission('hws_newbatch1', '2026-12-17T10:00:00.000Z', [file('hwf_photo0001', 'page.jpg')], [
            analysis('hwi_failed001', 'hws_newbatch1', '2026-12-17T10:05:00.000Z', 'failed', 'The page was unreadable.'),
          ]),
        ],
      }),
    })
    expect(html).toContain('The page was unreadable.')
    expect(html).toContain('Read this work')
    expect(html).toContain('Reading for this submission.')
    expect(html).not.toContain('Not read yet.')
  })

  it('keeps several batches and readings beside the original files', () => {
    const html = renderWorkspace({
      assignment: assignment({
        status: 'reviewed',
        submissions: [
          submission('hws_older001', '2026-12-16T10:00:00.000Z', [file('hwf_older001', 'monday.jpg')]),
          submission('hws_newer001', '2026-12-17T10:00:00.000Z', [file('hwf_newer001', 'tuesday-a.jpg'), file('hwf_newer002', 'tuesday-b.jpg', 'application/pdf')], [
            analysis('hwi_success1', 'hws_newer001', '2026-12-17T10:05:00.000Z', 'succeeded', undefined, {
              items: [{ studentAnswer: 'cat', verdict: 'unclear', reason: 'The word is hard to read.' }],
              patterns: ['Handwriting is light.'],
              suggestions: [{ id: 'hwg_suggest1', label: 'Read the word again', detail: 'Ask them to say it.' }],
            }),
            analysis('hwi_failed002', 'hws_newer001', '2026-12-17T11:00:00.000Z', 'failed', 'Could not read that photo.'),
          ]),
        ],
      }),
      canAddToClass: false,
    })
    expect(html).toContain('1 file')
    expect(html).toContain('2 files')
    expect(html).toContain('tuesday-a.jpg')
    expect(html).toContain('PDF')
    expect(html).toContain('Next file')
    expect(html).toContain('Unclear.')
    expect(html).toContain('The word is hard to read.')
    expect(html).toContain('Could not read')
    expect(html).toContain('Reading for this submission.')
    expect(html).toContain('Recorded in END CLASS.')
    expect(html).toContain('Add this to a class that is still open.')
    expect(html).toContain('Accept')
    expect(html).toContain('Reject')
    expect(html).toMatch(/disabled[^>]*>Add to this class/)
  })

  it('shows Added to class for an added suggestion and Add to this class for the others', () => {
    const withSuggestions = assignment({
      submissions: [
        submission('hws_one00001', '2026-12-17T10:00:00.000Z', [file('hwf_one00001', 'p.jpg')], [
          analysis('hwi_ok000001', 'hws_one00001', '2026-12-17T10:05:00.000Z', 'succeeded', undefined, {
            items: [{ studentAnswer: 'cat', verdict: 'correct', reason: 'Right.' }],
            patterns: [],
            suggestions: [
              { id: 'hwg_added001', label: 'Read the word again', detail: 'Say it.' },
              { id: 'hwg_open0001', label: 'Spell it', detail: 'Write it.' },
            ],
          }),
        ]),
      ],
    })
    const html = renderWorkspace({
      assignment: withSuggestions,
      canAddToClass: true,
      addedSuggestionIds: new Set(['hwg_added001']),
    })
    expect(html).toMatch(/disabled[^>]*>Added to class/)
    expect(html.match(/Added to class/g)).toHaveLength(1)
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Add to this class/)
    const reverted = renderWorkspace({ assignment: withSuggestions, canAddToClass: true })
    expect(reverted).not.toContain('Added to class')
  })
})

function renderWorkspace(
  props: Partial<{
    assignment: HomeworkAssignment | null
    diskReady: boolean
    diskWarning: boolean
    canAddToClass: boolean
    addedSuggestionIds: ReadonlySet<string>
  }>,
): string {
  return renderToStaticMarkup(
    createElement(HomeworkReviewWorkspace, {
      studentId: 'stu_a',
      assignment: props.assignment === undefined ? null : props.assignment,
      diskReady: props.diskReady,
      diskWarning: props.diskWarning,
      canAddToClass: props.canAddToClass,
      addedSuggestionIds: props.addedSuggestionIds,
    }),
  )
}

function assignment(partial: Partial<HomeworkAssignment>): HomeworkAssignment {
  return {
    id: 'hwa_class14',
    studentId: 'stu_a',
    assignedInSessionId: 'class-14',
    description: 'Page 12',
    status: 'assigned',
    assignedAt: '2026-12-01T00:00:00.000Z',
    ...partial,
  }
}

function submission(
  id: string,
  submittedAt: string,
  files: HomeworkFileRecord[],
  analyses?: HomeworkAnalysisRecord[],
): HomeworkSubmissionRecord {
  return {
    id,
    submittedAt,
    uploadedBy: 'teacher',
    files,
    ...(analyses ? { analyses } : {}),
  }
}

function file(
  id: string,
  originalName: string,
  mime: HomeworkFileRecord['mime'] = 'image/jpeg',
): HomeworkFileRecord {
  return { id, originalName, mime, byteSize: 1000, uploadedAt: '2026-12-17T10:00:00.000Z' }
}

function analysis(
  id: string,
  submissionId: string,
  createdAt: string,
  status: 'succeeded' | 'failed',
  error?: string,
  result?: HomeworkAnalysisRecord['result'],
): HomeworkAnalysisRecord {
  return {
    id,
    submissionId,
    createdAt,
    model: 'gemini-test',
    status,
    ...(error ? { error } : {}),
    ...(result ? { result } : {}),
  }
}
