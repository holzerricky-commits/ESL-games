import { NextRequest, NextResponse } from 'next/server'
import {
  copyTeacherAssetsForInvoice,
  readTeacherPaymentProfileFromDisk,
} from '@/lib/local-data/teacher-payment-disk-server'

export const runtime = 'nodejs'

/** Freeze live signature + QR into invoice-assets/{number}/. */
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 })
  }
  const number =
    body && typeof body === 'object' && typeof (body as { number?: unknown }).number === 'string'
      ? (body as { number: string }).number.trim()
      : ''
  if (!/^\d{3,}$/.test(number)) {
    return NextResponse.json({ ok: false, error: 'Invoice number is required.' }, { status: 400 })
  }

  try {
    const profile = await readTeacherPaymentProfileFromDisk()
    const assets = await copyTeacherAssetsForInvoice({
      invoiceNumber: number,
      signaturePath: profile.signaturePath,
      alipayQrPath: profile.alipayQrPath,
    })
    return NextResponse.json({
      ok: true,
      signatureAssetPath: assets.signatureAssetPath,
      alipayQrAssetPath: assets.alipayQrAssetPath,
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
