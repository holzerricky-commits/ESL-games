import { readFile } from 'node:fs/promises'
import { writeJsonFileAtomic } from '@/lib/local-data/write-json-file-atomic'
import {
  emptyReaderProgressDiskPayload,
  normalizeReaderProgressDiskPayload,
  type ReaderProgressDiskPayload,
} from '@/lib/local-data/reader-progress-disk-types'
import { READER_PROGRESS_JSON_PATH } from '@/lib/local-data/student-records-paths'

let writeQueue = Promise.resolve()

function enqueueWrite<T>(writer: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(writer)
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export async function readReaderProgressFromDisk(): Promise<ReaderProgressDiskPayload> {
  try {
    const raw = await readFile(READER_PROGRESS_JSON_PATH, 'utf8')
    return normalizeReaderProgressDiskPayload(JSON.parse(raw) as unknown)
  } catch {
    return emptyReaderProgressDiskPayload()
  }
}

export async function writeReaderProgressToDisk(payload: ReaderProgressDiskPayload): Promise<void> {
  const normalized = normalizeReaderProgressDiskPayload(payload)
  return enqueueWrite(async () => {
    await writeJsonFileAtomic(READER_PROGRESS_JSON_PATH, normalized)
  })
}
