import { NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import {
  allocateNextInvoiceNumber,
  peekNextInvoiceNumber,
} from '@/lib/local-data/teacher-payment-disk-server'

export const runtime = 'nodejs'

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const next = await peekNextInvoiceNumber()
    return jsonWithDurableDisk({ ok: true, next })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

/** Allocate and burn the next number. Never reused. */
export async function POST() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const number = await allocateNextInvoiceNumber()
    return jsonWithDurableDisk({ ok: true, number })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
