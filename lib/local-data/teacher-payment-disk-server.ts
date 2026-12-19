import 'server-only'

import { access, copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  INVOICE_ASSETS_DIR,
  INVOICE_SEQUENCE_JSON_PATH,
  TEACHER_PAYMENT_ASSETS_DIR,
  TEACHER_PAYMENT_PROFILE_JSON_PATH,
} from '@/lib/local-data/student-records-paths'
import { writeJsonFileAtomic } from '@/lib/local-data/write-json-file-atomic'
import { readStudentsFromDisk } from '@/lib/local-data/student-records-server'
import {
  formatInvoiceSequenceNumber,
  highestIssuedInvoiceSequence,
  nextInvoiceSequenceNumber,
  normalizeTeacherPaymentProfile,
  type TeacherPaymentProfile,
} from '@/lib/students/payment-invoice'

let writeQueue = Promise.resolve()

function enqueueWrite<T>(writer: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(writer)
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

async function fileExists(absPath: string): Promise<boolean> {
  try {
    await access(absPath)
    return true
  } catch {
    return false
  }
}

const MAX_FILE_SIZE = 5 * 1024 * 1024
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

export type TeacherPaymentAssetKind = 'signature' | 'alipay-qr'

function withCacheBust(publicPath: string): string {
  const sep = publicPath.includes('?') ? '&' : '?'
  return `${publicPath}${sep}v=${Date.now()}`
}

export function inferPaymentAssetExt(file: File): string | null {
  const mime = file.type.split(';')[0]?.trim().toLowerCase() ?? ''
  if (MIME_TO_EXT[mime]) return MIME_TO_EXT[mime]
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return '.jpg'
  if (lower.endsWith('.png')) return '.png'
  if (lower.endsWith('.webp')) return '.webp'
  if (lower.endsWith('.gif')) return '.gif'
  return null
}

export function validateTeacherPaymentAssetFile(file: File): string | null {
  if (file.size <= 0) return 'Uploaded file is empty.'
  if (file.size > MAX_FILE_SIZE) return 'Image exceeds 5MB upload limit.'
  if (!inferPaymentAssetExt(file)) return 'Only JPG, PNG, WebP, and GIF images are supported.'
  const mime = file.type.split(';')[0]?.trim().toLowerCase() ?? ''
  if (mime && !ALLOWED_MIME.has(mime) && !inferPaymentAssetExt(file)) {
    return 'Only JPG, PNG, WebP, and GIF images are supported.'
  }
  return null
}

function assetFileName(kind: TeacherPaymentAssetKind, ext: string): string {
  return kind === 'signature' ? `signature${ext}` : `alipay-qr${ext}`
}

function assetApiPath(kind: TeacherPaymentAssetKind, fileName: string): string {
  return `/api/local-data/payment-assets?scope=profile&kind=${kind}&file=${encodeURIComponent(fileName)}`
}

export async function readTeacherPaymentProfileFromDisk(): Promise<TeacherPaymentProfile> {
  try {
    const raw = await readFile(TEACHER_PAYMENT_PROFILE_JSON_PATH, 'utf8')
    return normalizeTeacherPaymentProfile(JSON.parse(raw) as unknown)
  } catch {
    return normalizeTeacherPaymentProfile(null)
  }
}

export async function writeTeacherPaymentProfileToDisk(
  profile: TeacherPaymentProfile,
): Promise<TeacherPaymentProfile> {
  const normalized = normalizeTeacherPaymentProfile(profile)
  await enqueueWrite(async () => {
    await writeJsonFileAtomic(TEACHER_PAYMENT_PROFILE_JSON_PATH, normalized)
  })
  return normalized
}

async function clearMatchingAssets(kind: TeacherPaymentAssetKind): Promise<void> {
  await mkdir(TEACHER_PAYMENT_ASSETS_DIR, { recursive: true })
  const { readdir } = await import('node:fs/promises')
  const entries = await readdir(TEACHER_PAYMENT_ASSETS_DIR).catch(() => [] as string[])
  const prefix = kind === 'signature' ? 'signature.' : 'alipay-qr.'
  for (const name of entries) {
    if (!name.startsWith(prefix) && name !== (kind === 'signature' ? 'signature' : 'alipay-qr')) {
      continue
    }
    await unlink(path.join(TEACHER_PAYMENT_ASSETS_DIR, name)).catch(() => {})
  }
}

export async function writeTeacherPaymentAsset(
  kind: TeacherPaymentAssetKind,
  file: File,
): Promise<{ path: string }> {
  const ext = inferPaymentAssetExt(file)
  if (!ext) throw new Error('Unsupported image type.')
  await mkdir(TEACHER_PAYMENT_ASSETS_DIR, { recursive: true })
  await clearMatchingAssets(kind)
  const fileName = assetFileName(kind, ext)
  const diskPath = path.join(TEACHER_PAYMENT_ASSETS_DIR, fileName)
  await writeFile(diskPath, Buffer.from(await file.arrayBuffer()))
  return { path: withCacheBust(assetApiPath(kind, fileName)) }
}

export async function removeTeacherPaymentAsset(kind: TeacherPaymentAssetKind): Promise<void> {
  await clearMatchingAssets(kind)
}

export async function readTeacherPaymentAssetBytes(
  kind: TeacherPaymentAssetKind,
  fileName: string,
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const safe = path.basename(fileName)
  if (!safe || safe !== fileName) return null
  const expectedPrefix = kind === 'signature' ? 'signature.' : 'alipay-qr.'
  if (!safe.startsWith(expectedPrefix)) return null
  const abs = path.join(TEACHER_PAYMENT_ASSETS_DIR, safe)
  if (!(await fileExists(abs))) return null
  const bytes = await readFile(abs)
  const ext = path.extname(safe).toLowerCase()
  const contentType =
    ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.gif'
          ? 'image/gif'
          : 'image/png'
  return { bytes, contentType }
}

export async function readInvoiceAssetBytes(
  invoiceNumber: string,
  kind: TeacherPaymentAssetKind,
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const number = invoiceNumber.trim()
  if (!/^\d{3,}$/.test(number)) return null
  const dir = path.join(INVOICE_ASSETS_DIR, number)
  if (!(await fileExists(dir))) return null
  const { readdir } = await import('node:fs/promises')
  const entries = await readdir(dir).catch(() => [] as string[])
  const prefix = kind === 'signature' ? 'signature.' : 'alipay-qr.'
  const fileName = entries.find((name) => name.startsWith(prefix))
  if (!fileName) return null
  const abs = path.join(dir, fileName)
  const bytes = await readFile(abs)
  const ext = path.extname(fileName).toLowerCase()
  const contentType =
    ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.gif'
          ? 'image/gif'
          : 'image/png'
  return { bytes, contentType }
}

function profileAssetDiskPathFromApiPath(apiPath: string | null | undefined): string | null {
  if (!apiPath) return null
  try {
    const url = new URL(apiPath, 'http://local')
    const file = url.searchParams.get('file')
    const kind = url.searchParams.get('kind')
    if (!file || (kind !== 'signature' && kind !== 'alipay-qr')) return null
    const safe = path.basename(file)
    if (!safe) return null
    return path.join(TEACHER_PAYMENT_ASSETS_DIR, safe)
  } catch {
    return null
  }
}

/**
 * Copy live profile signature + QR into invoice-assets/{number}/.
 * Returns API paths pointing at the frozen copies.
 */
export async function copyTeacherAssetsForInvoice(input: {
  invoiceNumber: string
  signaturePath: string | null
  alipayQrPath: string | null
}): Promise<{ signatureAssetPath: string | null; alipayQrAssetPath: string | null }> {
  const number = input.invoiceNumber.trim()
  if (!/^\d{3,}$/.test(number)) {
    return { signatureAssetPath: null, alipayQrAssetPath: null }
  }
  const destDir = path.join(INVOICE_ASSETS_DIR, number)
  await mkdir(destDir, { recursive: true })

  async function copyOne(
    kind: TeacherPaymentAssetKind,
    sourceApiPath: string | null,
  ): Promise<string | null> {
    const source = profileAssetDiskPathFromApiPath(sourceApiPath)
    if (!source || !(await fileExists(source))) return null
    const ext = path.extname(source) || '.png'
    const destName = assetFileName(kind, ext)
    const dest = path.join(destDir, destName)
    await copyFile(source, dest)
    return `/api/local-data/payment-assets?scope=invoice&number=${encodeURIComponent(number)}&kind=${kind}`
  }

  const signatureAssetPath = await copyOne('signature', input.signaturePath)
  const alipayQrAssetPath = await copyOne('alipay-qr', input.alipayQrPath)
  return { signatureAssetPath, alipayQrAssetPath }
}

type InvoiceSequenceFile = { next: number }

function isMissingFileError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: unknown }).code === 'ENOENT',
  )
}

