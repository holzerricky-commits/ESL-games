import { formatBillingMonthLabel } from '@/lib/students/payment-catch-up'
import { resolveStudentPaymentAgreement } from '@/lib/students/payment-agreement'
import {
  buildPaymentDraftView,
  listPaymentDraftCandidateClassIds,
  nextMonthDraftTargetKey,
  resolveStudentPaymentDraft,
} from '@/lib/students/payment-draft'
import {
  coveredClassIdsFromInvoices,
  paymentInvoiceToView,
  resolveStudentPaymentInvoices,
} from '@/lib/students/payment-invoice'
import type {
  StudentClassSession,
  StudentPaymentAgreement,
  StudentPaymentDraft,
  StudentPaymentInvoice,
  StudentRosterStatus,
} from '@/lib/types'

export type InvoicesOverviewRowKind = 'draft' | 'needs_draft' | 'unpaid'

export type InvoicesOverviewFilter = 'needs_send' | 'unpaid' | 'all'

export type InvoicesOverviewRow = {
  id: string
  kind: InvoicesOverviewRowKind
  statusLabel: 'Draft' | 'Needs draft' | 'Unpaid'
  studentId: string
  studentName: string
  /** Optional face URL; UI resolves via resolveStudentAvatarUrl. */
  avatarUrl?: string
  periodLabel: string
  /** YYYY-MM when known; empty for catch-up drafts without a single month. */
  periodKey: string
  amountLabel: string
  nextHint: string
  href: string
  /** ISO sent time for unpaid rows; draft/needs_draft use '' and sort by period. */
  sentAt: string
  /** Invoice number for unpaid rows; empty for draft / needs_draft. */
  invoiceNumber: string
}

export type InvoicesOverviewStudentInput = {
  id: string
  name: string
  avatarUrl?: string
  timeZone?: string | null
  /** Missing / unknown counts as active (legacy records). */
  rosterStatus?: StudentRosterStatus | null
  paymentAgreement?: StudentPaymentAgreement | null
  paymentDraft?: StudentPaymentDraft | null
  paymentInvoices?: ReadonlyArray<StudentPaymentInvoice> | null
  scheduledClasses?: ReadonlyArray<
    Pick<StudentClassSession, 'id' | 'title' | 'scheduledFor' | 'durationMin' | 'status'>
  > | null
}

function isOffActiveRoster(rosterStatus: StudentRosterStatus | null | undefined): boolean {
  return rosterStatus === 'on_break' || rosterStatus === 'former'
}

function compareName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base' })
}

function kindRank(kind: InvoicesOverviewRowKind): number {
  if (kind === 'needs_draft') return 0
  if (kind === 'draft') return 1
  return 2
}

function monthCoveredBySentOrPaidInvoice(
  invoices: ReadonlyArray<StudentPaymentInvoice>,
  monthKey: string,
): boolean {
  for (const invoice of invoices) {
    if (invoice.status !== 'sent' && invoice.status !== 'paid') continue
    if (invoice.monthKey === monthKey) return true
    if (invoice.lines.some((line) => line.monthKey === monthKey)) return true
  }
  return false
}

function paymentsHref(studentId: string): string {
  return `/students/${studentId}?tab=payments`
}

function compareOverviewRows(a: InvoicesOverviewRow, b: InvoicesOverviewRow): number {
  const rankDiff = kindRank(a.kind) - kindRank(b.kind)
  if (rankDiff !== 0) return rankDiff

  if (a.kind === 'unpaid') {
    if (a.sentAt !== b.sentAt) return a.sentAt < b.sentAt ? -1 : 1
    return compareName(a.studentName, b.studentName)
  }

  if (a.periodKey !== b.periodKey) {
    if (!a.periodKey) return 1
    if (!b.periodKey) return -1
    return a.periodKey < b.periodKey ? -1 : 1
  }
  return compareName(a.studentName, b.studentName)
}

/**
 * Cross-student action queue: Draft, Needs draft, and Unpaid only.
 * Private students only. Paid/void history stays on the student Payments tab.
 */
