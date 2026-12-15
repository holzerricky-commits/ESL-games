import 'server-only'

import path from 'node:path'
import { access, mkdir, readdir, unlink, writeFile } from 'node:fs/promises'
import {
  buildStudentAvatarDiceBearSpec,
  buildStudentAvatarDiceBearUrl,
  isStudentAvatarDiceBearStyle,
  studentAvatarPublicPath,
  type StudentAvatarDiceBearSpec,
} from '@/lib/students/student-avatar-spec'
import type { StudentPhotoKind } from '@/lib/students/student-photo-spec'

export type { StudentPhotoKind }

const PROJECT_ROOT = process.cwd()
const AVATARS_DIR = path.resolve(PROJECT_ROOT, 'public', 'student-avatars')
const COVERS_DIR = path.resolve(PROJECT_ROOT, 'public', 'student-covers')

const MAX_FILE_SIZE = 5 * 1024 * 1024

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

async function fileExists(absPath: string): Promise<boolean> {
  try {
    await access(absPath)
    return true
  } catch {
    return false
  }
}

function assertSafeStudentId(studentId: string): string {
  const trimmed = studentId.trim()
  if (!trimmed || !/^[\w-]+$/.test(trimmed)) {
    throw new Error('Invalid studentId.')
  }
  return trimmed
}

export function inferStudentPhotoExt(file: File): string | null {
  const mime = file.type.split(';')[0]?.trim().toLowerCase() ?? ''
  if (MIME_TO_EXT[mime]) return MIME_TO_EXT[mime]
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return '.jpg'
  if (lower.endsWith('.png')) return '.png'
  if (lower.endsWith('.webp')) return '.webp'
  if (lower.endsWith('.gif')) return '.gif'
  return null
}

export function isAllowedStudentPhoto(file: File): boolean {
  const mime = file.type.split(';')[0]?.trim().toLowerCase() ?? ''
  if (ALLOWED_MIME.has(mime)) return true
  return inferStudentPhotoExt(file) != null
}

export function validateStudentPhotoFile(file: File): string | null {
  if (file.size <= 0) return 'Uploaded file is empty.'
  if (file.size > MAX_FILE_SIZE) return 'Image exceeds 5MB upload limit.'
  if (!isAllowedStudentPhoto(file)) return 'Only JPG, PNG, WebP, and GIF images are supported.'
  return null
}

function avatarDiskPath(studentId: string): string {
  return path.resolve(AVATARS_DIR, `${studentId}.png`)
}

function withCacheBust(publicPath: string): string {
  return `${publicPath}?v=${Date.now()}`
}

async function downloadDiceBearPng(url: string): Promise<Buffer> {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`DiceBear fetch failed (${res.status})`)
  }
  return Buffer.from(await res.arrayBuffer())
}

/** Overwrite avatar PNG with the uploaded image (always saved as `.png`). */
export async function writeStudentAvatarPhoto(studentId: string, file: File): Promise<string> {
  const id = assertSafeStudentId(studentId)
  await mkdir(AVATARS_DIR, { recursive: true })
  const diskPath = avatarDiskPath(id)
  const buffer = Buffer.from(await file.arrayBuffer())
  await writeFile(diskPath, buffer)
  return withCacheBust(studentAvatarPublicPath(id))
}

/** Overwrite avatar PNG from a DiceBear library pick (downloaded server-side). */
export async function writeStudentAvatarFromLibrarySpec(
  studentId: string,
  spec: StudentAvatarDiceBearSpec,
): Promise<string> {
  const id = assertSafeStudentId(studentId)
  if (!isStudentAvatarDiceBearStyle(spec.style)) {
    throw new Error('Invalid avatar style.')
  }
  const seed = spec.seed.trim()
  const backgroundColor = spec.backgroundColor.trim().toLowerCase()
  if (!seed) throw new Error('seed is required.')
  if (!/^[0-9a-f]{6}$/.test(backgroundColor)) {
    throw new Error('Invalid backgroundColor.')
  }

  const url = buildStudentAvatarDiceBearUrl({
    style: spec.style,
    seed,
    backgroundColor,
  })
  const png = await downloadDiceBearPng(url)
  await mkdir(AVATARS_DIR, { recursive: true })
  await writeFile(avatarDiskPath(id), png)
  return withCacheBust(studentAvatarPublicPath(id))
}

/** Delete custom avatar and regenerate the stable DiceBear face. */
export async function resetStudentAvatarPhoto(studentId: string, name: string): Promise<string> {
  const id = assertSafeStudentId(studentId)
  const trimmedName = name.trim()
  if (!trimmedName) throw new Error('name is required.')

  const diskPath = avatarDiskPath(id)
  if (await fileExists(diskPath)) {
    await unlink(diskPath)
  }

  const spec = buildStudentAvatarDiceBearSpec(id, trimmedName)
  return writeStudentAvatarFromLibrarySpec(id, spec)
}

async function listCoverFilesForStudent(studentId: string): Promise<string[]> {
  try {
    const entries = await readdir(COVERS_DIR)
    return entries
      .filter((name) => name.startsWith(`${studentId}.`))
      .map((name) => path.resolve(COVERS_DIR, name))
  } catch {
    return []
  }
}

/** Save cover under `public/student-covers/{id}.{ext}`; remove any prior extension for this student. */
export async function writeStudentCoverPhoto(studentId: string, file: File): Promise<string> {
  const id = assertSafeStudentId(studentId)
  const ext = inferStudentPhotoExt(file)
  if (!ext) throw new Error('Could not determine image type.')

  await mkdir(COVERS_DIR, { recursive: true })
  for (const existing of await listCoverFilesForStudent(id)) {
    await unlink(existing)
  }

  const fileName = `${id}${ext}`
  const diskPath = path.resolve(COVERS_DIR, fileName)
  if (!diskPath.startsWith(COVERS_DIR)) {
    throw new Error('Invalid cover path.')
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  await writeFile(diskPath, buffer)
  return withCacheBust(`/student-covers/${fileName}`)
}

/** Remove cover file(s) for this student. */
export async function removeStudentCoverPhoto(studentId: string): Promise<void> {
  const id = assertSafeStudentId(studentId)
  for (const existing of await listCoverFilesForStudent(id)) {
    await unlink(existing)
  }
}
