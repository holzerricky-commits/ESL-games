import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SAVE_BUSY_MESSAGE } from '@/lib/local-data/save-busy'

const fsMock = vi.hoisted(() => ({
  rename: null as null | ((from: string, to: string) => Promise<void>),
  writeFile: null as null | ((file: string, data: string, encoding: string) => Promise<void>),
}))

vi.mock('node:fs/promises', async () => {
  const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
  return {
    ...actual,
    rename: (from: string, to: string) => (fsMock.rename ? fsMock.rename(from, to) : actual.rename(from, to)),
    writeFile: (file: string, data: string, encoding: string) =>
      fsMock.writeFile ? fsMock.writeFile(file, data, encoding) : actual.writeFile(file, data, encoding),
  }
})

import { writeJsonFileAtomic } from '@/lib/local-data/write-json-file-atomic'

const dirs: string[] = []

afterEach(async () => {
  fsMock.rename = null
  fsMock.writeFile = null
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'json-atomic-'))
  dirs.push(dir)
  return dir
}

function busyError(): NodeJS.ErrnoException {
  const error = new Error('EPERM') as NodeJS.ErrnoException
  error.code = 'EPERM'
  return error
}

describe('writeJsonFileAtomic', () => {
  it('replaces an existing file and drops the temp file', async () => {
    const dir = await tempDir()
    const target = path.join(dir, 'students.json')
    await writeFile(`${target}.tmp`, 'stale', 'utf8')
    await writeFile(target, '{"old":true}', 'utf8')

    await writeJsonFileAtomic(target, { old: false, name: 'Ada' })

    expect(JSON.parse(await readFile(target, 'utf8'))).toEqual({ old: false, name: 'Ada' })
    const names = await readdir(dir)
    expect(names.filter((name) => name.endsWith('.tmp'))).toEqual([])
  })

  it('retries a Windows lock and then swaps the file in', async () => {
    const dir = await tempDir()
    const target = path.join(dir, 'students.json')
    const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
    let attempts = 0
    fsMock.rename = async (from, to) => {
      attempts += 1
      if (attempts < 3) throw busyError()
      await actual.rename(from, to)
    }

    await writeJsonFileAtomic(target, { n: 1 }, { delayMs: 1 })

    expect(attempts).toBe(3)
    expect(JSON.parse(await readFile(target, 'utf8'))).toEqual({ n: 1 })
  })

  it('writes in place when the rename stays locked', async () => {
    const dir = await tempDir()
    const target = path.join(dir, 'students.json')
    const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
    fsMock.rename = async () => {
      throw busyError()
    }

    await writeJsonFileAtomic(target, { n: 2 }, { attempts: 2, delayMs: 1 })

    expect(JSON.parse(await readFile(target, 'utf8'))).toEqual({ n: 2 })
    expect(fsMock.writeFile).toBeNull()
    await actual.access(target)
  })

  it('reports a short message when the file stays locked', async () => {
    const dir = await tempDir()
    const target = path.join(dir, 'students.json')
    const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fsMock.rename = async () => {
      throw busyError()
    }
    fsMock.writeFile = async (file, data, encoding) => {
      if (file.endsWith('.tmp')) {
        await actual.writeFile(file, data, encoding)
        return
      }
      throw busyError()
    }

    await expect(writeJsonFileAtomic(target, { n: 3 }, { attempts: 2, delayMs: 1 })).rejects.toThrow(
      SAVE_BUSY_MESSAGE,
    )
    errorSpy.mockRestore()
  })
})
