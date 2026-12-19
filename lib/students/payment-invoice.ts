import { formatUsdCents } from '@/lib/students/payment-agreement'
import { formatBillingMonthLabel, formatBillingPeriodLabel } from '@/lib/students/payment-catch-up'
import type { PaymentDraftBuiltView } from '@/lib/students/payment-draft'
import { formatPayMinor, normalizeFxRate, payMinorFromUsdCents } from '@/lib/students/payment-fx'
import type { StudentPaymentInvoiceView } from '@/lib/students/types'
import type {
  StudentPaymentDraftKind,
  StudentPaymentInvoice,
  StudentPaymentInvoiceLine,
  StudentPaymentInvoiceStatus,
} from '@/lib/types'

export type TeacherPaymentProfile = {
  name: string
  email: string
  /** Public or API path to the signature image. */
  signaturePath: string | null
  /** Public or API path to the Alipay QR image. */
  alipayQrPath: string | null
}

export type TeacherPaymentProfileInput = {
  name?: string
  email?: string
  signaturePath?: string | null
  alipayQrPath?: string | null
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function formatInvoiceNumberLabel(number: string): string {
  return `#${number}`
}

/** Pad a positive integer sequence into "001". */
export function formatInvoiceSequenceNumber(seq: number): string {
  if (!Number.isInteger(seq) || seq < 1) return '001'
  return String(seq).padStart(3, '0')
}

/** Parse a stored invoice number such as "005" into 5. */
export function parseInvoiceSequenceNumber(number: string): number | null {
  const trimmed = number.trim()
  if (!/^\d{3,}$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isInteger(value) || value < 1) return null
  return value
}

/**
 * Highest invoice number still present on the roster.
 * Raw numbers count even when the rest of the invoice row is incomplete.
 */
export function highestIssuedInvoiceSequence(
  students: ReadonlyArray<{
    paymentInvoices?: ReadonlyArray<{ number?: unknown } | null> | null
  }>,
): number {
  let highest = 0
  for (const student of students) {
    const invoices = student.paymentInvoices
    if (!Array.isArray(invoices)) continue
    for (const invoice of invoices) {
      const raw = invoice && typeof invoice === 'object' ? invoice.number : null
      const value = typeof raw === 'string' ? parseInvoiceSequenceNumber(raw) : null
      if (value !== null && value > highest) highest = value
    }
  }
  return highest
}

/** Next unused sequence value. Never goes backwards past an issued number. */
export function nextInvoiceSequenceNumber(storedNext: number, highestIssued: number): number {
  const stored = Number.isInteger(storedNext) && storedNext >= 1 ? storedNext : 1
  const floor = Number.isInteger(highestIssued) && highestIssued >= 0 ? highestIssued + 1 : 1
  return Math.max(stored, floor)
}

/** True when any student already has this invoice number. */
export function invoiceNumberAlreadyUsed(
  students: ReadonlyArray<{
    paymentInvoices?: ReadonlyArray<{ number?: unknown } | null> | null
  }>,
  number: string,
): boolean {
  const wanted = number.trim()
  if (!wanted) return false
  for (const student of students) {
    const invoices = student.paymentInvoices
    if (!Array.isArray(invoices)) continue
    for (const invoice of invoices) {
      const raw = invoice && typeof invoice === 'object' ? invoice.number : null
      if (typeof raw === 'string' && raw.trim() === wanted) return true
    }
  }
  return false
}

export function isTeacherPaymentProfileComplete(
  profile: TeacherPaymentProfile | null | undefined,
): boolean {
  if (!profile) return false
  if (!profile.name.trim()) return false
  if (!EMAIL_RE.test(profile.email.trim())) return false
  if (!profile.signaturePath?.trim()) return false
  if (!profile.alipayQrPath?.trim()) return false
  return true
}

export function normalizeTeacherPaymentProfile(
  raw: unknown,
): TeacherPaymentProfile {
  const row = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const name = typeof row.name === 'string' ? row.name.trim() : ''
  const email = typeof row.email === 'string' ? row.email.trim() : ''
  const signaturePath =
    typeof row.signaturePath === 'string' && row.signaturePath.trim()
      ? row.signaturePath.trim()
      : null
  const alipayQrPath =
    typeof row.alipayQrPath === 'string' && row.alipayQrPath.trim()
      ? row.alipayQrPath.trim()
      : null
  return { name, email, signaturePath, alipayQrPath }
}

export function applyTeacherPaymentProfilePatch(
  current: TeacherPaymentProfile,
  patch: TeacherPaymentProfileInput,
): { ok: true; profile: TeacherPaymentProfile } | { ok: false; error: string } {
  const next: TeacherPaymentProfile = { ...current }
  if (patch.name !== undefined) {
    const name = patch.name.trim()
    if (name.length > 80) return { ok: false, error: 'Name is too long.' }
    next.name = name
  }
  if (patch.email !== undefined) {
    const email = patch.email.trim()
    if (email && !EMAIL_RE.test(email)) return { ok: false, error: 'Use a valid email.' }
    next.email = email
  }
  if (patch.signaturePath !== undefined) {
    next.signaturePath =
      typeof patch.signaturePath === 'string' && patch.signaturePath.trim()
        ? patch.signaturePath.trim()
        : null
  }
  if (patch.alipayQrPath !== undefined) {
    next.alipayQrPath =
      typeof patch.alipayQrPath === 'string' && patch.alipayQrPath.trim()
        ? patch.alipayQrPath.trim()
        : null
  }
  return { ok: true, profile: next }
}

function uniqueSortedIds(ids: ReadonlyArray<string>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of ids) {
    const id = raw.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out.sort()
}

/** Class ids covered by a non-void invoice. */
export function coveredClassIdsFromInvoices(
  invoices: ReadonlyArray<Pick<StudentPaymentInvoice, 'status' | 'coveredClassIds'>>,
): Set<string> {
  const out = new Set<string>()
  for (const invoice of invoices) {
    if (invoice.status === 'void') continue
    for (const id of invoice.coveredClassIds) {
      if (typeof id === 'string' && id.trim()) out.add(id.trim())
    }
  }
  return out
}

/**
 * After void, release classes that are not still listed on a later sent/paid invoice.
 * `voided` is the invoice being voided (still with its covered ids).
 */
export function releasedClassIdsAfterVoid(
  voided: Pick<StudentPaymentInvoice, 'number' | 'coveredClassIds'>,
  invoices: ReadonlyArray<Pick<StudentPaymentInvoice, 'number' | 'status' | 'coveredClassIds'>>,
): string[] {
  const stillCovered = new Set<string>()
  for (const invoice of invoices) {
    if (invoice.number === voided.number) continue
    if (invoice.status === 'void') continue
    for (const id of invoice.coveredClassIds) {
      if (id.trim()) stillCovered.add(id.trim())
    }
  }
  return voided.coveredClassIds.filter((id) => id.trim() && !stillCovered.has(id.trim()))
}

export type FreezePaymentDraftInput = {
  draft: PaymentDraftBuiltView
  number: string
  studentName: string
  teacherName: string
  teacherEmail: string
  payCurrency: string
  fxRate: number
  fxRateDate: string
  sentAt?: string
  signatureAssetPath?: string | null
  alipayQrAssetPath?: string | null
}

/**
 * Freeze a built draft into a sent invoice. Refuses empty drafts.
 * Gift-only months ($0) and custom-price classes are allowed.
 * Rate on the invoice is a display average; each line stores its own rate.
 */
export function freezePaymentDraftToInvoice(
  input: FreezePaymentDraftInput,
): { ok: true; invoice: StudentPaymentInvoice } | { ok: false; error: string } {
  const number = input.number.trim()
  if (!/^\d{3,}$/.test(number)) {
    return { ok: false, error: 'Invoice number is invalid.' }
  }
  if (input.draft.chargedClassCount <= 0 || input.draft.totalUsdCents === null) {
    return { ok: false, error: 'Nothing to send. Set a rate and keep at least one class.' }
  }
  const fxRate = normalizeFxRate(input.fxRate)
  if (fxRate === null) return { ok: false, error: 'Exchange rate is missing.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fxRateDate.trim())) {
    return { ok: false, error: 'Exchange rate date is missing.' }
  }
  const teacherName = input.teacherName.trim()
  const teacherEmail = input.teacherEmail.trim()
  if (!teacherName || !EMAIL_RE.test(teacherEmail)) {
    return { ok: false, error: 'Add your name and email before issuing.' }
  }

  const totalUsdCents = input.draft.totalUsdCents
  const totalPayMinor = payMinorFromUsdCents(totalUsdCents, fxRate)
  if (totalPayMinor === null) return { ok: false, error: 'Could not compute the pay amount.' }

  const coveredClassIds = uniqueSortedIds(
    input.draft.months.flatMap((month) =>
      month.classes.filter((row) => !row.waived).map((row) => row.classId),
    ),
  )
  if (coveredClassIds.length === 0) {
    return { ok: false, error: 'Nothing to send. Keep at least one class.' }
  }

  const paidClassCount = input.draft.months
    .flatMap((month) => month.classes.filter((row) => !row.waived && !row.isGift))
    .length
  const rateUsdCents =
    paidClassCount > 0 && totalUsdCents > 0
      ? Math.round(totalUsdCents / paidClassCount)
      : 0

  const lines: StudentPaymentInvoiceLine[] = []
  for (const month of input.draft.months) {
    for (const amountLine of month.amountLines) {
      if (amountLine.amountUsdCents === null || amountLine.rateUsdCents === null) {
        return { ok: false, error: 'Nothing to send. Set a rate and keep at least one class.' }
      }
      const line: StudentPaymentInvoiceLine = {
        monthKey: month.monthKey,
        durationMinutes: amountLine.durationMinutes,
        classCount: amountLine.classCount,
        amountUsdCents: amountLine.amountUsdCents,
        rateUsdCents: amountLine.rateUsdCents,
        dateLabels: [...amountLine.dateLabels],
      }
      if (amountLine.title?.trim()) line.title = amountLine.title.trim()
      lines.push(line)
    }
  }

  const invoice: StudentPaymentInvoice = {
    number,
    status: 'sent',
    kind: input.draft.kind,
    monthKey: input.draft.kind === 'month' ? input.draft.monthKey : null,
    studentName: input.studentName.trim() || 'Student',
    teacherName,
    teacherEmail,
    payCurrency: input.payCurrency.trim().toUpperCase() || 'RMB',
    rateUsdCents,
    totalUsdCents,
    totalPayMinor,
    fxRate,
    fxRateDate: input.fxRateDate.trim(),
    sentAt: input.sentAt?.trim() || new Date().toISOString(),
    coveredClassIds,
    lines,
  }
  if (input.signatureAssetPath?.trim()) {
    invoice.signatureAssetPath = input.signatureAssetPath.trim()
  }
  if (input.alipayQrAssetPath?.trim()) {
    invoice.alipayQrAssetPath = input.alipayQrAssetPath.trim()
  }
  return { ok: true, invoice }
}

export function markPaymentInvoicePaid(
  invoice: StudentPaymentInvoice,
  input: { paidAt: string; amountReceivedMinor: number },
): { ok: true; invoice: StudentPaymentInvoice } | { ok: false; error: string } {
  if (invoice.status === 'void') return { ok: false, error: 'This invoice is void.' }
  if (invoice.status === 'paid') return { ok: false, error: 'Already marked paid.' }
  const paidAt = input.paidAt.trim()
  if (!paidAt) return { ok: false, error: 'Pick a paid date.' }
  if (!Number.isInteger(input.amountReceivedMinor) || input.amountReceivedMinor < 0) {
    return { ok: false, error: 'Amount received must be zero or more.' }
  }
  return {
    ok: true,
    invoice: {
      ...invoice,
      status: 'paid',
      paidAt,
      amountReceivedMinor: input.amountReceivedMinor,
    },
  }
}

/** Unpaid (sent) invoices can be deleted. Paid stay; legacy void rows can be deleted to clean up. */
export function canDeletePaymentInvoice(
  invoice: Pick<StudentPaymentInvoice, 'status'>,
): { ok: true } | { ok: false; error: string } {
  if (invoice.status === 'paid') {
    return { ok: false, error: 'Paid invoices cannot be deleted.' }
  }
  if (invoice.status !== 'sent' && invoice.status !== 'void') {
    return { ok: false, error: 'Only unpaid invoices can be deleted.' }
  }
  return { ok: true }
}

/** Quiet roster chip. Prefer unpaid over draft when both exist. */
export function resolveStudentPaymentMarker(input: {
  onParentInvoices: boolean
  hasDraft: boolean
  invoices: ReadonlyArray<Pick<StudentPaymentInvoice, 'status'>>
}): 'draft' | 'unpaid' | null {
  if (!input.onParentInvoices) return null
  const hasUnpaid = input.invoices.some((row) => row.status === 'sent')
  if (hasUnpaid) return 'unpaid'
  if (input.hasDraft) return 'draft'
  return null
}

function invoicePeriodTitle(invoice: StudentPaymentInvoice): string {
  if (invoice.kind === 'catch_up') {
    return formatBillingPeriodLabel(invoice.lines.map((line) => line.monthKey))
  }
  return formatBillingMonthLabel(invoice.monthKey ?? '')
}

export function buildInvoicePasteMessage(invoice: StudentPaymentInvoice): string {
  const title = invoicePeriodTitle(invoice)
  const count = invoice.coveredClassIds.length
  const pay = formatPayMinor(invoice.totalPayMinor)
  const currency = invoice.payCurrency || 'RMB'
  return `${invoice.studentName} · ${title} · ${count} class${count === 1 ? '' : 'es'} · ${currency} ${pay} · ${formatInvoiceNumberLabel(invoice.number)}`
}

function asInvoice(raw: unknown): StudentPaymentInvoice | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const number = typeof row.number === 'string' ? row.number.trim() : ''
  if (!/^\d{3,}$/.test(number)) return null
  const status = row.status
  if (status !== 'sent' && status !== 'paid' && status !== 'void') return null
  const kind = row.kind
  if (kind !== 'catch_up' && kind !== 'month') return null
  const monthKey =
    kind === 'month' && typeof row.monthKey === 'string' && /^\d{4}-\d{2}$/.test(row.monthKey.trim())
      ? row.monthKey.trim()
      : null
  if (kind === 'month' && !monthKey) return null

  const rateUsdCents =
    typeof row.rateUsdCents === 'number' && Number.isInteger(row.rateUsdCents) && row.rateUsdCents >= 0
      ? row.rateUsdCents
      : null
  const totalUsdCents =
    typeof row.totalUsdCents === 'number' && Number.isInteger(row.totalUsdCents) && row.totalUsdCents >= 0
      ? row.totalUsdCents
      : null
  const totalPayMinor =
    typeof row.totalPayMinor === 'number' && Number.isInteger(row.totalPayMinor) && row.totalPayMinor >= 0
      ? row.totalPayMinor
      : null
  const fxRate = normalizeFxRate(typeof row.fxRate === 'number' ? row.fxRate : Number(row.fxRate))
  const fxRateDate = typeof row.fxRateDate === 'string' ? row.fxRateDate.trim() : ''
  const sentAt = typeof row.sentAt === 'string' ? row.sentAt.trim() : ''
  const studentName = typeof row.studentName === 'string' ? row.studentName.trim() : ''
  const teacherName = typeof row.teacherName === 'string' ? row.teacherName.trim() : ''
  const teacherEmail = typeof row.teacherEmail === 'string' ? row.teacherEmail.trim() : ''
  const payCurrency = typeof row.payCurrency === 'string' ? row.payCurrency.trim().toUpperCase() : 'RMB'
  if (
    rateUsdCents === null ||
    totalUsdCents === null ||
    totalPayMinor === null ||
    fxRate === null ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fxRateDate) ||
    !sentAt ||
    !studentName ||
    !teacherName ||
    !teacherEmail
  ) {
    return null
  }

  const coveredClassIds = uniqueSortedIds(
    Array.isArray(row.coveredClassIds)
      ? row.coveredClassIds.filter((id): id is string => typeof id === 'string')
      : [],
  )
  const lines: StudentPaymentInvoiceLine[] = []
  if (Array.isArray(row.lines)) {
    for (const lineRaw of row.lines) {
      if (!lineRaw || typeof lineRaw !== 'object') continue
      const line = lineRaw as Record<string, unknown>
      const lineMonth =
        typeof line.monthKey === 'string' && /^\d{4}-\d{2}$/.test(line.monthKey.trim())
          ? line.monthKey.trim()
          : null
      const durationMinutes =
        typeof line.durationMinutes === 'number' && Number.isInteger(line.durationMinutes)
          ? Math.max(0, line.durationMinutes)
          : null
      const classCount =
        typeof line.classCount === 'number' && Number.isInteger(line.classCount) && line.classCount > 0
          ? line.classCount
          : null
      const amountUsdCents =
        typeof line.amountUsdCents === 'number' && Number.isInteger(line.amountUsdCents)
          ? Math.max(0, line.amountUsdCents)
          : null
      if (!lineMonth || durationMinutes === null || classCount === null || amountUsdCents === null) {
        continue
      }
      const lineRateUsdCents =
        typeof line.rateUsdCents === 'number' && Number.isInteger(line.rateUsdCents) && line.rateUsdCents >= 0
          ? line.rateUsdCents
          : classCount > 0
            ? Math.round(amountUsdCents / classCount)
            : 0
      const dateLabels = Array.isArray(line.dateLabels)
        ? line.dateLabels.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
        : []
      const title =
        typeof line.title === 'string' && line.title.trim() ? line.title.trim() : undefined
      lines.push({
        monthKey: lineMonth,
        durationMinutes,
        classCount,
        amountUsdCents,
        rateUsdCents: lineRateUsdCents,
        dateLabels,
        ...(title ? { title } : {}),
      })
    }
  }

  const invoice: StudentPaymentInvoice = {
    number,
    status: status as StudentPaymentInvoiceStatus,
    kind: kind as StudentPaymentDraftKind,
    monthKey,
    studentName,
    teacherName,
    teacherEmail,
    payCurrency: payCurrency || 'RMB',
    rateUsdCents,
    totalUsdCents,
    totalPayMinor,
    fxRate,
    fxRateDate,
    sentAt,
    coveredClassIds,
    lines,
  }
  if (typeof row.signatureAssetPath === 'string' && row.signatureAssetPath.trim()) {
    invoice.signatureAssetPath = row.signatureAssetPath.trim()
  }
  if (typeof row.alipayQrAssetPath === 'string' && row.alipayQrAssetPath.trim()) {
    invoice.alipayQrAssetPath = row.alipayQrAssetPath.trim()
  }
  if (typeof row.paidAt === 'string' && row.paidAt.trim()) invoice.paidAt = row.paidAt.trim()
  if (typeof row.amountReceivedMinor === 'number' && Number.isInteger(row.amountReceivedMinor)) {
    invoice.amountReceivedMinor = Math.max(0, row.amountReceivedMinor)
  }
  if (typeof row.voidedAt === 'string' && row.voidedAt.trim()) invoice.voidedAt = row.voidedAt.trim()
  return invoice
}

