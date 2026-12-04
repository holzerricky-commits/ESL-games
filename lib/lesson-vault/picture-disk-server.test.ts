import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { stampVaultPictureFiles, writeVaultPictureFile } from './picture-disk-server'

describe('writeVaultPictureFile onlyIfStamp', () => {
  let dir: string

  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  it('keeps a picture that landed while a choice download was in flight', async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'vault-pic-'))
    const cardId = 'card-1'
    expect(await writeVaultPictureFile(dir, cardId, Buffer.from('auto-png'), '.png')).toBe(true)
    const stamp = await stampVaultPictureFiles(dir, cardId)

    expect(await writeVaultPictureFile(dir, cardId, Buffer.from('teacher-jpg'), '.jpg')).toBe(true)

    const wrote = await writeVaultPictureFile(dir, cardId, Buffer.from('choice-png'), '.png', {
      onlyIfStamp: stamp,
    })
    expect(wrote).toBe(false)
    expect(await readFile(path.join(dir, `${cardId}.jpg`), 'utf8')).toBe('teacher-jpg')
    await expect(readFile(path.join(dir, `${cardId}.png`))).rejects.toThrow()
  })

  it('replaces the picture when nothing else wrote during the download', async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'vault-pic-'))
    const cardId = 'card-2'
    expect(await writeVaultPictureFile(dir, cardId, Buffer.from('auto-jpg'), '.jpg')).toBe(true)
    const stamp = await stampVaultPictureFiles(dir, cardId)

    const wrote = await writeVaultPictureFile(dir, cardId, Buffer.from('choice-jpg'), '.jpg', {
      onlyIfStamp: stamp,
    })
    expect(wrote).toBe(true)
    expect(await readFile(path.join(dir, `${cardId}.jpg`), 'utf8')).toBe('choice-jpg')
  })
})
