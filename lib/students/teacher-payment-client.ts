'use client'

import {
  isTeacherPaymentProfileComplete,
  normalizeTeacherPaymentProfile,
  type TeacherPaymentProfile,
  type TeacherPaymentProfileInput,
} from '@/lib/students/payment-invoice'

export type { TeacherPaymentProfile }

export async function fetchTeacherPaymentProfile(): Promise<{
  ok: boolean
  profile: TeacherPaymentProfile
  error?: string
}> {
  try {
    const res = await fetch('/api/local-data/teacher-payment-profile', { cache: 'no-store' })
    const payload = (await res.json()) as {
      ok?: boolean
      profile?: unknown
      error?: string
    }
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        profile: normalizeTeacherPaymentProfile(null),
        error: payload.error ?? 'Could not load payment profile.',
      }
    }
    return { ok: true, profile: normalizeTeacherPaymentProfile(payload.profile) }
  } catch (e) {
    return {
      ok: false,
      profile: normalizeTeacherPaymentProfile(null),
      error: e instanceof Error ? e.message : 'Could not load payment profile.',
    }
  }
}

export async function saveTeacherPaymentProfile(
  patch: TeacherPaymentProfileInput,
): Promise<{ ok: boolean; profile: TeacherPaymentProfile; error?: string }> {
  try {
    const res = await fetch('/api/local-data/teacher-payment-profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const payload = (await res.json()) as {
      ok?: boolean
      profile?: unknown
      error?: string
    }
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        profile: normalizeTeacherPaymentProfile(null),
        error: payload.error ?? 'Could not save payment profile.',
      }
    }
    return { ok: true, profile: normalizeTeacherPaymentProfile(payload.profile) }
  } catch (e) {
    return {
      ok: false,
      profile: normalizeTeacherPaymentProfile(null),
      error: e instanceof Error ? e.message : 'Could not save payment profile.',
    }
  }
}

export async function uploadTeacherPaymentAsset(
  kind: 'signature' | 'alipay-qr',
  file: File,
): Promise<{ ok: boolean; profile: TeacherPaymentProfile; error?: string }> {
  try {
    const form = new FormData()
    form.set('kind', kind)
    form.set('file', file)
    const res = await fetch('/api/local-data/teacher-payment-profile', {
      method: 'POST',
      body: form,
    })
    const payload = (await res.json()) as {
      ok?: boolean
      profile?: unknown
      error?: string
    }
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        profile: normalizeTeacherPaymentProfile(null),
        error: payload.error ?? 'Upload failed.',
      }
    }
    return { ok: true, profile: normalizeTeacherPaymentProfile(payload.profile) }
  } catch (e) {
    return {
      ok: false,
      profile: normalizeTeacherPaymentProfile(null),
      error: e instanceof Error ? e.message : 'Upload failed.',
    }
  }
}

export async function removeTeacherPaymentAsset(
  kind: 'signature' | 'alipay-qr',
): Promise<{ ok: boolean; profile: TeacherPaymentProfile; error?: string }> {
  try {
    const res = await fetch(
      `/api/local-data/teacher-payment-profile?kind=${encodeURIComponent(kind)}`,
      { method: 'DELETE' },
    )
    const payload = (await res.json()) as {
      ok?: boolean
      profile?: unknown
      error?: string
    }
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        profile: normalizeTeacherPaymentProfile(null),
        error: payload.error ?? 'Remove failed.',
      }
    }
    return { ok: true, profile: normalizeTeacherPaymentProfile(payload.profile) }
  } catch (e) {
    return {
      ok: false,
      profile: normalizeTeacherPaymentProfile(null),
      error: e instanceof Error ? e.message : 'Remove failed.',
    }
  }
}

export async function fetchPaymentFxQuote(payCurrency: string): Promise<{
  ok: boolean
  rate?: number
  rateDate?: string
  error?: string
}> {
  try {
    const res = await fetch(
      `/api/local-data/payment-fx?currency=${encodeURIComponent(payCurrency || 'RMB')}`,
      { cache: 'no-store' },
    )
    const payload = (await res.json()) as {
      ok?: boolean
      rate?: number
      rateDate?: string
      error?: string
    }
    if (!res.ok || !payload.ok || typeof payload.rate !== 'number' || !payload.rateDate) {
      return { ok: false, error: payload.error ?? 'Could not fetch the exchange rate.' }
    }
    return { ok: true, rate: payload.rate, rateDate: payload.rateDate }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Could not fetch the exchange rate.',
    }
  }
}

export async function allocateInvoiceNumber(): Promise<{
  ok: boolean
  number?: string
  error?: string
}> {
  try {
    const res = await fetch('/api/local-data/invoice-number', { method: 'POST' })
    const payload = (await res.json()) as { ok?: boolean; number?: string; error?: string }
    if (!res.ok || !payload.ok || !payload.number) {
      return { ok: false, error: payload.error ?? 'Could not allocate an invoice number.' }
    }
    return { ok: true, number: payload.number }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Could not allocate an invoice number.',
    }
  }
}

export async function freezeInvoiceAssets(number: string): Promise<{
  ok: boolean
  signatureAssetPath?: string | null
  alipayQrAssetPath?: string | null
  error?: string
}> {
  try {
    const res = await fetch('/api/local-data/invoice-assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ number }),
    })
    const payload = (await res.json()) as {
      ok?: boolean
      signatureAssetPath?: string | null
      alipayQrAssetPath?: string | null
      error?: string
    }
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error ?? 'Could not freeze invoice images.' }
    }
    return {
      ok: true,
      signatureAssetPath: payload.signatureAssetPath ?? null,
      alipayQrAssetPath: payload.alipayQrAssetPath ?? null,
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Could not freeze invoice images.',
    }
  }
}

export { isTeacherPaymentProfileComplete }
