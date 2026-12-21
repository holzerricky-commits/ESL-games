import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DURABLE_DISK_DISABLED_ERROR } from '@/lib/local-data/durable-disk-response'
import {
  commitHomeworkAnalysis,
  commitHomeworkFile,
  readHomeworkFromDisk,
} from '@/lib/local-data/homework-disk-server'
import {
  HOMEWORK_FILE_BYTES_MAX,
  homeworkFileExtension,
  parseHomeworkFilesBackup,
  type HomeworkFilesBackup,
} from '@/lib/students/homework-files'
import {
  createHomeworkRecordId,
  HOMEWORK_ERRORS,
  isHomeworkAnalysisId,
  isHomeworkAssignmentId,
  isHomeworkFileId,
  isHomeworkSubmissionId,
  type HomeworkAnalysisRecord,
  type HomeworkAssignment,
  type HomeworkFileMime,
} from '@/lib/students/homework'
import { isSafeStudentIdSegment, getStudentWorkRoot } from '@/lib/students/student-work-path'

const MIME_BY_EXT: Record<string, HomeworkFileMime> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
}

function isSafeSegment(value: string): boolean {
  return /^[a-zA-Z0-9_-]{1,120}$/.test(value)
}

/** Directory for one submission, or null when any segment would escape student-work. */
export function homeworkSubmissionDir(
  studentId: string,
  assignmentId: string,
  submissionId: string,
): string | null {
  if (!isSafeStudentIdSegment(studentId)) return null
  if (!isHomeworkAssignmentId(assignmentId) || !isSafeSegment(assignmentId)) return null
  if (!isHomeworkSubmissionId(submissionId) || !isSafeSegment(submissionId)) return null
  const root = getStudentWorkRoot()
  const dir = path.resolve(root, studentId, 'homework', 'submitted', assignmentId, submissionId)
  return dir.startsWith(root + path.sep) ? dir : null
}

export function homeworkFileLocation(
  studentId: string,
  assignmentId: string,
  submissionId: string,
  fileId: string,
  ext: string,
): { dir: string; filePath: string } | null {
  if (!isHomeworkFileId(fileId) || !isSafeSegment(fileId)) return null
  if (!MIME_BY_EXT[ext]) return null
  const dir = homeworkSubmissionDir(studentId, assignmentId, submissionId)
  if (!dir) return null
  const filePath = path.resolve(dir, `${fileId}${ext}`)
  if (!filePath.startsWith(dir + path.sep)) return null
  return { dir, filePath }
}

export async function writeHomeworkFileBytes(
  studentId: string,
  assignmentId: string,
  submissionId: string,
  fileId: string,
  ext: string,
  bytes: Uint8Array,
): Promise<{ ok: true; filePath: string } | { ok: false; error: string; httpStatus: 400 | 413 }> {
  if (bytes.byteLength < 1) return { ok: false, error: HOMEWORK_ERRORS.fileInvalid, httpStatus: 400 }
  if (bytes.byteLength > HOMEWORK_FILE_BYTES_MAX) {
    return { ok: false, error: 'That file is too large.', httpStatus: 413 }
  }
  const location = homeworkFileLocation(studentId, assignmentId, submissionId, fileId, ext)
  if (!location) return { ok: false, error: HOMEWORK_ERRORS.fileInvalid, httpStatus: 400 }
  await mkdir(location.dir, { recursive: true })
  const tmp = `${location.filePath}.${Date.now()}.tmp`
  await writeFile(tmp, bytes)
  await rename(tmp, location.filePath)
  return { ok: true, filePath: location.filePath }
}

export async function removeHomeworkFile(
  studentId: string,
  assignmentId: string,
  submissionId: string,
  fileId: string,
  ext: string,
): Promise<void> {
  const location = homeworkFileLocation(studentId, assignmentId, submissionId, fileId, ext)
  if (!location) return
  await unlink(location.filePath).catch(() => {})
}

