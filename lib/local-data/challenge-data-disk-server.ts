import { readFile } from 'node:fs/promises'
import {
  emptyChallengeDataDiskPayload,
  normalizeChallengeDataDiskPayload,
  type ChallengeDataDiskPayload,
} from '@/lib/local-data/challenge-data-disk-types'
import { CHALLENGE_DATA_JSON_PATH } from '@/lib/local-data/student-records-paths'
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

export async function readChallengeDataFromDisk(): Promise<ChallengeDataDiskPayload> {
  try {
    const raw = await readFile(CHALLENGE_DATA_JSON_PATH, 'utf8')
    return normalizeChallengeDataDiskPayload(JSON.parse(raw) as unknown)
  } catch {
    return emptyChallengeDataDiskPayload()
  }
}

export async function writeChallengeDataToDisk(payload: ChallengeDataDiskPayload): Promise<void> {
  const normalized = normalizeChallengeDataDiskPayload(payload)
  return enqueueWrite(async () => {
    await writeJsonFileAtomic(CHALLENGE_DATA_JSON_PATH, normalized)
  })
}
