import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyBackupPayloadAsync,
  buildBackupPayloadAsync,
  LOCAL_DATA_BACKUP_KIND,
  validateBackupPayload,
} from '@/lib/local-data-backup'
import { CONTENT_PROGRESS_BROWSER_KEY } from '@/lib/students/content-progress'
import { HOMEWORK_BROWSER_KEY } from '@/lib/students/homework'
import { HOMEWORK_FILES_BACKUP_KEY } from '@/lib/students/homework-files'

describe('validateBackupPayload', () => {
  it('accepts minimal valid payload', () => {
    const p = validateBackupPayload({
      kind: LOCAL_DATA_BACKUP_KIND,
      version: 1,
      exportedAt: '2026-05-02T12:00:00.000Z',
      localStorage: { esl_quizzes: '[]', esl_students: null },
    })
    expect(p).not.toBeNull()
    expect(p!.localStorage['esl_quizzes']).toBe('[]')
    expect(p!.localStorage['esl_students']).toBeNull()
  })

  it('rejects bad keys', () => {
    expect(
      validateBackupPayload({
        version: 1,
        localStorage: { evil: '{}' },
      }),
    ).toBeNull()
  })

  it('rejects non-string values', () => {
    expect(
      validateBackupPayload({
        version: 1,
        localStorage: { esl_quizzes: 123 },
      }),
    ).toBeNull()
  })
})

describe('content progress in the shared backup', () => {
  const storage = new Map<string, string>()

  beforeEach(() => {
    storage.clear()
    const ls = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value)
      },
      removeItem: (key: string) => {
        storage.delete(key)
      },
      clear: () => storage.clear(),
      key: (index: number) => Array.from(storage.keys())[index] ?? null,
      get length() {
        return storage.size
      },
    }
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: ls })
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: ls },
    })
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    storage.clear()
    vi.unstubAllGlobals()
  })

  it('downloads content-progress from durable disk', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/api/local-data/content-progress')) {
          return Response.json({
            ok: true,
            durableDisk: true,
            version: 1,
            byStudent: { stu_a: { parts: { 'wonders::u3::lesson-1::part-story': { status: 'completed' } } } },
          })
        }
        return Response.json({ ok: false, durableDisk: false }, { status: 503 })
      }),
    )

    const payload = await buildBackupPayloadAsync()
    expect(payload.localStorage[CONTENT_PROGRESS_BROWSER_KEY]).toContain('part-story')
    expect(payload.localStorage[CONTENT_PROGRESS_BROWSER_KEY]).toContain('stu_a')
  })

  it('keeps a browser content-progress copy when the disk response is not durable', async () => {
    const browser = JSON.stringify({ version: 1, byStudent: { stu_a: { parts: { kept: true } } } })
    storage.set(CONTENT_PROGRESS_BROWSER_KEY, browser)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ok: true, version: 1, byStudent: {} })),
    )

    const payload = await buildBackupPayloadAsync()
    expect(payload.localStorage[CONTENT_PROGRESS_BROWSER_KEY]).toBe(browser)
  })

  it('restores content progress and still restores an older backup that omits it', async () => {
    const calls: Array<{ url: string; body: string }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url: String(url), body: String(init?.body ?? '') })
        return Response.json({ ok: true, durableDisk: true })
      }),
    )

    const withContent = validateBackupPayload({
      kind: LOCAL_DATA_BACKUP_KIND,
      version: 1,
      exportedAt: '2026-12-15T20:00:00.000Z',
      localStorage: {
        esl_students: '[]',
        [CONTENT_PROGRESS_BROWSER_KEY]: JSON.stringify({ version: 1, byStudent: { stu_a: { parts: {} } } }),
      },
    })
    expect(withContent).not.toBeNull()
    await applyBackupPayloadAsync(withContent!)
    const contentCall = calls.find((call) => call.url.includes('/api/local-data/content-progress'))
    expect(contentCall?.body).toContain('"action":"restore"')
    expect(contentCall?.body).toContain('stu_a')

    calls.length = 0
    const older = validateBackupPayload({
      kind: LOCAL_DATA_BACKUP_KIND,
      version: 1,
      exportedAt: '2026-05-02T12:00:00.000Z',
      localStorage: {
        esl_students: '[{"id":"stu_a"}]',
        esl_book_reader_progress_v1: '{"wonders":{}}',
        esl_saved_words_v1: '{"byStudent":{}}',
      },
    })
    expect(older).not.toBeNull()
    await applyBackupPayloadAsync(older!)
    expect(calls.some((call) => call.url.includes('/api/local-data/content-progress'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/api/local-data/students') && call.body.includes('stu_a'))).toBe(true)
    expect(calls.some((call) => call.url.includes('/api/local-data/reader-progress'))).toBe(true)
    expect(calls.some((call) => call.url.includes('/api/local-data/saved-words'))).toBe(true)
  })

  it('downloads homework from durable disk and restores it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/api/local-data/homework/files')) {
          return Response.json({
            ok: true,
            durableDisk: true,
            byStudent: {
              stu_a: {
                hwf_abcdefgh: {
                  dataUrl: 'data:image/png;base64,aaaa',
                  assignmentId: 'hwa_class-14',
                  submissionId: 'hws_abcdefgh',
                },
              },
            },
          })
        }
        if (String(url).includes('/api/local-data/homework')) {
          return Response.json({
            ok: true,
            durableDisk: true,
            version: 1,
            byStudent: {
              stu_a: {
                assignments: {
                  'hwa_class-14': { id: 'hwa_class-14', description: 'Read the story' },
                },
              },
            },
          })
        }
        return Response.json({ ok: false, durableDisk: false }, { status: 503 })
      }),
    )

    const payload = await buildBackupPayloadAsync()
    expect(payload.localStorage[HOMEWORK_BROWSER_KEY]).toContain('Read the story')
    expect(payload.localStorage[HOMEWORK_BROWSER_KEY]).toContain('hwa_class-14')
    expect(payload.localStorage[HOMEWORK_FILES_BACKUP_KEY]).toContain('hwf_abcdefgh')

    const calls: Array<{ url: string; body: string }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url: String(url), body: String(init?.body ?? '') })
        return Response.json({ ok: true, durableDisk: true })
      }),
    )
    const backup = validateBackupPayload(payload)
    expect(backup).not.toBeNull()
    await applyBackupPayloadAsync(backup!)
    const homeworkCall = calls.find(
      (call) => call.url.includes('/api/local-data/homework') && !call.url.includes('/files'),
    )
    expect(homeworkCall?.body).toContain('"action":"restore"')
    expect(homeworkCall?.body).toContain('Read the story')
    const filesCall = calls.find((call) => call.url.includes('/api/local-data/homework/files'))
    expect(filesCall?.body).toContain('"action":"restore"')
    expect(filesCall?.body).toContain('hwf_abcdefgh')
    expect(storage.get(HOMEWORK_FILES_BACKUP_KEY)).toBeUndefined()
  })

  it('keeps a browser homework copy when the disk response is not durable', async () => {
    const browser = JSON.stringify({ version: 1, byStudent: { stu_a: { assignments: { kept: true } } } })
    storage.set(HOMEWORK_BROWSER_KEY, browser)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ok: true, version: 1, byStudent: {} })),
    )

    const payload = await buildBackupPayloadAsync()
    expect(payload.localStorage[HOMEWORK_BROWSER_KEY]).toBe(browser)
  })
})