export function resolveStudentPaymentInvoices(
  raw: ReadonlyArray<StudentPaymentInvoice> | null | undefined,
): StudentPaymentInvoice[] {
  if (!Array.isArray(raw)) return []
  const out: StudentPaymentInvoice[] = []
  for (const row of raw) {
    const invoice = asInvoice(row)
    if (invoice) out.push(invoice)
  }
  return out
}

export function paymentInvoiceToView(invoice: StudentPaymentInvoice): StudentPaymentInvoiceView {
  const title = invoicePeriodTitle(invoice)
  return {
    number: invoice.number,
    numberLabel: formatInvoiceNumberLabel(invoice.number),
    status: invoice.status,
    kind: invoice.kind,
    monthKey: invoice.monthKey ?? null,
    title,
    studentName: invoice.studentName,
    teacherName: invoice.teacherName,
    teacherEmail: invoice.teacherEmail,
    payCurrency: invoice.payCurrency,
    rateUsdCents: invoice.rateUsdCents,
    rateUsdLabel: formatUsdCents(invoice.rateUsdCents),
    totalUsdCents: invoice.totalUsdCents,
    totalUsdLabel: `$${formatUsdCents(invoice.totalUsdCents)}`,
    totalPayMinor: invoice.totalPayMinor,
    totalPayLabel: formatPayMinor(invoice.totalPayMinor),
    fxRate: invoice.fxRate,
    fxRateDate: invoice.fxRateDate,
    sentAt: invoice.sentAt,
    coveredClassIds: [...invoice.coveredClassIds],
    lines: invoice.lines.map((line) => {
      const rateUsdCents =
        typeof line.rateUsdCents === 'number' ? line.rateUsdCents : invoice.rateUsdCents
      const title = line.title?.trim()
      const label = title
        ? `${title} · $${formatUsdCents(line.amountUsdCents)}`
        : `${line.classCount} × ${line.durationMinutes} min · $${formatUsdCents(rateUsdCents)} = $${formatUsdCents(line.amountUsdCents)}`
      return {
        monthKey: line.monthKey,
        monthLabel: formatBillingMonthLabel(line.monthKey),
        durationMinutes: line.durationMinutes,
        classCount: line.classCount,
        amountUsdCents: line.amountUsdCents,
        amountUsdLabel: formatUsdCents(line.amountUsdCents),
        rateUsdCents,
        dateLabels: [...line.dateLabels],
        title: title ?? null,
        label,
      }
    }),
    signatureAssetPath: invoice.signatureAssetPath ?? null,
    alipayQrAssetPath: invoice.alipayQrAssetPath ?? null,
    paidAt: invoice.paidAt ?? null,
    amountReceivedMinor:
      typeof invoice.amountReceivedMinor === 'number' ? invoice.amountReceivedMinor : null,
    amountReceivedLabel:
      typeof invoice.amountReceivedMinor === 'number'
        ? formatPayMinor(invoice.amountReceivedMinor)
        : null,
    voidedAt: invoice.voidedAt ?? null,
    pasteMessage: buildInvoicePasteMessage(invoice),
  }
}

/**
 * Billing mark for an ended completed class once invoices exist.
 * Covered by a sent/paid invoice → the number. Else settled / unbilled as before.
 */
export function completedClassInvoiceBillingMark(input: {
  onParentInvoices: boolean
  status: string
  classId: string
  invoices: ReadonlyArray<Pick<StudentPaymentInvoice, 'number' | 'status' | 'coveredClassIds'>>
}): { invoiceNumber: string } | null {
  if (!input.onParentInvoices) return null
  if (input.status !== 'completed') return null
  for (const invoice of input.invoices) {
    if (invoice.status === 'void') continue
    if (invoice.coveredClassIds.includes(input.classId)) {
      return { invoiceNumber: invoice.number }
    }
  }
  return null
}
