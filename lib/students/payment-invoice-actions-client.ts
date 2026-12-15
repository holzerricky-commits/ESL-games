'use client'

import { DEFAULT_PAY_CURRENCY } from '@/lib/students/payment-agreement'
import {
  isTeacherPaymentProfileComplete,
  type TeacherPaymentProfile,
} from '@/lib/students/payment-invoice'
import {
  downloadBlob,
  fetchInvoiceArtifactBlob,
} from '@/lib/students/payment-invoice-render-client'
import {
  markStudentPaymentInvoicePaid,
  sendStudentPaymentInvoice,
} from '@/lib/students/selectors'
import {
  allocateInvoiceNumber,
  fetchPaymentFxQuote,
  freezeInvoiceAssets,
} from '@/lib/students/teacher-payment-client'
import type { StudentPaymentInvoiceView } from '@/lib/students/types'
import { getStudents } from '@/lib/storage'
import { resolveStudentPaymentAgreement } from '@/lib/students/payment-agreement'

export type IssueStudentPaymentDraftResult =
  | {
      ok: true
      invoiceNumber: string
      fx: { rate: number; rateDate: string }
    }
  | {
      ok: false
      error: string
      code?: 'profile_incomplete' | 'fx' | 'allocate' | 'assets' | 'send'
      fx?: { rate: number; rateDate: string } | null
    }

export type MarkInvoicePaidFromFormResult =
  | { ok: true }
  | { ok: false; error: string }

/** Parse the Mark paid amount field (major units) into whole minor units. */
export function parsePaidAmountMinor(paidAmountText: string): number | null {
  const amount = Number(paidAmountText.trim())
  if (!Number.isFinite(amount) || amount < 0) return null
  return Math.round(amount * 100)
}

/** Date input YYYY-MM-DD → noon UTC ISO, or now if empty. */
export function paidAtFromDateText(paidDateText: string): string {
  const trimmed = paidDateText.trim()
  if (!trimmed) return new Date().toISOString()
  return `${trimmed}T12:00:00.000Z`
}

/**
 * Issue (mark sent) the open draft for a student — same pipeline as student Payments:
 * profile gate → live FX → allocate number → freeze assets → send.
 */
export async function issueStudentPaymentDraft(input: {
  studentId: string
  teacherProfile: TeacherPaymentProfile
  /** When set, skip a second student lookup for pay currency. */
  payCurrency?: string
}): Promise<IssueStudentPaymentDraftResult> {
  if (!isTeacherPaymentProfileComplete(input.teacherProfile)) {
    return {
      ok: false,
      code: 'profile_incomplete',
      error: 'Add your name, email, signature, and Alipay QR in Settings before you can issue.',
    }
  }

  let payCurrency = input.payCurrency?.trim()
  if (!payCurrency) {
    const student = getStudents().find((row) => row.id === input.studentId)
    if (!student) return { ok: false, code: 'send', error: 'Student not found.' }
    payCurrency =
      resolveStudentPaymentAgreement(student.paymentAgreement).payCurrency || DEFAULT_PAY_CURRENCY
  }

  const fx = await fetchPaymentFxQuote(payCurrency || DEFAULT_PAY_CURRENCY)
  if (!fx.ok || fx.rate === undefined || !fx.rateDate) {
    return {
      ok: false,
      code: 'fx',
      error: fx.error ?? 'Could not fetch the exchange rate.',
      fx: null,
    }
  }

  const allocated = await allocateInvoiceNumber()
  if (!allocated.ok || !allocated.number) {
    return {
      ok: false,
      code: 'allocate',
      error: allocated.error ?? 'Could not allocate an invoice number.',
      fx: { rate: fx.rate, rateDate: fx.rateDate },
    }
  }

  const assets = await freezeInvoiceAssets(allocated.number)
  if (!assets.ok) {
    return {
      ok: false,
      code: 'assets',
      error: assets.error ?? 'Could not freeze invoice images.',
      fx: { rate: fx.rate, rateDate: fx.rateDate },
    }
  }

  const result = sendStudentPaymentInvoice(input.studentId, {
    number: allocated.number,
    teacherName: input.teacherProfile.name,
    teacherEmail: input.teacherProfile.email,
    fxRate: fx.rate,
    fxRateDate: fx.rateDate,
    signatureAssetPath: assets.signatureAssetPath,
    alipayQrAssetPath: assets.alipayQrAssetPath,
  })
  if (!result.ok) {
    return {
      ok: false,
      code: 'send',
      error: result.error,
      fx: { rate: fx.rate, rateDate: fx.rateDate },
    }
  }

  return {
    ok: true,
    invoiceNumber: result.invoice.number,
    fx: { rate: fx.rate, rateDate: fx.rateDate },
  }
}

export async function copyInvoicePasteMessage(
  message: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await navigator.clipboard.writeText(message)
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not copy.' }
  }
}

export async function downloadInvoiceArtifactFile(
  invoice: StudentPaymentInvoiceView,
  format: 'pdf' | 'png',
): Promise<{ ok: true } | { ok: false; error: string }> {
  const result = await fetchInvoiceArtifactBlob(invoice, format)
  if (!result.ok) return { ok: false, error: result.error }
  downloadBlob(result.blob, `invoice-${invoice.number}.${format}`)
  return { ok: true }
}

export function markInvoicePaidFromForm(input: {
  studentId: string
  invoiceNumber: string
  paidDateText: string
  paidAmountText: string
}): MarkInvoicePaidFromFormResult {
  const amountReceivedMinor = parsePaidAmountMinor(input.paidAmountText)
  if (amountReceivedMinor === null) {
    return { ok: false, error: 'Enter the amount received.' }
  }
  const result = markStudentPaymentInvoicePaid(input.studentId, input.invoiceNumber, {
    paidAt: paidAtFromDateText(input.paidDateText),
    amountReceivedMinor,
  })
  if (!result.ok) return { ok: false, error: result.error }
  return { ok: true }
}
