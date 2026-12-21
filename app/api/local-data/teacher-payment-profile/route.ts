import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import {
  readTeacherPaymentProfileFromDisk,
  removeTeacherPaymentAsset,
  validateTeacherPaymentAssetFile,
  writeTeacherPaymentAsset,
  writeTeacherPaymentProfileToDisk,
} from '@/lib/local-data/teacher-payment-disk-server'
import {
  applyTeacherPaymentProfilePatch,
  normalizeTeacherPaymentProfile,
} from '@/lib/students/payment-invoice'

export const runtime = 'nodejs'

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const profile = await readTeacherPaymentProfileFromDisk()
    return jsonWithDurableDisk({ ok: true, profile })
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
  const current = await readTeacherPaymentProfileFromDisk()
  const patch =
    body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const applied = applyTeacherPaymentProfilePatch(current, {
    name: typeof patch.name === 'string' ? patch.name : undefined,
    email: typeof patch.email === 'string' ? patch.email : undefined,
    signaturePath:
      patch.signaturePath === null
        ? null
        : typeof patch.signaturePath === 'string'
          ? patch.signaturePath
          : undefined,
    alipayQrPath:
      patch.alipayQrPath === null
        ? null
        : typeof patch.alipayQrPath === 'string'
          ? patch.alipayQrPath
          : undefined,
  })
  if (!applied.ok) {
    return NextResponse.json({ ok: false, error: applied.error }, { status: 400 })
  }
  try {
    const profile = await writeTeacherPaymentProfileToDisk(applied.profile)
    return jsonWithDurableDisk({ ok: true, profile })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const form = await req.formData()
    const kindRaw = String(form.get('kind') ?? '').trim()
    const kind = kindRaw === 'signature' || kindRaw === 'alipay-qr' ? kindRaw : null
    const file = form.get('file')
    if (!kind || !(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: 'kind (signature|alipay-qr) and file are required.' },
        { status: 400 },
      )
    }
    const validationError = validateTeacherPaymentAssetFile(file)
    if (validationError) {
      return NextResponse.json({ ok: false, error: validationError }, { status: 400 })
    }

    const { path: assetPath } = await writeTeacherPaymentAsset(kind, file)
    const current = await readTeacherPaymentProfileFromDisk()
    const next = normalizeTeacherPaymentProfile({
      ...current,
      ...(kind === 'signature' ? { signaturePath: assetPath } : { alipayQrPath: assetPath }),
    })
    const profile = await writeTeacherPaymentProfileToDisk(next)
    return jsonWithDurableDisk({ ok: true, profile, path: assetPath })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Upload failed.'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  try {
    const url = new URL(req.url)
    const kindRaw = url.searchParams.get('kind')?.trim() ?? ''
    const kind = kindRaw === 'signature' || kindRaw === 'alipay-qr' ? kindRaw : null
    if (!kind) {
      return NextResponse.json(
        { ok: false, error: 'kind (signature|alipay-qr) query param is required.' },
        { status: 400 },
      )
    }
    await removeTeacherPaymentAsset(kind)
    const current = await readTeacherPaymentProfileFromDisk()
    const next = normalizeTeacherPaymentProfile({
      ...current,
      ...(kind === 'signature' ? { signaturePath: null } : { alipayQrPath: null }),
    })
    const profile = await writeTeacherPaymentProfileToDisk(next)
    return jsonWithDurableDisk({ ok: true, profile })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Remove failed.'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
