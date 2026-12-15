import { readFile } from 'node:fs/promises'
import {
  emptyPracticeSheetsDiskPayload,
  normalizePracticeSheetsDiskPayload,
  type PracticeSheetsDiskPayload,
} from '@/lib/practice-sheets/types'
import { PRACTICE_SHEETS_JSON_PATH } from '@/lib/local-data/student-records-paths'
import { writeJsonFileAtomic } from '@/lib/local-data/write-json-file-atomic'

let writeQueue = Promise.resolve()

function enqueueWrite<T>(writer: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(writer)
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export async function readPracticeSheetsFromDisk(): Promise<PracticeSheetsDiskPayload> {
  try {
    const raw = await readFile(PRACTICE_SHEETS_JSON_PATH, 'utf8')
    return normalizePracticeSheetsDiskPayload(JSON.parse(raw) as unknown)
  } catch {
    return emptyPracticeSheetsDiskPayload()
  }
}

export async function writePracticeSheetsToDisk(payload: PracticeSheetsDiskPayload): Promise<void> {
  const normalized = normalizePracticeSheetsDiskPayload(payload)
  return enqueueWrite(async () => {
    await writeJsonFileAtomic(PRACTICE_SHEETS_JSON_PATH, normalized)
  })
}
