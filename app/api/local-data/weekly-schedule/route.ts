import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import { normalizeWeeklyScheduleDiskPayload } from '@/lib/local-data/weekly-schedule-disk-types'
import {
  readWeeklyScheduleFromDisk,
  writeWeeklyScheduleToDisk,
} from '@/lib/local-data/weekly-schedule-disk-server'

export const runtime = 'nodejs'

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const payload = await readWeeklyScheduleFromDisk()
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
    return NextResponse.json({ ok: false, error: 'Expected weekly schedule payload.' }, { status: 400 })
  }
  const payload = normalizeWeeklyScheduleDiskPayload(body)
  try {
    await writeWeeklyScheduleToDisk(payload)
    return jsonWithDurableDisk({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