async function readSequenceFile(): Promise<InvoiceSequenceFile> {
  try {
    const raw = await readFile(INVOICE_SEQUENCE_JSON_PATH, 'utf8')
    const parsed = JSON.parse(raw) as { next?: unknown }
    if (typeof parsed.next === 'number' && Number.isInteger(parsed.next) && parsed.next >= 1) {
      return { next: parsed.next }
    }
    throw new Error('Invoice sequence file is invalid.')
  } catch (error) {
    if (isMissingFileError(error)) return { next: 1 }
    throw error instanceof Error ? error : new Error('Could not read the invoice sequence.')
  }
}

async function resolvedNextSequence(): Promise<number> {
  const current = await readSequenceFile()
  const highest = highestIssuedInvoiceSequence(await readStudentsFromDisk())
  return nextInvoiceSequenceNumber(current.next, highest)
}

/**
 * Allocate the next global invoice number. Never reused, including after a failed save.
 * Single-process mutex via the write queue.
 * If the sequence file is missing or behind issued invoices, continue after the highest number.
 */
export async function allocateNextInvoiceNumber(): Promise<string> {
  return enqueueWrite(async () => {
    const next = await resolvedNextSequence()
    const number = formatInvoiceSequenceNumber(next)
    await writeJsonFileAtomic(INVOICE_SEQUENCE_JSON_PATH, { next: next + 1 })
    return number
  })
}

export async function peekNextInvoiceNumber(): Promise<string> {
  return formatInvoiceSequenceNumber(await resolvedNextSequence())
}

export async function peekNextInvoiceSequence(): Promise<number> {
  return resolvedNextSequence()
}

/**
 * Persist the next sequence value used after a backup restore.
 * Never rewinds behind an invoice already on the roster.
 */
export async function writeInvoiceSequenceNext(next: number): Promise<number> {
  return enqueueWrite(async () => {
    const highest = highestIssuedInvoiceSequence(await readStudentsFromDisk())
    const resolved = nextInvoiceSequenceNumber(next, highest)
    await writeJsonFileAtomic(INVOICE_SEQUENCE_JSON_PATH, { next: resolved })
    return resolved
  })
}

/** After students are restored, keep the counter ahead of every restored invoice. */
export async function reconcileInvoiceSequence(): Promise<number> {
  return enqueueWrite(async () => {
    const next = await resolvedNextSequence()
    await writeJsonFileAtomic(INVOICE_SEQUENCE_JSON_PATH, { next })
    return next
  })
}