export function buildInvoicesOverviewQueue(
  students: ReadonlyArray<InvoicesOverviewStudentInput>,
  now: Date = new Date(),
): InvoicesOverviewRow[] {
  const rows: InvoicesOverviewRow[] = []

  for (const student of students) {
    const studentId = typeof student.id === 'string' ? student.id.trim() : ''
    const studentName = typeof student.name === 'string' ? student.name.trim() : ''
    if (!studentId || !studentName) continue

    const agreement = resolveStudentPaymentAgreement(student.paymentAgreement ?? undefined)
    if (!agreement.onParentInvoices) continue

    const draft = resolveStudentPaymentDraft(student.paymentDraft ?? undefined)
    const invoices = resolveStudentPaymentInvoices(student.paymentInvoices)
    const classes = student.scheduledClasses ?? []
    const timeZone = student.timeZone
    const href = paymentsHref(studentId)
    const avatarUrl =
      typeof student.avatarUrl === 'string' && student.avatarUrl.trim()
        ? student.avatarUrl.trim()
        : undefined

    if (draft) {
      const built = buildPaymentDraftView({
        onParentInvoices: true,
        draft,
        rateUsdCents: agreement.rateUsdCents,
        timeZone,
        classes,
        coveredClassIds: coveredClassIdsFromInvoices(invoices),
      })
      rows.push({
        id: `${studentId}:draft`,
        kind: 'draft',
        statusLabel: 'Draft',
        studentId,
        studentName,
        avatarUrl,
        periodLabel: built?.title ?? (draft.monthKey ? formatBillingMonthLabel(draft.monthKey) : 'Draft'),
        periodKey: draft.monthKey ?? '',
        amountLabel: built?.totalUsdLabel ?? '—',
        nextHint: 'Send',
        href,
        sentAt: '',
        invoiceNumber: '',
      })
    }

    for (const invoice of invoices) {
      if (invoice.status !== 'sent') continue
      const view = paymentInvoiceToView(invoice)
      rows.push({
        id: `${studentId}:unpaid:${invoice.number}`,
        kind: 'unpaid',
        statusLabel: 'Unpaid',
        studentId,
        studentName,
        avatarUrl,
        periodLabel: view.title,
        periodKey: invoice.monthKey ?? '',
        amountLabel: `${view.payCurrency} ${view.totalPayLabel}`,
        nextHint: 'Mark paid',
        href,
        sentAt: invoice.sentAt,
        invoiceNumber: invoice.number,
      })
    }

    // On-break / former private students keep draft/unpaid; do not invent Needs draft.
    if (isOffActiveRoster(student.rosterStatus)) continue
    if (draft) continue
    if (agreement.rateUsdCents == null) continue

    const targetMonth = nextMonthDraftTargetKey(timeZone, now)
    if (!targetMonth) continue
    if (monthCoveredBySentOrPaidInvoice(invoices, targetMonth)) continue

    const candidates = listPaymentDraftCandidateClassIds({
      kind: 'month',
      monthKey: targetMonth,
      onParentInvoices: true,
      timeZone,
      classes,
      coveredClassIds: coveredClassIdsFromInvoices(invoices),
    })
    if (candidates.length === 0) continue

    rows.push({
      id: `${studentId}:needs_draft:${targetMonth}`,
      kind: 'needs_draft',
      statusLabel: 'Needs draft',
      studentId,
      studentName,
      avatarUrl,
      periodLabel: formatBillingMonthLabel(targetMonth),
      periodKey: targetMonth,
      amountLabel: '—',
      nextHint: 'Create draft',
      href,
      sentAt: '',
      invoiceNumber: '',
    })
  }

  return rows.sort(compareOverviewRows)
}

export function filterInvoicesOverviewRows(
  rows: ReadonlyArray<InvoicesOverviewRow>,
  filter: InvoicesOverviewFilter,
): InvoicesOverviewRow[] {
  if (filter === 'all') return [...rows]
  if (filter === 'unpaid') return rows.filter((row) => row.kind === 'unpaid')
  return rows.filter((row) => row.kind === 'draft' || row.kind === 'needs_draft')
}

/** Quiet PageHeader line from the full queue (not the active filter). */
export function invoicesOverviewHeaderCounts(
  rows: ReadonlyArray<Pick<InvoicesOverviewRow, 'kind'>>,
): string {
  let drafts = 0
  let needsDraft = 0
  let unpaid = 0
  for (const row of rows) {
    if (row.kind === 'draft') drafts += 1
    else if (row.kind === 'needs_draft') needsDraft += 1
    else unpaid += 1
  }

  const parts: string[] = []
  if (drafts > 0) parts.push(drafts === 1 ? '1 draft' : `${drafts} drafts`)
  if (needsDraft > 0) {
    parts.push(needsDraft === 1 ? '1 needs draft' : `${needsDraft} need draft`)
  }
  if (unpaid > 0) parts.push(unpaid === 1 ? '1 unpaid' : `${unpaid} unpaid`)
  return parts.join(' · ')
}

export function invoicesOverviewEmptyMessage(
  filter: InvoicesOverviewFilter,
  totalRowCount: number,
): string {
  if (filter === 'needs_send') return 'Nothing to send.'
  if (filter === 'unpaid') return 'No unpaid invoices.'
  if (totalRowCount === 0) return 'Nothing to send or chase.'
  return 'Nothing to send or chase.'
}
