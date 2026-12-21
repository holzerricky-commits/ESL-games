import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import { normalizeLessonBoardLinksDiskPayload } from '@/lib/local-data/lesson-board-links-disk-types'
import {
  readLessonBoardLinksFromDisk,
  writeLessonBoardLinksToDisk,
} from '@/lib/local-data/lesson-board-links-disk-server'

export const runtime = 'nodejs'

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const payload = await readLessonBoardLinksFromDisk()
    return jsonWithDurableDisk({ ok: true, ...payload })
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
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'Expected lesson-board links payload.' }, { status: 400 })
  }
  const payload = normalizeLessonBoardLinksDiskPayload(body)
  try {
    await writeLessonBoardLinksToDisk(payload)
    return jsonWithDurableDisk({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
