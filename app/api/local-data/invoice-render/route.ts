import { NextRequest, NextResponse } from 'next/server'
import { readInvoiceAssetBytes } from '@/lib/local-data/teacher-payment-disk-server'
import {
  renderPaymentInvoicePdf,
  renderPaymentInvoicePhonePng,
} from '@/lib/students/payment-invoice-render'
import { resolveStudentPaymentInvoices } from '@/lib/students/payment-invoice'
import type { StudentPaymentInvoice } from '@/lib/types'

export const runtime = 'nodejs'

function parseInvoice(body: unknown): StudentPaymentInvoice | null {
  if (!body || typeof body !== 'object') return null
  const row = body as { invoice?: unknown }
  const list = resolveStudentPaymentInvoices(row.invoice ? [row.invoice as StudentPaymentInvoice] : [])
  return list[0] ?? null
}

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const format =
    body && typeof body === 'object' && typeof (body as { format?: unknown }).format === 'string'
      ? (body as { format: string }).format.trim()
      : 'pdf'
  const invoice = parseInvoice(body)
  if (!invoice) {
    return NextResponse.json({ ok: false, error: 'Invoice payload is invalid.' }, { status: 400 })
  }

  try {
    const [signature, qr] = await Promise.all([
      readInvoiceAssetBytes(invoice.number, 'signature'),
      readInvoiceAssetBytes(invoice.number, 'alipay-qr'),
    ])

    if (format === 'png') {
      const png = await renderPaymentInvoicePhonePng(invoice, {
        qrBytes: qr?.bytes ?? null,
      })
      return new NextResponse(new Uint8Array(png), {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Content-Disposition': `attachment; filename="invoice-${invoice.number}.png"`,
        },
      })
    }

    const pdf = await renderPaymentInvoicePdf(invoice, {
      signatureBytes: signature?.bytes ?? null,
      qrBytes: qr?.bytes ?? null,
    })
    return new NextResponse(Buffer.from(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="invoice-${invoice.number}.pdf"`,
      },
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Render failed.'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
