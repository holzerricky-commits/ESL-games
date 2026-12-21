import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import { readStudentProgressFromDisk, writeStudentProgressToDisk } from '@/lib/local-data/student-records-server'
import type { StudentProgressRecord } from '@/lib/types'

export const runtime = 'nodejs'

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const progress = await readStudentProgressFromDisk()
    return jsonWithDurableDisk({ ok: true, progress })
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
  const progress =
    body && typeof body === 'object' && 'progress' in body && typeof (body as { progress: unknown }).progress === 'object'
      ? ((body as { progress: Record<string, StudentProgressRecord> }).progress ?? {})
      : null
  if (!progress || Array.isArray(progress)) {
    return NextResponse.json({ ok: false, error: 'Expected { progress: Record<string, StudentProgressRecord> }.' }, { status: 400 })
  }
  try {
    await writeStudentProgressToDisk(progress)
    return jsonWithDurableDisk({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
