import { generateGeminiJsonFromParts } from '@/lib/gemini'
import { readSubmissionFiles, storeHomeworkAnalysis } from '@/lib/local-data/homework-files-disk-server'
import { readHomeworkFromDisk } from '@/lib/local-data/homework-disk-server'
import { parseModelHomeworkAnalysis } from '@/lib/students/homework-analysis'
import {
  createHomeworkRecordId,
  HOMEWORK_ANALYSIS_LIMIT,
  HOMEWORK_ERRORS,
  isHomeworkAssignmentId,
  isHomeworkSubmissionId,
  type HomeworkAnalysisRecord,
} from '@/lib/students/homework'

const HOMEWORK_ANALYSIS_PROMPT = `You are reading one ESL student's homework for their teacher.
The assignment text is what the teacher asked. The attached files are the student's original work.

Return JSON only:
{
  "items": [{"prompt":"","studentAnswer":"","verdict":"correct","reason":""}],
  "patterns": [""],
  "suggestions": [{"label":"","detail":""}]
}

Rules:
- Do not invent answers you cannot see.
- verdict is correct, incorrect, or unclear.
- reason is one or two sentences the teacher can say.
- patterns are repeated mistakes. Use an empty list when you see none.
- suggestions are short review activities for the next class, at most 4.
- If a file is unreadable, say so in patterns and leave items empty.`

export async function analyzeHomeworkSubmission(body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!body || typeof body !== 'object') return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.expectedBody } }
  const record = body as Record<string, unknown>
  const studentId = typeof record.studentId === 'string' ? record.studentId.trim() : ''
  const assignmentId = typeof record.assignmentId === 'string' ? record.assignmentId.trim() : ''
  const submissionId = typeof record.submissionId === 'string' ? record.submissionId.trim() : ''
  if (!studentId || !isHomeworkAssignmentId(assignmentId) || !isHomeworkSubmissionId(submissionId)) {
    return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.reviewMissing } }
  }

  const loaded = await readHomeworkFromDisk()
  if (!loaded.ok) return { status: 409, body: { ok: false, error: loaded.error } }
  const assignment = loaded.store.byStudent[studentId]?.assignments[assignmentId]
  if (!assignment) return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.reviewMissing } }
  const submission = assignment.submissions?.find((row) => row.id === submissionId)
  if (!submission) return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.submissionMissing } }
  if ((submission.analyses?.length ?? 0) >= HOMEWORK_ANALYSIS_LIMIT) {
    return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.analysisFull } }
  }

  const files = await readSubmissionFiles(studentId, assignment, submissionId)
  const createdAt = new Date().toISOString()
  const analysisId = createHomeworkRecordId('hwi_')
  if (!files.ok) {
    return storeFailure(studentId, assignmentId, submissionId, analysisId, createdAt, 'none', files.error)
  }

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: `Assignment:\n${assignment.description}` },
  ]
  for (const file of files.files) {
    parts.push({ inlineData: { mimeType: file.mime, data: Buffer.from(file.bytes).toString('base64') } })
  }

  const generated = await generateGeminiJsonFromParts({
    systemPrompt: HOMEWORK_ANALYSIS_PROMPT,
    parts,
    temperature: 0.2,
    maxOutputTokens: 2048,
    timeoutMs: 60_000,
  })
  if (!generated.ok) {
    return storeFailure(studentId, assignmentId, submissionId, analysisId, createdAt, 'gemini', generated.error)
  }
  const result = parseModelHomeworkAnalysis(generated.text)
  if (!result) {
    return storeFailure(studentId, assignmentId, submissionId, analysisId, createdAt, generated.model, 'The reading was not usable.')
  }
  const analysis: HomeworkAnalysisRecord = {
    id: analysisId,
    submissionId,
    createdAt,
    model: generated.model,
    status: 'succeeded',
    result,
  }
  return storeHomeworkAnalysis(studentId, assignmentId, analysis)
}

function storeFailure(
  studentId: string,
  assignmentId: string,
  submissionId: string,
  analysisId: string,
  createdAt: string,
  model: string,
  error: string,
) {
  const analysis: HomeworkAnalysisRecord = {
    id: analysisId,
    submissionId,
    createdAt,
    model: model || 'none',
    status: 'failed',
    error,
  }
  return storeHomeworkAnalysis(studentId, assignmentId, analysis)
}
