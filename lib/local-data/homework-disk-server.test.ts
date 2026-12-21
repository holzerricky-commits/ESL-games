import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  getHomeworkResponse,
  homeworkMethodNotAllowed,
  postHomeworkResponse,
  readHomeworkFromDisk,
} from '@/lib/local-data/homework-disk-server'
import { CONTENT_PROGRESS_JSON_PATH, HOMEWORK_JSON_PATH } from '@/lib/local-data/student-records-paths'
import { HOMEWORK_ERRORS } from '@/lib/students/homework'

const NOW = '2026-12-17T15:00:00.000Z'
const LATER = '2026-12-17T16:00:00.000Z'
const dirs: string[] = []

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

async function tempFile(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'homework-'))
  dirs.push(dir)
  return path.join(dir, 'homework.json')
}

function assign(description = 'Read story 2', policy = 'optional') {
  return {
    action: 'wrap',
    studentId: 'stu_a',
    sessionId: 'class-14',
    policy,
    choice: 'assigned',
    description,
  }
}

describe('homework disk store', () => {
  it('uses its own file, separate from content progress', () => {
    expect(HOMEWORK_JSON_PATH.endsWith(`${path.sep}homework.json`)).toBe(true)
    expect(HOMEWORK_JSON_PATH).not.toBe(CONTENT_PROGRESS_JSON_PATH)
  })

  it('reads a missing file as an empty store', async () => {
    const filePath = await tempFile()
    await expect(readHomeworkFromDisk(filePath)).resolves.toEqual({
      ok: true,
      store: { version: 1, byStudent: {} },
    })
  })

  it('writes one assignment and updates that same row', async () => {
    const filePath = await tempFile()
    const saved = await postHomeworkResponse(assign('Read the story'), { filePath, now: NOW })
    expect(saved.status).toBe(200)
    expect(saved.body).toMatchObject({
      ok: true,
      studentId: 'stu_a',
      outcome: { kind: 'assigned', assignmentId: 'hwa_class-14' },
      assignment: { description: 'Read the story', assignedAt: NOW, status: 'assigned' },
    })

    const again = await postHomeworkResponse(assign('Read story 2'), { filePath, now: LATER })
    expect(again.status).toBe(200)
    const loaded = await readHomeworkFromDisk(filePath)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    const rows = loaded.store.byStudent.stu_a?.assignments ?? {}
    expect(Object.keys(rows)).toEqual(['hwa_class-14'])
    expect(rows['hwa_class-14']).toMatchObject({ description: 'Read story 2', assignedAt: NOW })
    expect(rows['hwa_class-14']).not.toHaveProperty('policyException')
    expect(rows['hwa_class-14']).not.toHaveProperty('submission')
  })

  it('records a review on the existing assignment', async () => {
    const filePath = await tempFile()
    const saved = await postHomeworkResponse(assign('Read page 2'), { filePath, now: NOW })
    expect(saved.status).toBe(200)
    const reviewed = await postHomeworkResponse(
      {
        action: 'review',
        studentId: 'stu_a',
        assignmentId: 'hwa_class-14',
        sessionId: 'class-20',
        completion: 'completed',
      },
      { filePath },
    )
    expect(reviewed.status).toBe(200)
    const loaded = await readHomeworkFromDisk(filePath)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    const row = loaded.store.byStudent.stu_a?.assignments['hwa_class-14']
    expect(row).toMatchObject({
      description: 'Read page 2',
      status: 'reviewed',
      completion: 'completed',
      reviewedInSessionId: 'class-20',
      assignedAt: NOW,
    })
    expect(Object.keys(loaded.store.byStudent.stu_a?.assignments ?? {})).toEqual(['hwa_class-14'])

    const again = await postHomeworkResponse(
      {
        action: 'review',
        studentId: 'stu_a',
        assignmentId: 'hwa_class-14',
        sessionId: 'class-20',
        completion: 'completed',
      },
      { filePath },
    )
    expect(again.status).toBe(200)
    const otherClass = await postHomeworkResponse(
      {
        action: 'review',
        studentId: 'stu_a',
        assignmentId: 'hwa_class-14',
        sessionId: 'class-21',
        completion: 'not_completed',
      },
      { filePath },
    )
    expect(otherClass.status).toBe(400)
  })

  it('sets policyException only for a none policy, then removes the row', async () => {
    const filePath = await tempFile()
    const saved = await postHomeworkResponse(assign('One sentence', 'none'), { filePath, now: NOW })
    expect(saved.status).toBe(200)
    const loaded = await readHomeworkFromDisk(filePath)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(loaded.store.byStudent.stu_a?.assignments['hwa_class-14']?.policyException).toBe(true)

    const cleared = await postHomeworkResponse(
      { action: 'wrap', studentId: 'stu_a', sessionId: 'class-14', policy: 'none', choice: 'none_explicit' },
      { filePath, now: LATER },
    )
    expect(cleared.status).toBe(200)
    expect(cleared.body).toMatchObject({ outcome: { kind: 'none_explicit' }, assignment: null })
    const after = await readHomeworkFromDisk(filePath)
    expect(after.ok).toBe(true)
    if (!after.ok) return
    expect(after.store.byStudent.stu_a).toBeUndefined()
  })

  it('does not write when the choice is rejected or the file is unreadable', async () => {
    const filePath = await tempFile()
    const rejected = await postHomeworkResponse(
      { action: 'wrap', studentId: 'stu_a', sessionId: 'class-14', policy: 'regular', choice: 'deferred' },
      { filePath, now: NOW },
    )
    expect(rejected.status).toBe(400)
    expect(rejected.body).toMatchObject({ error: HOMEWORK_ERRORS.deferredPolicy })
    await expect(readHomeworkFromDisk(filePath)).resolves.toMatchObject({
      ok: true,
      store: { byStudent: {} },
    })

    await writeFile(filePath, '{ not json', 'utf8')
    const blocked = await postHomeworkResponse(assign(), { filePath, now: NOW })
    expect(blocked.status).toBe(409)
    expect(await readFile(filePath, 'utf8')).toBe('{ not json')
  })

  it('restores a backup over a corrupt file and leaves a foreign file alone', async () => {
    const store = {
      version: 1,
      byStudent: {
        stu_a: {
          assignments: {
            'hwa_class-14': {
              id: 'hwa_class-14',
              studentId: 'stu_a',
              assignedInSessionId: 'class-14',
              description: 'Story',
              status: 'assigned',
              assignedAt: NOW,
            },
          },
        },
      },
    }
    const corrupt = await tempFile()
    await writeFile(corrupt, '{ this is not json', 'utf8')
    const repaired = await postHomeworkResponse(
      { action: 'restore', confirmed: true, store },
      { filePath: corrupt },
    )
    expect(repaired.status).toBe(200)
    expect(JSON.parse(await readFile(corrupt, 'utf8')).byStudent.stu_a).toBeTruthy()

    const foreign = await tempFile()
    const foreignBody = JSON.stringify({ version: 1, byStudent: { stu_a: { parts: {} } } })
    await writeFile(foreign, foreignBody, 'utf8')
    const refused = await postHomeworkResponse(
      { action: 'restore', confirmed: true, store },
      { filePath: foreign },
    )
    expect(refused.status).toBe(409)
    expect(await readFile(foreign, 'utf8')).toBe(foreignBody)
  })

  it('refuses a whole-file replacement method', () => {
    expect(homeworkMethodNotAllowed()).toMatchObject({
      status: 405,
      headers: { Allow: 'GET, POST' },
    })
  })

  it('returns the store from a read', async () => {
    const filePath = await tempFile()
    await postHomeworkResponse(assign(), { filePath, now: NOW })
    const response = await getHomeworkResponse({ filePath })
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      ok: true,
      version: 1,
      byStudent: { stu_a: { assignments: { 'hwa_class-14': { description: 'Read story 2' } } } },
    })
  })
})
