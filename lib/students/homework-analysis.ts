/**
 * Which reading to open, without a stored "latest" pointer.
 * Failed runs stay on the submission and are not the current reading.
 */

import {
  createHomeworkRecordId,
  type HomeworkAnalysisRecord,
  type HomeworkAnalysisResult,
  type HomeworkAnswerVerdict,
  type HomeworkAssignment,
  type HomeworkSubmissionRecord,
} from '@/lib/students/homework'

export function latestSucceededAnalysis(
  submission: HomeworkSubmissionRecord | null | undefined,
): HomeworkAnalysisRecord | null {
  const succeeded = (submission?.analyses ?? []).filter((analysis) => analysis.status === 'succeeded')
  if (succeeded.length === 0) return null
  return [...succeeded].sort(byNewest)[0] ?? null
}

/** Newest submission that has a succeeded reading. Older runs stay on their submissions. */
export function currentHomeworkReading(assignment: HomeworkAssignment | null | undefined): {
  submission: HomeworkSubmissionRecord
  analysis: HomeworkAnalysisRecord
} | null {
  const submissions = [...(assignment?.submissions ?? [])].sort(bySubmitted)
  for (const submission of submissions) {
    const analysis = latestSucceededAnalysis(submission)
    if (analysis) return { submission, analysis }
  }
  return null
}

const VERDICTS = new Set<HomeworkAnswerVerdict>(['correct', 'incorrect', 'unclear'])

/** Turns the model's JSON into a result. Suggestion ids are minted here, not taken from the model. */
export function parseModelHomeworkAnalysis(text: string, nextSuggestionId: () => string = () => createHomeworkRecordId('hwg_')): HomeworkAnalysisResult | null {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(clean) as unknown
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const row = parsed as Record<string, unknown>
  const items = Array.isArray(row.items)
    ? row.items.flatMap((item) => {
        if (!item || typeof item !== 'object') return []
        const entry = item as Record<string, unknown>
        const verdict = entry.verdict
        const studentAnswer = typeof entry.studentAnswer === 'string' ? entry.studentAnswer.trim().slice(0, 500) : ''
        const reason = typeof entry.reason === 'string' ? entry.reason.trim().slice(0, 500) : ''
        if (!VERDICTS.has(verdict as HomeworkAnswerVerdict) || !studentAnswer || !reason) return []
        const prompt = typeof entry.prompt === 'string' && entry.prompt.trim() ? entry.prompt.trim().slice(0, 500) : undefined
        return [{ ...(prompt ? { prompt } : {}), studentAnswer, verdict: verdict as HomeworkAnswerVerdict, reason }]
      }).slice(0, 40)
    : []
  const patterns = Array.isArray(row.patterns)
    ? row.patterns
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 500))
        .slice(0, 12)
    : []
  const suggestions = Array.isArray(row.suggestions)
    ? row.suggestions.flatMap((item) => {
        if (!item || typeof item !== 'object') return []
        const entry = item as Record<string, unknown>
        const label = typeof entry.label === 'string' ? entry.label.trim().slice(0, 160) : ''
        if (!label) return []
        const detail = typeof entry.detail === 'string' && entry.detail.trim() ? entry.detail.trim().slice(0, 500) : undefined
        return [{ id: nextSuggestionId(), label, ...(detail ? { detail } : {}) }]
      }).slice(0, 8)
    : []
  if (items.length === 0 && patterns.length === 0 && suggestions.length === 0) return null
  return { items, patterns, suggestions }
}

function byNewest(a: HomeworkAnalysisRecord, b: HomeworkAnalysisRecord): number {
  const time = b.createdAt.localeCompare(a.createdAt)
  if (time !== 0) return time
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
}

function bySubmitted(a: HomeworkSubmissionRecord, b: HomeworkSubmissionRecord): number {
  const time = b.submittedAt.localeCompare(a.submittedAt)
  if (time !== 0) return time
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
}
