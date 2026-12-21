import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('server-only', () => ({}))

vi.mock('@/lib/local-data/reader-progress-disk-server', () => ({
  readReaderProgressFromDisk: vi.fn(async () => ({ progress: {} })),
  writeReaderProgressToDisk: vi.fn(async () => {}),
}))

vi.mock('@/lib/local-data/saved-words-disk-server', () => ({
  readSavedWordsFromDisk: vi.fn(async () => ({ byStudent: {} })),
  writeSavedWordsToDisk: vi.fn(async () => {}),
}))

vi.mock('@/lib/local-data/content-progress-disk-server', () => ({
  getContentProgressResponse: vi.fn(async () => ({
    status: 200,
    body: { ok: true, version: 1, byStudent: {} },
  })),
  postContentProgressResponse: vi.fn(async () => ({ status: 200, body: { ok: true } })),
  contentProgressMethodNotAllowed: () => ({
    status: 405,
    headers: { Allow: 'GET, POST' },
    body: { ok: false, error: 'no' },
  }),
}))

vi.mock('@/lib/local-data/homework-disk-server', () => ({
  getHomeworkResponse: vi.fn(async () => ({
    status: 200,
    body: { ok: true, version: 1, byStudent: {} },
  })),
  postHomeworkResponse: vi.fn(async () => ({ status: 200, body: { ok: true } })),
  homeworkMethodNotAllowed: () => ({
    status: 405,
    headers: { Allow: 'GET, POST' },
    body: { ok: false, error: 'no' },
  }),
}))

import { getContentProgressResponse, postContentProgressResponse } from '@/lib/local-data/content-progress-disk-server'
import { getHomeworkResponse, postHomeworkResponse } from '@/lib/local-data/homework-disk-server'
import { readReaderProgressFromDisk, writeReaderProgressToDisk } from '@/lib/local-data/reader-progress-disk-server'
import { readSavedWordsFromDisk, writeSavedWordsToDisk } from '@/lib/local-data/saved-words-disk-server'
import { GET as getContent, POST as postContent } from '@/app/api/local-data/content-progress/route'
import { GET as getHomework, POST as postHomework } from '@/app/api/local-data/homework/route'
import { GET as getHomeworkFiles, POST as postHomeworkFiles } from '@/app/api/local-data/homework/files/route'
import { POST as postHomeworkAnalyze } from '@/app/api/local-data/homework/analyze/route'
import { GET as getReader, PUT as putReader } from '@/app/api/local-data/reader-progress/route'
import { GET as getWords, PUT as putWords } from '@/app/api/local-data/saved-words/route'

const envKeys = ['VERCEL', 'ESL_DURABLE_DISK'] as const
const previous: Record<string, string | undefined> = {}

function hostDiskOff() {
  process.env.VERCEL = '1'
  delete process.env.ESL_DURABLE_DISK
}

function localDiskOn() {
  delete process.env.VERCEL
  delete process.env.ESL_DURABLE_DISK
}

describe('local-data routes and explicit disk capability', () => {
  beforeEach(() => {
    for (const key of envKeys) previous[key] = process.env[key]
  })

  afterEach(() => {
    for (const key of envKeys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
    vi.clearAllMocks()
  })

  it('does not read or write reader progress, saved words, content progress, or homework when hosted disk is off', async () => {
    hostDiskOff()

    const reader = await getReader()
    expect(reader.status).toBe(503)
    expect(await reader.json()).toMatchObject({ ok: false, durableDisk: false })
    expect(readReaderProgressFromDisk).not.toHaveBeenCalled()

    const readerWrite = await putReader(
      new NextRequest('http://localhost/api/local-data/reader-progress', {
        method: 'PUT',
        body: JSON.stringify({ progress: { wonders: { u3: { page: 4 } } } }),
      }),
    )
    expect(readerWrite.status).toBe(503)
    expect(writeReaderProgressToDisk).not.toHaveBeenCalled()

    const words = await getWords()
    expect(words.status).toBe(503)
    expect(readSavedWordsFromDisk).not.toHaveBeenCalled()
    const wordsWrite = await putWords(
      new NextRequest('http://localhost/api/local-data/saved-words', {
        method: 'PUT',
        body: JSON.stringify({ byStudent: { stu_a: [{ word: 'oven' }] } }),
      }),
    )
    expect(wordsWrite.status).toBe(503)
    expect(writeSavedWordsToDisk).not.toHaveBeenCalled()

    const content = await getContent(new NextRequest('http://localhost/api/local-data/content-progress'))
    expect(content.status).toBe(503)
    expect(getContentProgressResponse).not.toHaveBeenCalled()
    const contentWrite = await postContent(
      new NextRequest('http://localhost/api/local-data/content-progress', {
        method: 'POST',
        body: JSON.stringify({ action: 'confirm', confirmed: true }),
      }),
    )
    expect(contentWrite.status).toBe(503)
    expect(postContentProgressResponse).not.toHaveBeenCalled()

    const homework = await getHomework()
    expect(homework.status).toBe(503)
    expect(getHomeworkResponse).not.toHaveBeenCalled()
    const homeworkWrite = await postHomework(
      new NextRequest('http://localhost/api/local-data/homework', {
        method: 'POST',
        body: JSON.stringify({ action: 'wrap' }),
      }),
    )
    expect(homeworkWrite.status).toBe(503)
    expect(postHomeworkResponse).not.toHaveBeenCalled()

    const files = await getHomeworkFiles(new NextRequest('http://localhost/api/local-data/homework/files'))
    expect(files.status).toBe(503)
    const filesWrite = await postHomeworkFiles(
      new NextRequest('http://localhost/api/local-data/homework/files', {
        method: 'POST',
        body: JSON.stringify({ action: 'restore', backup: { byStudent: {} } }),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(filesWrite.status).toBe(503)
    const analyze = await postHomeworkAnalyze(
      new NextRequest('http://localhost/api/local-data/homework/analyze', {
        method: 'POST',
        body: JSON.stringify({ studentId: 'stu_a', assignmentId: 'hwa_class-14', submissionId: 'hws_abcdefgh' }),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(analyze.status).toBe(503)
  })

  it('confirms durable disk on local reads and writes', async () => {
    localDiskOn()

    const reader = await getReader()
    expect(reader.status).toBe(200)
    expect(await reader.json()).toMatchObject({ ok: true, durableDisk: true, progress: {} })
    expect(readReaderProgressFromDisk).toHaveBeenCalledTimes(1)

    const readerWrite = await putReader(
      new NextRequest('http://localhost/api/local-data/reader-progress', {
        method: 'PUT',
        body: JSON.stringify({ progress: {} }),
      }),
    )
    expect(readerWrite.status).toBe(200)
    expect(await readerWrite.json()).toMatchObject({ ok: true, durableDisk: true })
    expect(writeReaderProgressToDisk).toHaveBeenCalledTimes(1)

    const words = await getWords()
    expect(await words.json()).toMatchObject({ ok: true, durableDisk: true })
    expect(readSavedWordsFromDisk).toHaveBeenCalledTimes(1)

    const content = await getContent(new NextRequest('http://localhost/api/local-data/content-progress'))
    expect(await content.json()).toMatchObject({ ok: true, durableDisk: true, version: 1 })
    expect(getContentProgressResponse).toHaveBeenCalledTimes(1)

    const homework = await getHomework()
    expect(await homework.json()).toMatchObject({ ok: true, durableDisk: true, version: 1 })
    expect(getHomeworkResponse).toHaveBeenCalledTimes(1)
  })
})
