import { NextRequest, NextResponse } from 'next/server'
import {
  allocateNextInvoiceNumber,
  peekNextInvoiceNumber,
  peekNextInvoiceSequence,
  reconcileInvoiceSequence,
  writeInvoiceSequenceNext,
} from '@/lib/local-data/teacher-payment-disk-server'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const [next, sequenceNext] = await Promise.all([
      peekNextInvoiceNumber(),
      peekNextInvoiceSequence(),
    ])
    return NextResponse.json({ ok: true, next, sequenceNext })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

/** Allocate and burn the next number. Never reused. */
export async function POST() {
  try {
    const number = await allocateNextInvoiceNumber()
    return NextResponse.json({ ok: true, number })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

/** Restore or reconcile the sequence counter. Never rewinds behind issued invoices. */
export async function PUT(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 })
  }
  try {
    const nextRaw =
      body && typeof body === 'object' && typeof (body as { next?: unknown }).next === 'number'
        ? (body as { next: number }).next
        : null
    const sequenceNext =
      nextRaw !== null && Number.isInteger(nextRaw) && nextRaw >= 1
        ? await writeInvoiceSequenceNext(nextRaw)
        : await reconcileInvoiceSequence()
    return NextResponse.json({ ok: true, sequenceNext })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
