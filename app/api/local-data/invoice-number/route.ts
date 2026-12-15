import { NextResponse } from 'next/server'
import {
  allocateNextInvoiceNumber,
  peekNextInvoiceNumber,
} from '@/lib/local-data/teacher-payment-disk-server'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const next = await peekNextInvoiceNumber()
    return NextResponse.json({ ok: true, next })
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