async function readFileBytes(
  studentId: string,
  assignmentId: string,
  submissionId: string,
  fileId: string,
): Promise<{ bytes: Uint8Array; mime: HomeworkFileMime } | null> {
  const dir = homeworkSubmissionDir(studentId, assignmentId, submissionId)
  if (!dir || !isHomeworkFileId(fileId)) return null
  for (const [ext, mime] of Object.entries(MIME_BY_EXT)) {
    const filePath = path.join(dir, `${fileId}${ext}`)
    if (!filePath.startsWith(dir + path.sep)) continue
    try {
      const bytes = new Uint8Array(await readFile(filePath))
      if (bytes.byteLength > 0) return { bytes, mime }
    } catch {
      /* try the next extension */
    }
  }
  return null
}

export async function readHomeworkFileResponse(query: {
  studentId: string
  assignmentId: string
  submissionId: string
  fileId: string
}): Promise<{ status: number; body?: Record<string, unknown>; bytes?: Uint8Array; mime?: string }> {
  const found = await readFileBytes(query.studentId, query.assignmentId, query.submissionId, query.fileId)
  if (!found) return { status: 404, body: { ok: false, error: 'File not found.' } }
  return { status: 200, bytes: found.bytes, mime: found.mime }
}

function toDataUrl(bytes: Uint8Array, mime: string): string {
  return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`
}

export function parseHomeworkDataUrl(dataUrl: string): { mime: HomeworkFileMime; ext: string; bytes: Uint8Array } | null {
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim())
  if (!match) return null
  const ext = homeworkFileExtension(match[1] ?? '')
  if (!ext || !MIME_BY_EXT[ext]) return null
  const b64 = match[2] ?? ''
  if ((b64.length * 3) / 4 > HOMEWORK_FILE_BYTES_MAX + 3) return null
  const bytes = new Uint8Array(Buffer.from(b64, 'base64'))
  if (bytes.byteLength < 1 || bytes.byteLength > HOMEWORK_FILE_BYTES_MAX) return null
  return { mime: MIME_BY_EXT[ext], ext, bytes }
}

/** Every file named on an assignment, for the backup download. Missing bytes are skipped. */
export async function exportHomeworkFilesBackup(): Promise<HomeworkFilesBackup> {
  const loaded = await readHomeworkFromDisk()
  const byStudent: HomeworkFilesBackup['byStudent'] = {}
  if (!loaded.ok) return { byStudent }
  for (const [studentId, bucket] of Object.entries(loaded.store.byStudent)) {
    const files: Record<string, HomeworkFilesBackup['byStudent'][string][string]> = {}
    for (const assignment of Object.values(bucket.assignments)) {
      for (const submission of assignment.submissions ?? []) {
        for (const file of submission.files) {
          const found = await readFileBytes(studentId, assignment.id, submission.id, file.id)
          if (!found) continue
          files[file.id] = {
            dataUrl: toDataUrl(found.bytes, found.mime),
            assignmentId: assignment.id,
            submissionId: submission.id,
          }
        }
      }
    }
    if (Object.keys(files).length > 0) byStudent[studentId] = files
  }
  return { byStudent }
}

export async function restoreHomeworkFilesBackup(raw: unknown): Promise<{ restored: number; skipped: number }> {
  const backup = parseHomeworkFilesBackup(raw)
  let restored = 0
  let skipped = 0
  for (const [studentId, files] of Object.entries(backup.byStudent)) {
    for (const [fileId, entry] of Object.entries(files)) {
      const parsed = parseHomeworkDataUrl(entry.dataUrl)
      const location = parsed
        ? homeworkFileLocation(studentId, entry.assignmentId, entry.submissionId, fileId, parsed.ext)
        : null
      if (!parsed || !location) {
        skipped += 1
        continue
      }
      const written = await writeHomeworkFileBytes(
        studentId,
        entry.assignmentId,
        entry.submissionId,
        fileId,
        parsed.ext,
        parsed.bytes,
      )
      if (!written.ok) skipped += 1
      else restored += 1
    }
  }
  return { restored, skipped }
}

export async function saveUploadedHomeworkFile(input: {
  studentId: string
  assignmentId: string
  submissionId?: string
  originalName: string
  mime: string
  bytes: Uint8Array
  now?: string
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const ext = homeworkFileExtension(input.mime)
  if (!ext || !MIME_BY_EXT[ext]) {
    return { status: 400, body: { ok: false, error: 'Unsupported file type.' } }
  }
  if (input.bytes.byteLength > HOMEWORK_FILE_BYTES_MAX) {
    return { status: 413, body: { ok: false, error: 'That file is too large.' } }
  }
  const loaded = await readHomeworkFromDisk()
  if (!loaded.ok) return { status: 409, body: { ok: false, error: loaded.error } }
  const assignment = loaded.store.byStudent[input.studentId]?.assignments[input.assignmentId]
  if (!assignment) return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.reviewMissing } }

  const submissionId = input.submissionId?.trim() || createHomeworkRecordId('hws_')
  const creating = !input.submissionId?.trim()
  if (!creating && !assignment.submissions?.some((row) => row.id === submissionId)) {
    return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.submissionMissing } }
  }
  const fileId = createHomeworkRecordId('hwf_')
  const uploadedAt = input.now ?? new Date().toISOString()
  const written = await writeHomeworkFileBytes(input.studentId, input.assignmentId, submissionId, fileId, ext, input.bytes)
  if (!written.ok) return { status: written.httpStatus, body: { ok: false, error: written.error } }

  const saved = await commitHomeworkFile({
    action: 'file',
    studentId: input.studentId,
    assignmentId: input.assignmentId,
    ...(creating ? { newSubmissionId: submissionId } : { submissionId }),
    file: {
      id: fileId,
      originalName: input.originalName,
      mime: MIME_BY_EXT[ext],
      byteSize: input.bytes.byteLength,
      uploadedAt,
    },
  })
  if (!saved.ok) {
    await removeHomeworkFile(input.studentId, input.assignmentId, submissionId, fileId, ext)
    return { status: saved.httpStatus, body: { ok: false, error: saved.error } }
  }
  return {
    status: 200,
    body: {
      ok: true,
      studentId: saved.studentId,
      assignment: saved.assignment,
      submissionId,
      fileId,
    },
  }
}

const ANALYSIS_BYTE_BUDGET = 20_000_000

export async function readSubmissionFiles(
  studentId: string,
  assignment: HomeworkAssignment,
  submissionId: string,
): Promise<{ ok: true; files: { mime: HomeworkFileMime; bytes: Uint8Array }[] } | { ok: false; error: string }> {
  const submission = assignment.submissions?.find((row) => row.id === submissionId)
  if (!submission) return { ok: false, error: HOMEWORK_ERRORS.submissionMissing }
  const files: { mime: HomeworkFileMime; bytes: Uint8Array }[] = []
  let total = 0
  for (const file of submission.files) {
    const found = await readFileBytes(studentId, assignment.id, submission.id, file.id)
    if (!found) return { ok: false, error: 'One of the homework files is missing.' }
    total += found.bytes.byteLength
    if (total > ANALYSIS_BYTE_BUDGET) {
      return { ok: false, error: 'That submission is too large to read at once.' }
    }
    files.push(found)
  }
  return { ok: true, files }
}

export async function storeHomeworkAnalysis(
  studentId: string,
  assignmentId: string,
  analysis: HomeworkAnalysisRecord,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!isHomeworkAnalysisId(analysis.id)) {
    return { status: 400, body: { ok: false, error: HOMEWORK_ERRORS.analysisInvalid } }
  }
  const saved = await commitHomeworkAnalysis({
    action: 'analysis',
    studentId,
    assignmentId,
    analysis,
  })
  if (!saved.ok) return { status: saved.httpStatus, body: { ok: false, error: saved.error } }
  return { status: 200, body: { ok: true, studentId: saved.studentId, assignment: saved.assignment } }
}

export function homeworkFilesDisabledBody(): { status: 503; body: Record<string, unknown> } {
  return { status: 503, body: { ok: false, durableDisk: false, error: DURABLE_DISK_DISABLED_ERROR } }
}
