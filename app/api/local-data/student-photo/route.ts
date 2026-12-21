import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import { readStudentsFromDisk, writeStudentsToDisk } from '@/lib/local-data/student-records-server'
import {
  isStudentAvatarDiceBearStyle,
  type StudentAvatarDiceBearSpec,
} from '@/lib/students/student-avatar-spec'
import type { StudentPhotoKind } from '@/lib/students/student-photo-spec'
import {
  removeStudentCoverPhoto,
  resetStudentAvatarPhoto,
  validateStudentPhotoFile,
  writeStudentAvatarFromLibrarySpec,
  writeStudentAvatarPhoto,
  writeStudentCoverPhoto,
} from '@/lib/students/student-photo-server'

export const runtime = 'nodejs'

function parseKind(value: unknown): StudentPhotoKind | null {
  return value === 'avatar' || value === 'cover' ? value : null
}

function parseLibrarySpec(body: Record<string, unknown>): StudentAvatarDiceBearSpec | null {
  const style = typeof body.style === 'string' ? body.style.trim() : ''
  const seed = typeof body.seed === 'string' ? body.seed.trim() : ''
  const backgroundColor =
    typeof body.backgroundColor === 'string' ? body.backgroundColor.trim().toLowerCase() : ''
  if (!isStudentAvatarDiceBearStyle(style) || !seed || !/^[0-9a-f]{6}$/.test(backgroundColor)) {
    return null
  }
  return { style, seed, backgroundColor }
}

async function handleLibraryApply(body: Record<string, unknown>) {
  const studentId = typeof body.studentId === 'string' ? body.studentId.trim() : ''
  const spec = parseLibrarySpec(body)
  if (!studentId || !spec) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Expected { studentId, source: "library", style, seed, backgroundColor }.',
      },
      { status: 400 },
    )
  }

  const students = await readStudentsFromDisk()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) {
    return NextResponse.json({ ok: false, error: 'Student not found.' }, { status: 404 })
  }

  const now = new Date().toISOString()
  const student = students[idx]!
  const avatarUrl = await writeStudentAvatarFromLibrarySpec(studentId, spec)
  students[idx] = { ...student, avatarUrl, updatedAt: now }
  await writeStudentsToDisk(students)
  return jsonWithDurableDisk({
    ok: true,
    kind: 'avatar',
    source: 'library',
    avatarUrl,
    coverPhotoUrl: student.coverPhotoUrl,
  })
}

async function handleMultipartUpload(req: NextRequest) {
  const form = await req.formData()
  const studentId = String(form.get('studentId') ?? '').trim()
  const kind = parseKind(String(form.get('kind') ?? '').trim())
  const file = form.get('file')

  if (!studentId || !kind || !(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: 'studentId, kind (avatar|cover), and file are required.' },
      { status: 400 },
    )
  }

  const validationError = validateStudentPhotoFile(file)
  if (validationError) {
    return NextResponse.json({ ok: false, error: validationError }, { status: 400 })
  }

  const students = await readStudentsFromDisk()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx < 0) {
    return NextResponse.json({ ok: false, error: 'Student not found.' }, { status: 404 })
  }

  const now = new Date().toISOString()
  const student = students[idx]!

  if (kind === 'avatar') {
    const avatarUrl = await writeStudentAvatarPhoto(studentId, file)
    students[idx] = { ...student, avatarUrl, updatedAt: now }
    await writeStudentsToDisk(students)
    return jsonWithDurableDisk({ ok: true, kind, avatarUrl, coverPhotoUrl: student.coverPhotoUrl })
  }

  const coverPhotoUrl = await writeStudentCoverPhoto(studentId, file)
  students[idx] = { ...student, coverPhotoUrl, updatedAt: now }
  await writeStudentsToDisk(students)
  return jsonWithDurableDisk({ ok: true, kind, avatarUrl: student.avatarUrl, coverPhotoUrl })
}

export async function POST(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const contentType = req.headers.get('content-type') ?? ''
    if (contentType.includes('application/json')) {
      const body = (await req.json()) as Record<string, unknown>
      if (body.source === 'library') {
        return await handleLibraryApply(body)
      }
      return NextResponse.json(
        { ok: false, error: 'Unsupported JSON photo request. Use source: "library".' },
        { status: 400 },
      )
    }
    return await handleMultipartUpload(req)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upload failed.'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const url = new URL(req.url)
    const studentId = url.searchParams.get('studentId')?.trim() ?? ''
    const kind = parseKind(url.searchParams.get('kind')?.trim() ?? '')

    if (!studentId || !kind) {
      return NextResponse.json(
        { ok: false, error: 'studentId and kind (avatar|cover) query params are required.' },
        { status: 400 },
      )
    }

    const students = await readStudentsFromDisk()
    const idx = students.findIndex((s) => s.id === studentId)
    if (idx < 0) {
      return NextResponse.json({ ok: false, error: 'Student not found.' }, { status: 404 })
    }

    const now = new Date().toISOString()
    const student = students[idx]!

    if (kind === 'avatar') {
      const avatarUrl = await resetStudentAvatarPhoto(studentId, student.name)
      students[idx] = { ...student, avatarUrl, updatedAt: now }
      await writeStudentsToDisk(students)
      return jsonWithDurableDisk({ ok: true, kind, avatarUrl, coverPhotoUrl: student.coverPhotoUrl })
    }

    await removeStudentCoverPhoto(studentId)
    const { coverPhotoUrl: _removed, ...rest } = student
    students[idx] = { ...rest, updatedAt: now }
    await writeStudentsToDisk(students)
    return jsonWithDurableDisk({ ok: true, kind, avatarUrl: student.avatarUrl, coverPhotoUrl: undefined })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Reset failed.'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
