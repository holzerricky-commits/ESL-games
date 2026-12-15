import { readFile } from 'node:fs/promises'
import {
  emptyLessonBoardLinksDiskPayload,
  normalizeLessonBoardLinksDiskPayload,
  type LessonBoardLinksDiskPayload,
} from '@/lib/local-data/lesson-board-links-disk-types'
import { LESSON_BOARD_LINKS_JSON_PATH } from '@/lib/local-data/student-records-paths'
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

export async function readLessonBoardLinksFromDisk(): Promise<LessonBoardLinksDiskPayload> {
  try {
    const raw = await readFile(LESSON_BOARD_LINKS_JSON_PATH, 'utf8')
    return normalizeLessonBoardLinksDiskPayload(JSON.parse(raw) as unknown)
  } catch {
    return emptyLessonBoardLinksDiskPayload()
  }
}

export async function writeLessonBoardLinksToDisk(payload: LessonBoardLinksDiskPayload): Promise<void> {
  const normalized = normalizeLessonBoardLinksDiskPayload(payload)
  return enqueueWrite(async () => {
    await writeJsonFileAtomic(LESSON_BOARD_LINKS_JSON_PATH, normalized)
  })
}
