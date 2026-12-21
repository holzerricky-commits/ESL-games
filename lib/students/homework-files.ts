/**
 * Homework file metadata for backup. Bytes are not stored in homework.json.
 * Path checks live with the disk writer so this module stays free of node:path.
 */

import { HOMEWORK_FILE_BYTES_MAX, HOMEWORK_FILE_MIMES, type HomeworkFileMime } from '@/lib/students/homework'

export const HOMEWORK_FILES_BACKUP_KEY = 'esl_homework_files_v1'

export const HOMEWORK_FILE_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
}

export { HOMEWORK_FILE_BYTES_MAX }

export function homeworkFileExtension(mime: string): string | null {
  const lower = mime.split(';')[0]?.trim().toLowerCase() ?? ''
  return HOMEWORK_FILE_EXTENSIONS[lower] ?? null
}

export function isHomeworkFileMime(mime: string): mime is HomeworkFileMime {
  const lower = mime.split(';')[0]?.trim().toLowerCase() ?? ''
  const normalized = lower === 'image/jpg' ? 'image/jpeg' : lower
  return (HOMEWORK_FILE_MIMES as readonly string[]).includes(normalized)
}

export type HomeworkFileBackupEntry = {
  dataUrl: string
  assignmentId: string
  submissionId: string
}

export type HomeworkFilesBackup = {
  byStudent: Record<string, Record<string, HomeworkFileBackupEntry>>
}

/** Reads the backup key. Drops entries that are not a data URL plus the two ids. */
export function parseHomeworkFilesBackup(raw: unknown): HomeworkFilesBackup {
  const empty: HomeworkFilesBackup = { byStudent: {} }
  const root = typeof raw === 'string' ? parseJson(raw) : raw
  if (!root || typeof root !== 'object' || Array.isArray(root)) return empty
  const byStudentRaw = (root as { byStudent?: unknown }).byStudent
  if (!byStudentRaw || typeof byStudentRaw !== 'object' || Array.isArray(byStudentRaw)) return empty
  const byStudent: HomeworkFilesBackup['byStudent'] = {}
  for (const [studentId, files] of Object.entries(byStudentRaw as Record<string, unknown>)) {
    if (!files || typeof files !== 'object' || Array.isArray(files)) continue
    const clean: Record<string, HomeworkFileBackupEntry> = {}
    for (const [fileId, entry] of Object.entries(files as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const row = entry as Record<string, unknown>
      if (typeof row.dataUrl !== 'string' || !row.dataUrl.startsWith('data:')) continue
      if (typeof row.assignmentId !== 'string' || typeof row.submissionId !== 'string') continue
      clean[fileId] = {
        dataUrl: row.dataUrl,
        assignmentId: row.assignmentId,
        submissionId: row.submissionId,
      }
    }
    if (Object.keys(clean).length > 0) byStudent[studentId] = clean
  }
  return { byStudent }
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}
