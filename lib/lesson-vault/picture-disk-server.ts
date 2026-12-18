import { mkdir, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { getStudentWorkRoot } from '@/lib/students/student-work-path'
import { LESSON_VAULT_PICTURE_MIME_BY_EXT } from '@/lib/lesson-vault/picture-paths'

/** `student-work/<studentId>/vault`, or null if the id would escape the root. */
export function vaultDirFor(studentId: string): string | null {
  const root = getStudentWorkRoot()
  const dir = path.resolve(root, studentId, 'vault')
  return dir.startsWith(root + path.sep) ? dir : null
}

/** Picture files for one card (normally zero or one). */
export async function listCardFiles(dir: string, cardId: string): Promise<string[]> {
  try {
    const names = await readdir(dir)
    return names.filter((name) => {
      const ext = path.extname(name).toLowerCase()
      return name.slice(0, -ext.length) === cardId && ext in LESSON_VAULT_PICTURE_MIME_BY_EXT
    })
  } catch {
    return []
  }
}

/** Name, mtime, and size of the card's picture files, for a later unchanged check. */
export type VaultPictureFileStamp = {
  name: string
  mtimeMs: number
  size: number
}

export async function stampVaultPictureFiles(dir: string, cardId: string): Promise<VaultPictureFileStamp[]> {
  const names = (await listCardFiles(dir, cardId)).sort()
  const out: VaultPictureFileStamp[] = []
  for (const name of names) {
    try {
      const info = await stat(path.join(dir, name))
      out.push({ name, mtimeMs: info.mtimeMs, size: info.size })
    } catch {
      out.push({ name, mtimeMs: -1, size: -1 })
    }
  }
  return out
}

export function vaultPictureStampsMatch(
  expected: readonly VaultPictureFileStamp[],
  current: readonly VaultPictureFileStamp[],
): boolean {
  if (expected.length !== current.length) return false
  for (let i = 0; i < expected.length; i += 1) {
    const left = expected[i]!
    const right = current[i]!
    if (left.name !== right.name || left.mtimeMs !== right.mtimeMs || left.size !== right.size) return false
  }
  return true
}

/**
 * Writes the card's picture, replacing any file with another extension.
 * With `onlyIfStamp`, leaves the file alone when it changed after the stamp
 * (a photo dropped while a download was in flight).
 * Returns false when that stamp no longer matches.
 */
export async function writeVaultPictureFile(
  dir: string,
  cardId: string,
  bytes: Uint8Array,
  ext: string,
  options?: { onlyIfStamp?: readonly VaultPictureFileStamp[] },
): Promise<boolean> {
  await mkdir(dir, { recursive: true })
  const fileName = `${cardId}${ext}`
  const absFile = path.join(dir, fileName)
  const tmpFile = `${absFile}.${Date.now()}.tmp`
  await writeFile(tmpFile, bytes)
  try {
    if (options?.onlyIfStamp) {
      const now = await stampVaultPictureFiles(dir, cardId)
      if (!vaultPictureStampsMatch(options.onlyIfStamp, now)) {
        await unlink(tmpFile).catch(() => {})
        return false
      }
    }
    for (const old of await listCardFiles(dir, cardId)) {
      if (old !== fileName) await unlink(path.join(dir, old)).catch(() => {})
    }
    await rename(tmpFile, absFile)
    return true
  } catch (err) {
    await unlink(tmpFile).catch(() => {})
    throw err
  }
}
