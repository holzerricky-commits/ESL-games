/**
 * Teacher-facing copy and upload batching for the homework review sheet.
 * Derived from the assignment. Nothing here is stored.
 */

import { latestSucceededAnalysis } from '@/lib/students/homework-analysis'
import type {
  HomeworkAnalysisRecord,
  HomeworkAssignment,
  HomeworkFileRecord,
  HomeworkSubmissionRecord,
} from '@/lib/students/homework'

export const HOMEWORK_DISK_FILES_MESSAGE =
  'These files need this computer’s storage. They are not kept in the browser.'

export const HOMEWORK_CLOSED_CLASS_ADD_MESSAGE = 'Add this to a class that is still open.'

export type HomeworkUploadProgress = { current: number; total: number; name: string }

export function classCanReceiveHomeworkActivity(status: string | null | undefined): boolean {
  return status === 'planned' || status === 'prepared' || status === 'in_progress'
}

/** Compact class-card status. Call this only after the assignment has loaded. */
export function compactHomeworkReviewStatus(assignment: HomeworkAssignment | null | undefined): string {
  const files = (assignment?.submissions ?? []).flatMap((submission) => submission.files)
  if (files.length === 0) return 'No work yet'
  const count = countLabel(files)
  const submissions = assignment?.submissions ?? []
  if (submissions.some((submission) => latestSucceededAnalysis(submission))) return `${count} · read`
  if (submissions.some((submission) => (submission.analyses ?? []).length > 0)) return `${count} · could not read`
  return `${count} · not read`
}

/** The reading to show for one batch. A failed run is used only when nothing succeeded. */
export function readingForSubmission(
  submission: HomeworkSubmissionRecord | null | undefined,
): HomeworkAnalysisRecord | null {
  if (!submission) return null
  return latestSucceededAnalysis(submission) ?? analysesNewestFirst(submission)[0] ?? null
}

export function analysesNewestFirst(submission: HomeworkSubmissionRecord | null | undefined): HomeworkAnalysisRecord[] {
  return [...(submission?.analyses ?? [])].sort(byNewest)
}

export function uploadBatchMessage(input: {
  saved: readonly string[]
  failed: readonly { name: string; error: string }[]
}): string {
  const parts: string[] = []
  if (input.saved.length > 0) parts.push(`Saved ${joinList(input.saved)}.`)
  if (input.failed.length > 0) {
    parts.push(`Could not save ${joinList(input.failed.map((row) => `${row.name} (${row.error})`))}.`)
  }
  return parts.join(' ')
}

export function uploadProgressLabel(progress: HomeworkUploadProgress): string {
  return `Uploading ${progress.current} of ${progress.total} · ${progress.name}`
}

/**
 * Upload one picker selection. A failure does not stop the rest.
 * The first success starts the batch; later files append to that submission.
 */
export async function runHomeworkUploadBatch<T extends { name: string }>(input: {
  files: readonly T[]
  submissionId?: string
  upload: (
    file: T,
    submissionId: string | undefined,
  ) => Promise<{ ok: true; submissionId: string } | { ok: false; error: string }>
  onProgress?: (progress: HomeworkUploadProgress) => void
}): Promise<{
  saved: string[]
  failed: { name: string; error: string }[]
  submissionId?: string
  message: string
}> {
  const saved: string[] = []
  const failed: { name: string; error: string }[] = []
  let batchId = input.submissionId
  for (let index = 0; index < input.files.length; index += 1) {
    const file = input.files[index]
    input.onProgress?.({ current: index + 1, total: input.files.length, name: file.name })
    const result = await input.upload(file, batchId)
    if (!result.ok) {
      failed.push({ name: file.name, error: result.error })
      continue
    }
    saved.push(file.name)
    if (result.submissionId) batchId = result.submissionId
  }
  return {
    saved,
    failed,
    ...(batchId ? { submissionId: batchId } : {}),
    message: uploadBatchMessage({ saved, failed }),
  }
}

function countLabel(files: readonly HomeworkFileRecord[]): string {
  const count = files.length
  const pdfs = files.filter((file) => file.mime === 'application/pdf').length
  if (pdfs === count) return `${count} ${count === 1 ? 'PDF' : 'PDFs'}`
  if (pdfs === 0) return `${count} ${count === 1 ? 'photo' : 'photos'}`
  return `${count} ${count === 1 ? 'file' : 'files'}`
}

function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`
}

function byNewest(a: HomeworkAnalysisRecord, b: HomeworkAnalysisRecord): number {
  const time = b.createdAt.localeCompare(a.createdAt)
  if (time !== 0) return time
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
}
