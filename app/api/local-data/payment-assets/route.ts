import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse } from '@/lib/local-data/durable-disk-route'
import {
  readInvoiceAssetBytes,
  readTeacherPaymentAssetBytes,
  type TeacherPaymentAssetKind,
} from '@/lib/local-data/teacher-payment-disk-server'

export const runtime = 'nodejs'

function parseKind(value: string | null): TeacherPaymentAssetKind | null {
  return value === 'signature' || value === 'alipay-qr' ? value : null
}

export async function GET(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const url = new URL(req.url)
    const scope = url.searchParams.get('scope')?.trim() ?? 'profile'
    const kind = parseKind(url.searchParams.get('kind'))
    if (!kind) {
      return NextResponse.json(
        { ok: false, error: 'kind (signature|alipay-qr) is required.' },
        { status: 400 },
      )
    }

    if (scope === 'invoice') {
      const number = url.searchParams.get('number')?.trim() ?? ''
      const asset = await readInvoiceAssetBytes(number, kind)
      if (!asset) {
        return NextResponse.json({ ok: false, error: 'Asset not found.' }, { status: 404 })
      }
      return new NextResponse(new Uint8Array(asset.bytes), {
        status: 200,
        headers: {
          'Content-Type': asset.contentType,
          'Cache-Control': 'private, max-age=3600',
        },
      })
    }

    const file = url.searchParams.get('file')?.trim() ?? ''
    if (!file) {
      return NextResponse.json({ ok: false, error: 'file is required for profile assets.' }, { status: 400 })
    }
    const asset = await readTeacherPaymentAssetBytes(kind, file)
    if (!asset) {
      return NextResponse.json({ ok: false, error: 'Asset not found.' }, { status: 404 })
    }
    return new NextResponse(new Uint8Array(asset.bytes), {
      status: 200,
      headers: {
        'Content-Type': asset.contentType,
        'Cache-Control': 'private, max-age=60',
      },
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
