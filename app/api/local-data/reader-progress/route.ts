import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import { normalizeReaderProgressDiskPayload } from '@/lib/local-data/reader-progress-disk-types'
import {
  readReaderProgressFromDisk,
  writeReaderProgressToDisk,
} from '@/lib/local-data/reader-progress-disk-server'

export const runtime = 'nodejs'

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const payload = await readReaderProgressFromDisk()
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
    return NextResponse.json({ ok: false, error: 'Expected reader progress payload.' }, { status: 400 })
  }
  const payload = normalizeReaderProgressDiskPayload(body)
  try {
    await writeReaderProgressToDisk(payload)
    return jsonWithDurableDisk({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
