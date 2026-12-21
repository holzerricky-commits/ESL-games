import { describe, expect, it } from 'vitest'
import type { HomeworkAssignment, HomeworkFileRecord, HomeworkSubmissionRecord } from '@/lib/students/homework'
import {
  classCanReceiveHomeworkActivity,
  compactHomeworkReviewStatus,
  runHomeworkUploadBatch,
  uploadBatchMessage,
  uploadProgressLabel,
} from '@/lib/students/homework-review-presentation'

describe('homework review presentation', () => {
  it('describes the compact row from the files and readings already stored', () => {
    expect(compactHomeworkReviewStatus(null)).toBe('No work yet')
    expect(compactHomeworkReviewStatus(assignment())).toBe('No work yet')
    expect(
      compactHomeworkReviewStatus(
        assignment({ submissions: [batch('hws_onephoto', [photo('hwf_onephoto', 'image/jpeg')])] }),
      ),
    ).toBe('1 photo · not read')
    expect(
      compactHomeworkReviewStatus(
        assignment({
          submissions: [batch('hws_threeimg', [photo('hwf_a', 'image/jpeg'), photo('hwf_b', 'image/png'), photo('hwf_c', 'image/webp')])],
        }),
      ),
    ).toBe('3 photos · not read')
    expect(
      compactHomeworkReviewStatus(
        assignment({
          submissions: [
            batch('hws_readone', [photo('hwf_a', 'image/jpeg'), photo('hwf_b', 'image/jpeg'), photo('hwf_c', 'image/jpeg')], [
              { id: 'hwi_ok', submissionId: 'hws_readone', createdAt: '2026-12-17T10:00:00.000Z', model: 'm', status: 'succeeded', result: { items: [], patterns: [], suggestions: [] } },
            ]),
          ],
        }),
      ),
    ).toBe('3 photos · read')
    expect(
      compactHomeworkReviewStatus(
        assignment({
          submissions: [
            batch('hws_failone', [photo('hwf_a', 'image/jpeg'), photo('hwf_b', 'image/jpeg')], [
              { id: 'hwi_bad', submissionId: 'hws_failone', createdAt: '2026-12-17T10:00:00.000Z', model: 'm', status: 'failed', error: 'no' },
            ]),
          ],
        }),
      ),
    ).toBe('2 photos · could not read')
    expect(
      compactHomeworkReviewStatus(assignment({ submissions: [batch('hws_onepdf', [photo('hwf_pdf', 'application/pdf')])] })),
    ).toBe('1 PDF · not read')
    expect(
      compactHomeworkReviewStatus(
        assignment({ submissions: [batch('hws_twopdf', [photo('hwf_p1', 'application/pdf'), photo('hwf_p2', 'application/pdf')])] }),
      ),
    ).toBe('2 PDFs · not read')
    expect(
      compactHomeworkReviewStatus(
        assignment({
          submissions: [batch('hws_mixed', [photo('hwf_img', 'image/jpeg'), photo('hwf_pdf', 'application/pdf')])],
        }),
      ),
    ).toBe('2 files · not read')
    expect(classCanReceiveHomeworkActivity('prepared')).toBe(true)
    expect(classCanReceiveHomeworkActivity('in_progress')).toBe(true)
    expect(classCanReceiveHomeworkActivity('completed')).toBe(false)
    expect(uploadProgressLabel({ current: 2, total: 4, name: 'page.jpg' })).toBe('Uploading 2 of 4 · page.jpg')
  })

  it('names the files that saved and the files that failed', () => {
    expect(
      uploadBatchMessage({
        saved: ['photo-1.jpg', 'photo-2.jpg'],
        failed: [{ name: 'photo-3.jpg', error: 'too big' }],
      }),
    ).toBe('Saved photo-1.jpg and photo-2.jpg. Could not save photo-3.jpg (too big).')
    expect(uploadBatchMessage({ saved: ['a.jpg'], failed: [] })).toBe('Saved a.jpg.')
    expect(
      uploadBatchMessage({
        saved: [],
        failed: [
          { name: 'a.jpg', error: 'no' },
          { name: 'b.jpg', error: 'no' },
          { name: 'c.jpg', error: 'no' },
        ],
      }),
    ).toBe('Could not save a.jpg (no), b.jpg (no), and c.jpg (no).')
  })

  it('continues a batch after one file fails', async () => {
    const calls: Array<string | undefined> = []
    const progress: string[] = []
    const result = await runHomeworkUploadBatch({
      files: [{ name: 'a.jpg' }, { name: 'b.jpg' }, { name: 'c.jpg' }],
      onProgress: (row) => progress.push(uploadProgressLabel(row)),
      upload: async (file, submissionId) => {
        calls.push(submissionId)
        if (file.name === 'a.jpg') return { ok: false, error: 'too big' }
        return { ok: true, submissionId: 'hws_abcdefgh' }
      },
    })
    expect(calls).toEqual([undefined, undefined, 'hws_abcdefgh'])
    expect(progress).toEqual([
      'Uploading 1 of 3 · a.jpg',
      'Uploading 2 of 3 · b.jpg',
      'Uploading 3 of 3 · c.jpg',
    ])
    expect(result.saved).toEqual(['b.jpg', 'c.jpg'])
    expect(result.failed).toEqual([{ name: 'a.jpg', error: 'too big' }])
    expect(result.submissionId).toBe('hws_abcdefgh')
    expect(result.message).toBe('Saved b.jpg and c.jpg. Could not save a.jpg (too big).')
  })

  it('appends every file in the picker to the submission the teacher chose', async () => {
    const calls: Array<string | undefined> = []
    const result = await runHomeworkUploadBatch({
      files: [{ name: 'a.jpg' }, { name: 'b.jpg' }],
      submissionId: 'hws_existing',
      upload: async (_file, submissionId) => {
        calls.push(submissionId)
        if (_file.name === 'a.jpg') return { ok: false, error: 'full' }
        return { ok: true, submissionId: 'hws_existing' }
      },
    })
    expect(calls).toEqual(['hws_existing', 'hws_existing'])
    expect(result.submissionId).toBe('hws_existing')
    expect(result.message).toBe('Saved b.jpg. Could not save a.jpg (full).')
  })
})

function assignment(partial: Partial<HomeworkAssignment> = {}): HomeworkAssignment {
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

function photo(id: string, mime: HomeworkFileRecord['mime']): HomeworkFileRecord {
  return { id, originalName: `${id}.bin`, mime, byteSize: 10, uploadedAt: '2026-12-17T10:00:00.000Z' }
}

function batch(
  id: string,
  files: HomeworkFileRecord[],
  analyses?: HomeworkSubmissionRecord['analyses'],
): HomeworkSubmissionRecord {
  return {
    id,
    submittedAt: '2026-12-17T10:00:00.000Z',
    uploadedBy: 'teacher',
    files,
    ...(analyses ? { analyses } : {}),
  }
}
