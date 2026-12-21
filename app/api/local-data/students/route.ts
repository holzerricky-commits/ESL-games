import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import { readStudentsFromDisk, writeStudentsToDisk } from '@/lib/local-data/student-records-server'
import type { StudentRecord } from '@/lib/types'

export const runtime = 'nodejs'

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const students = await readStudentsFromDisk()
    return jsonWithDurableDisk({ ok: true, students })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 })
  }
  const students =
    body && typeof body === 'object' && 'students' in body && Array.isArray((body as { students: unknown }).students)
      ? ((body as { students: StudentRecord[] }).students ?? [])
      : null
  if (!students) {
    return NextResponse.json({ ok: false, error: 'Expected { students: StudentRecord[] }.' }, { status: 400 })
  }
  try {
    // Photo uploads write students.json directly. A debounced client PUT with an
    // older in-memory snapshot must not wipe newer avatarUrl / coverPhotoUrl.
    const existing = await readStudentsFromDisk()
    const existingById = new Map(existing.map((student) => [student.id, student]))
    const merged = students.map((incoming) => {
      const prev = existingById.get(incoming.id)
      if (!prev) return incoming
      const incomingTs = Date.parse(incoming.updatedAt || '') || 0
      const prevTs = Date.parse(prev.updatedAt || '') || 0
      if (incomingTs >= prevTs) return incoming
      const next: StudentRecord = {
        ...incoming,
        avatarUrl: prev.avatarUrl ?? incoming.avatarUrl,
        updatedAt: prev.updatedAt,
      }
      if (prev.coverPhotoUrl) {
        next.coverPhotoUrl = prev.coverPhotoUrl
      } else {
        delete next.coverPhotoUrl
      }
      return next
    })
    await writeStudentsToDisk(merged)
    return jsonWithDurableDisk({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
