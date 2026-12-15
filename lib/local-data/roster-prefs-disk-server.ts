import { readFile } from 'node:fs/promises'
import { ROSTER_PREFS_JSON_PATH } from '@/lib/local-data/student-records-paths'
import { writeJsonFileAtomic } from '@/lib/local-data/write-json-file-atomic'
import {
  DEFAULT_STUDENTS_ROSTER_PREFS,
  normalizeStudentsRosterPrefs,
  type StudentsRosterPrefs,
} from '@/lib/students/students-roster-prefs'

let writeQueue = Promise.resolve()

function enqueueWrite<T>(writer: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(writer)
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export async function readRosterPrefsFromDisk(): Promise<StudentsRosterPrefs> {
  try {
    const raw = await readFile(ROSTER_PREFS_JSON_PATH, 'utf8')
    return normalizeStudentsRosterPrefs(JSON.parse(raw) as unknown)
  } catch {
    return { ...DEFAULT_STUDENTS_ROSTER_PREFS }
  }
}

export async function writeRosterPrefsToDisk(prefs: StudentsRosterPrefs): Promise<void> {
  const normalized = normalizeStudentsRosterPrefs(prefs)
  return enqueueWrite(async () => {
    await writeJsonFileAtomic(ROSTER_PREFS_JSON_PATH, normalized)
  })
}
