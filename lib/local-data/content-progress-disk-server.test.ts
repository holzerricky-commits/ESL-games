import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  contentProgressMethodNotAllowed,
  getContentProgressResponse,
  postContentProgressResponse,
  readContentProgressFromDisk,
} from '@/lib/local-data/content-progress-disk-server'
import {
  CONTENT_PROGRESS_JSON_PATH,
  READER_PROGRESS_JSON_PATH,
  STUDENT_PROGRESS_JSON_PATH,
} from '@/lib/local-data/student-records-paths'
import { CONTENT_PROGRESS_ERRORS, contentProgressPartKey } from '@/lib/students/content-progress'

const NOW = '2026-12-15T20:00:00.000Z'
const dirs: string[] = []

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

async function tempFile(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'content-progress-'))
  dirs.push(dir)
  return path.join(dir, 'content-progress.json')
}

function confirm(partId: string, studentId = 'stu_a') {
  return {
    action: 'confirm',
    confirmed: true,
    studentId,
    part: { bookId: 'wonders', unitId: 'u3', lessonId: 'lesson-1', partId },
    status: 'completed',
    source: 'end_class',
    confirmedInSessionId: 'session-14',
  }
}

describe('content-progress disk store', () => {
  it('uses its own file, separate from bookmarks and challenge progress', () => {
    expect(CONTENT_PROGRESS_JSON_PATH.endsWith(`${path.sep}content-progress.json`)).toBe(true)
    expect(CONTENT_PROGRESS_JSON_PATH).not.toBe(READER_PROGRESS_JSON_PATH)
    expect(CONTENT_PROGRESS_JSON_PATH).not.toBe(STUDENT_PROGRESS_JSON_PATH)
    expect(READER_PROGRESS_JSON_PATH.endsWith(`${path.sep}reader-progress.json`)).toBe(true)
    expect(STUDENT_PROGRESS_JSON_PATH.endsWith(`${path.sep}student-progress.json`)).toBe(true)
  })

  it('reads a missing file as an empty store', async () => {
    const filePath = await tempFile()
    await expect(readContentProgressFromDisk(filePath)).resolves.toEqual({
      ok: true,
      store: { version: 1, byStudent: {} },
    })
  })

  it('writes only an explicit confirmation and keeps one record per part', async () => {
    const filePath = await tempFile()
    const saved = await postContentProgressResponse(confirm('part-story'), { filePath, now: NOW })
    expect(saved.status).toBe(200)
    expect(saved.body).toMatchObject({
      ok: true,
      studentId: 'stu_a',
      partKey: 'wonders::u3::lesson-1::part-story',
      record: { status: 'completed', source: 'end_class', updatedAt: NOW },
    })

    const again = await postContentProgressResponse(confirm('part-story'), {
      filePath,
      now: '2026-12-15T20:05:00.000Z',
    })
    expect(again.status).toBe(200)

    const loaded = await readContentProgressFromDisk(filePath)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(Object.keys(loaded.store.byStudent.stu_a?.parts ?? {})).toEqual([
      'wonders::u3::lesson-1::part-story',
    ])
    expect(loaded.store.byStudent.stu_a?.parts['wonders::u3::lesson-1::part-story']?.updatedAt).toBe(
      '2026-12-15T20:05:00.000Z',
    )
  })

  it('keeps concurrent confirms for different parts', async () => {
    const filePath = await tempFile()
    const [story, synonyms] = await Promise.all([
      postContentProgressResponse(confirm('part-story'), { filePath, now: NOW }),
      postContentProgressResponse(confirm('part-synonyms'), { filePath, now: NOW }),
    ])
    expect(story.status).toBe(200)
    expect(synonyms.status).toBe(200)
    const loaded = await readContentProgressFromDisk(filePath)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(Object.keys(loaded.store.byStudent.stu_a?.parts ?? {}).sort()).toEqual([
      contentProgressPartKey({
        bookId: 'wonders',
        unitId: 'u3',
        lessonId: 'lesson-1',
        partId: 'part-story',
      }),
      contentProgressPartKey({
        bookId: 'wonders',
        unitId: 'u3',
        lessonId: 'lesson-1',
        partId: 'part-synonyms',
      }),
    ].sort())
  })

  it('does not create a file when the body is a bookmark, and does not rewrite an unknown version', async () => {
    const missing = await tempFile()
    const rejected = await postContentProgressResponse(
      { progress: { wonders: { u3: { page: 6, updatedAt: NOW } } } },
      { filePath: missing },
    )
    expect(rejected.status).toBe(400)
    expect(rejected.body).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.bookmarks })
    await expect(access(missing)).rejects.toMatchObject({ code: 'ENOENT' })

    const versioned = await tempFile()
    const original = JSON.stringify({ version: 2, byStudent: { stu_a: { parts: {} } } })
    await writeFile(versioned, original, 'utf8')
    const blocked = await postContentProgressResponse(confirm('part-story'), { filePath: versioned, now: NOW })
    expect(blocked.status).toBe(409)
    expect(blocked.body).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.unsupportedVersion })
    expect(await readFile(versioned, 'utf8')).toBe(original)
  })

  it('filters a student on read and clears one part', async () => {
    const filePath = await tempFile()
    await postContentProgressResponse(confirm('part-story'), { filePath, now: NOW })
    await postContentProgressResponse(confirm('part-story', 'stu_b'), { filePath, now: NOW })

    const one = await getContentProgressResponse({ studentId: 'stu_b', filePath })
    expect(one.status).toBe(200)
    expect(one.body.studentId).toBe('stu_b')
    expect(Object.keys(one.body.parts as object)).toEqual(['wonders::u3::lesson-1::part-story'])

    const unknown = await getContentProgressResponse({ studentId: 'stu_missing', filePath })
    expect(unknown.status).toBe(200)
    expect(unknown.body.parts).toEqual({})

    const cleared = await postContentProgressResponse(
      {
        action: 'clear',
        confirmed: true,
        studentId: 'stu_a',
        part: { bookId: 'wonders', unitId: 'u3', lessonId: 'lesson-1', partId: 'part-story' },
      },
      { filePath },
    )
    expect(cleared.status).toBe(200)
    expect(cleared.body.record).toBeNull()

    const all = await getContentProgressResponse({ studentId: null, filePath })
    expect(all.status).toBe(200)
    const byStudent = all.body.byStudent as Record<string, { parts: Record<string, unknown> }>
    expect(byStudent.stu_a).toBeUndefined()
    expect(byStudent.stu_b?.parts['wonders::u3::lesson-1::part-story']).toMatchObject({
      status: 'completed',
    })
  })

  it('leaves corrupt and foreign files untouched when a write is refused', async () => {
    const corrupt = await tempFile()
    const corruptBody = '{ this is not json'
    await writeFile(corrupt, corruptBody, 'utf8')
    const refused = await postContentProgressResponse(confirm('part-story'), { filePath: corrupt, now: NOW })
    expect(refused.status).toBe(409)
    expect(refused.body).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.unreadable })
    expect(await readFile(corrupt, 'utf8')).toBe(corruptBody)
    const readBack = await getContentProgressResponse({ studentId: null, filePath: corrupt })
    expect(readBack.status).toBe(409)
    expect(await readFile(corrupt, 'utf8')).toBe(corruptBody)

    const foreign = await tempFile()
    const foreignBody = JSON.stringify({ progress: { wonders: { u3: { page: 4, updatedAt: NOW } } } })
    await writeFile(foreign, foreignBody, 'utf8')
    const foreignWrite = await postContentProgressResponse(confirm('part-story'), {
      filePath: foreign,
      now: NOW,
    })
    expect(foreignWrite.status).toBe(409)
    expect(await readFile(foreign, 'utf8')).toBe(foreignBody)

    const seeded = await postContentProgressResponse(
      {
        action: 'seed',
        confirmed: true,
        store: { version: 1, byStudent: {} },
      },
      { filePath: foreign },
    )
    expect(seeded.status).toBe(409)
    expect(await readFile(foreign, 'utf8')).toBe(foreignBody)
  })

  it('seeds an empty store once and does not replace an existing confirmation', async () => {
    const filePath = await tempFile()
    const seeded = await postContentProgressResponse(
      {
        action: 'seed',
        confirmed: true,
        store: {
          version: 1,
          byStudent: {
            stu_a: {
              parts: {
                'wonders::u3::lesson-1::part-story': {
                  status: 'completed',
                  updatedAt: NOW,
                  source: 'end_class',
                  confirmedInSessionId: 'session-14',
                  part: { bookId: 'wonders', unitId: 'u3', lessonId: 'lesson-1', partId: 'part-story' },
                },
              },
            },
          },
        },
      },
      { filePath },
    )
    expect(seeded.status).toBe(200)
    const again = await postContentProgressResponse(
      {
        action: 'seed',
        confirmed: true,
        store: {
          version: 1,
          byStudent: {
            stu_a: {
              parts: {
                'wonders::u3::lesson-1::part-other': {
                  status: 'completed',
                  updatedAt: NOW,
                  source: 'end_class',
                  part: { bookId: 'wonders', unitId: 'u3', lessonId: 'lesson-1', partId: 'part-other' },
                },
              },
            },
          },
        },
      },
      { filePath },
    )
    expect(again.status).toBe(409)
    expect(again.body).toMatchObject({ error: CONTENT_PROGRESS_ERRORS.alreadyExists })
    const loaded = await readContentProgressFromDisk(filePath)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(Object.keys(loaded.store.byStudent.stu_a?.parts ?? {})).toEqual([
      'wonders::u3::lesson-1::part-story',
    ])
  })

  it('restores a backup onto a missing, valid, or corrupt file and leaves foreign files', async () => {
    const store = {
      version: 1,
      byStudent: {
        stu_a: {
          parts: {
            'wonders::u3::lesson-1::part-story': {
              status: 'completed',
              updatedAt: NOW,
              source: 'end_class',
              part: { bookId: 'wonders', unitId: 'u3', lessonId: 'lesson-1', partId: 'part-story' },
            },
          },
        },
      },
    }
    const missing = await tempFile()
    const restored = await postContentProgressResponse(
      { action: 'restore', confirmed: true, store },
      { filePath: missing },
    )
    expect(restored.status).toBe(200)
    expect(JSON.parse(await readFile(missing, 'utf8'))).toMatchObject({
      byStudent: { stu_a: { parts: { 'wonders::u3::lesson-1::part-story': { status: 'completed' } } } },
    })

    const occupied = await tempFile()
    await writeFile(occupied, JSON.stringify({ version: 1, byStudent: {} }), 'utf8')
    const replaced = await postContentProgressResponse(
      { action: 'restore', confirmed: true, store },
      { filePath: occupied },
    )
    expect(replaced.status).toBe(200)
    expect(JSON.parse(await readFile(occupied, 'utf8')).byStudent.stu_a).toBeTruthy()

    const corrupt = await tempFile()
    await writeFile(corrupt, '{ this is not json', 'utf8')
    const repaired = await postContentProgressResponse(
      { action: 'restore', confirmed: true, store },
      { filePath: corrupt },
    )
    expect(repaired.status).toBe(200)
    expect(JSON.parse(await readFile(corrupt, 'utf8')).version).toBe(1)

    const foreign = await tempFile()
    const foreignBody = JSON.stringify({ progress: { wonders: { u3: { page: 4, updatedAt: NOW } } } })
    await writeFile(foreign, foreignBody, 'utf8')
    const refused = await postContentProgressResponse(
      { action: 'restore', confirmed: true, store },
      { filePath: foreign },
    )
    expect(refused.status).toBe(409)
    expect(await readFile(foreign, 'utf8')).toBe(foreignBody)

    const unsupported = await tempFile()
    const unsupportedBody = JSON.stringify({ version: 2, byStudent: {} })
    await writeFile(unsupported, unsupportedBody, 'utf8')
    const refusedVersion = await postContentProgressResponse(
      { action: 'restore', confirmed: true, store },
      { filePath: unsupported },
    )
    expect(refusedVersion.status).toBe(409)
    expect(await readFile(unsupported, 'utf8')).toBe(unsupportedBody)
  })

  it('refuses a whole-file replacement method', () => {
    expect(contentProgressMethodNotAllowed()).toMatchObject({
      status: 405,
      headers: { Allow: 'GET, POST' },
    })
  })

  it('does not reference bookmark or challenge-progress modules', async () => {
    const files = [
      path.join(process.cwd(), 'lib/students/content-progress.ts'),
      path.join(process.cwd(), 'lib/local-data/content-progress-disk-server.ts'),
      path.join(process.cwd(), 'app/api/local-data/content-progress/route.ts'),
      path.join(process.cwd(), 'lib/local-data/content-progress-disk-client.ts'),
    ]
    const sources = await Promise.all(files.map((file) => readFile(file, 'utf8')))
    for (const source of sources) {
      expect(source).not.toContain('reader-progress')
      expect(source).not.toContain('student-progress')
      expect(source).not.toContain('lib/books/progress')
      expect(source).not.toContain('getReaderProgress')
      expect(source).not.toContain('getSavedUnitPage')
      expect(source).not.toContain("from '@/lib/students/selectors'")
    }
  })
})
