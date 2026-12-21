import { NextResponse } from 'next/server'
import { isDurableDiskEnabled } from '@/lib/local-data/durable-disk'
import { DURABLE_DISK_DISABLED_ERROR } from '@/lib/local-data/durable-disk-response'

/** 503 before any disk read or write when durable disk is not configured. */
export function durableDiskDisabledResponse(): NextResponse | null {
  if (isDurableDiskEnabled()) return null
  return NextResponse.json(
    { ok: false, durableDisk: false, error: DURABLE_DISK_DISABLED_ERROR },
    { status: 503 },
  )
}

/** Success JSON for a disk route. The durableDisk flag is added only on 2xx while disk is enabled. */
export function jsonWithDurableDisk(
  body: Record<string, unknown>,
  init?: { status?: number; headers?: HeadersInit },
): NextResponse {
  if (!isDurableDiskEnabled()) {
    return NextResponse.json(
      { ok: false, durableDisk: false, error: DURABLE_DISK_DISABLED_ERROR },
      { status: 503 },
    )
  }
  const status = init?.status ?? 200
  if (status < 200 || status >= 300) return NextResponse.json(body, init)
  return NextResponse.json({ ...body, durableDisk: true }, init)
}
