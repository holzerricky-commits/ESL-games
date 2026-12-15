import type { PaymentDraftBuiltView } from '@/lib/students/payment-draft'
import type { StudentPaymentInvoiceView } from '@/lib/students/types'

export type PaymentInvoiceTableFilter = 'unpaid' | 'draft' | 'paid' | 'all'

export type PaymentInvoiceTableStatus = 'draft' | 'unpaid' | 'paid' | 'void'

export type PaymentInvoiceTableRow =
  | {
      kind: 'draft'
      id: 'draft'
      status: 'draft'
      statusLabel: 'Draft'
      invoiceLabel: '—'
      periodLabel: string
      amountLabel: string
      sortAt: string
    }
  | {
      kind: 'invoice'
      id: string
      status: 'unpaid' | 'paid' | 'void'
      statusLabel: 'Unpaid' | 'Paid' | 'Void'
      invoiceLabel: string
      periodLabel: string
      amountLabel: string
      sortAt: string
      invoice: StudentPaymentInvoiceView
    }

export function invoiceDisplayStatus(
  status: StudentPaymentInvoiceView['status'],
): Exclude<PaymentInvoiceTableStatus, 'draft'> {
  if (status === 'sent') return 'unpaid'
  return status
}

export function invoiceDisplayStatusLabel(
  status: StudentPaymentInvoiceView['status'],
): 'Unpaid' | 'Paid' | 'Void' {
  if (status === 'sent') return 'Unpaid'
  if (status === 'paid') return 'Paid'
  return 'Void'
}

export function defaultPaymentInvoiceTableFilter(
  invoices: ReadonlyArray<Pick<StudentPaymentInvoiceView, 'status'>>,
): PaymentInvoiceTableFilter {
  if (invoices.some((row) => row.status === 'sent')) return 'unpaid'
  return 'all'
}

function statusRank(status: PaymentInvoiceTableStatus): number {
  if (status === 'draft') return 0
  if (status === 'unpaid') return 1
  return 2
}

function compareRows(a: PaymentInvoiceTableRow, b: PaymentInvoiceTableRow): number {
  const rankDiff = statusRank(a.status) - statusRank(b.status)
  if (rankDiff !== 0) return rankDiff
  if (a.sortAt === b.sortAt) return 0
  return a.sortAt < b.sortAt ? 1 : -1
}

export function buildPaymentInvoiceTableRows(input: {
  draft: PaymentDraftBuiltView | null
  invoices: ReadonlyArray<StudentPaymentInvoiceView>
}): PaymentInvoiceTableRow[] {
  const rows: PaymentInvoiceTableRow[] = []
  if (input.draft) {
    rows.push({
      kind: 'draft',
      id: 'draft',
      status: 'draft',
      statusLabel: 'Draft',
      invoiceLabel: '—',
      periodLabel: input.draft.title,
      amountLabel: input.draft.totalUsdLabel,
      sortAt: input.draft.updatedAt,
    })
  }
  for (const invoice of input.invoices) {
    const status = invoiceDisplayStatus(invoice.status)
    rows.push({
      kind: 'invoice',
      id: invoice.number,
      status,
      statusLabel: invoiceDisplayStatusLabel(invoice.status),
      invoiceLabel: invoice.numberLabel,
      periodLabel: invoice.title,
      amountLabel: `${invoice.payCurrency} ${invoice.totalPayLabel}`,
      sortAt: invoice.sentAt,
      invoice,
    })
  }
  return rows.sort(compareRows)
}

export function filterPaymentInvoiceTableRows(
  rows: ReadonlyArray<PaymentInvoiceTableRow>,
  filter: PaymentInvoiceTableFilter,
): PaymentInvoiceTableRow[] {
  if (filter === 'all') return [...rows]
  if (filter === 'draft') return rows.filter((row) => row.status === 'draft')
  if (filter === 'unpaid') return rows.filter((row) => row.status === 'unpaid')
  return rows.filter((row) => row.status === 'paid')
}

export function paymentInvoiceTableEmptyMessage(
  filter: PaymentInvoiceTableFilter,
  totalRowCount: number,
): string {
  if (totalRowCount === 0) return 'No invoices yet.'
  if (filter === 'unpaid') return 'No unpaid invoices.'
  if (filter === 'draft') return 'No draft.'
  if (filter === 'paid') return 'No paid invoices.'
  return 'No invoices yet.'
}

/** Quiet line under the Invoices title. First match wins. */
export function paymentInvoicesSummaryLine(input: {
  invoices: ReadonlyArray<Pick<StudentPaymentInvoiceView, 'status'>>
  hasDraft: boolean
}): string {
  const unpaidCount = input.invoices.filter((row) => row.status === 'sent').length
  if (unpaidCount > 0) {
    return unpaidCount === 1 ? '1 unpaid' : `${unpaidCount} unpaid`
  }
  if (input.hasDraft) return 'Draft open'
  return 'No invoices yet.'
}

/** Private student with nothing in the invoice table. */
export function isPaymentsSettledEmpty(input: {
  hasDraft: boolean
  invoiceCount: number
}): boolean {
  return !input.hasDraft && input.invoiceCount === 0
}

export type PaymentsAgreementSetupGap = 'rate' | null

export function paymentsAgreementSetupGap(input: {
  rateUsdCents: number | null
}): PaymentsAgreementSetupGap {
  if (input.rateUsdCents === null) return 'rate'
  return null
}
