import { randomBytes } from 'node:crypto'
import { chmod, mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { SAVE_BUSY_MESSAGE } from '@/lib/local-data/save-busy'

const BUSY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES'])

function errorCode(error: unknown): string {
  if (!error || typeof error !== 'object' || !('code' in error)) return ''
  return String((error as { code?: string }).code ?? '')
}

function isBusyError(error: unknown): boolean {
  return BUSY_CODES.has(errorCode(error))
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Write JSON beside the target, then swap it into place.
 * Windows often returns EPERM for that swap while Defender, OneDrive, or a
 * file watcher still has the destination open. The lock is usually gone
 * within a second, so the rename is retried before anything is reported.
 */
export async function writeJsonFileAtomic(
  filePath: string,
  value: unknown,
  options?: { attempts?: number; delayMs?: number },
): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const body = JSON.stringify(value, null, 2)
  const tmp = `${filePath}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(tmp, body, 'utf8')

  const attempts = Math.max(1, options?.attempts ?? 8)
  const delayMs = options?.delayMs ?? 40
  await chmod(filePath, 0o666).catch(() => undefined)

  let renamed = false
  let saved = false
  let lastError: unknown
  try {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        await rename(tmp, filePath)
        renamed = true
        saved = true
        return
      } catch (error) {
        lastError = error
        if (!isBusyError(error) || attempt === attempts - 1) break
        await delay(Math.min(delayMs * (attempt + 1), 200))
      }
    }

    try {
      await writeFile(filePath, body, 'utf8')
      saved = true
      return
    } catch (error) {
      lastError = error
    }
  } finally {
    if (!renamed) await unlink(tmp).catch(() => undefined)
    if (saved) await unlink(`${filePath}.tmp`).catch(() => undefined)
  }

  if (isBusyError(lastError)) {
    console.error(`Could not replace ${filePath}`, lastError)
    throw new Error(SAVE_BUSY_MESSAGE)
  }
  throw lastError instanceof Error ? lastError : new Error(SAVE_BUSY_MESSAGE)
}
