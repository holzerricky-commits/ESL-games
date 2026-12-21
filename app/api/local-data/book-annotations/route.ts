import { NextRequest, NextResponse } from 'next/server'
import { normalizeBookAnnotationsDiskPayload } from '@/lib/local-data/book-annotations-disk-types'
import {
  readBookAnnotationsFromDisk,
  writeBookAnnotationsToDisk,
} from '@/lib/local-data/book-annotations-disk-server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'

export const runtime = 'nodejs'

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const payload = await readBookAnnotationsFromDisk()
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
    return NextResponse.json({ ok: false, error: 'Expected annotation payload object.' }, { status: 400 })
  }
  const payload = normalizeBookAnnotationsDiskPayload(body)
  try {
    await writeBookAnnotationsToDisk(payload)
    return jsonWithDurableDisk({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
