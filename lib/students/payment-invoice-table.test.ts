import { describe, expect, it } from 'vitest'
import type { PaymentDraftBuiltView } from '@/lib/students/payment-draft'
import {
  buildPaymentInvoiceTableRows,
  defaultPaymentInvoiceTableFilter,
  filterPaymentInvoiceTableRows,
  invoiceDisplayStatusLabel,
  isPaymentsSettledEmpty,
  paymentInvoicesSummaryLine,
  paymentInvoiceTableEmptyMessage,
  paymentsAgreementSetupGap,
} from '@/lib/students/payment-invoice-table'
import type { StudentPaymentInvoiceView } from '@/lib/students/types'

function draft(partial?: Partial<PaymentDraftBuiltView>): PaymentDraftBuiltView {
  return {
    kind: 'month',
    monthKey: '2026-12',
    title: 'December 2026',
    months: [],
    chargedClassCount: 2,
    totalUsdCents: 3500,
    totalUsdLabel: '$35.00',
    waivedClassIds: [],
    updatedAt: '2026-12-03T10:00:00.000Z',
    ...partial,
  }
}

function invoice(
  partial: Partial<StudentPaymentInvoiceView> &
    Pick<StudentPaymentInvoiceView, 'number' | 'status' | 'sentAt'>,
): StudentPaymentInvoiceView {
  return {
    numberLabel: `#${partial.number}`,
    kind: 'month',
    monthKey: '2026-12',
    title: 'December 2026',
    studentName: 'Ella',
    teacherName: 'Teacher Ricky',
    teacherEmail: 'ricky@example.com',
    payCurrency: 'RMB',
    rateUsdCents: 1750,
    rateUsdLabel: '17.50',
    totalUsdCents: 3500,
    totalUsdLabel: '$35.00',
    totalPayMinor: 25_200,
    totalPayLabel: '252.00',
    fxRate: 7.2,
    fxRateDate: '2026-12-02',
    coveredClassIds: ['a', 'b'],
    lines: [],
    signatureAssetPath: null,
    alipayQrAssetPath: null,
    paidAt: null,
    amountReceivedMinor: null,
    amountReceivedLabel: null,
    voidedAt: null,
    pasteMessage: 'paste',
    ...partial,
  }
}

describe('invoiceDisplayStatusLabel', () => {
  it('maps sent to Unpaid', () => {
    expect(invoiceDisplayStatusLabel('sent')).toBe('Unpaid')
    expect(invoiceDisplayStatusLabel('paid')).toBe('Paid')
    expect(invoiceDisplayStatusLabel('void')).toBe('Void')
  })
})

describe('defaultPaymentInvoiceTableFilter', () => {
  it('defaults to unpaid when any sent invoice exists', () => {
    expect(
      defaultPaymentInvoiceTableFilter([
        { status: 'paid' },
        { status: 'sent' },
      ]),
    ).toBe('unpaid')
  })

  it('defaults to all when nothing is unpaid', () => {
    expect(defaultPaymentInvoiceTableFilter([{ status: 'paid' }])).toBe('all')
    expect(defaultPaymentInvoiceTableFilter([])).toBe('all')
  })
})

describe('buildPaymentInvoiceTableRows', () => {
  it('puts draft first, then unpaid, then paid/void newest first', () => {
    const rows = buildPaymentInvoiceTableRows({
      draft: draft({ updatedAt: '2026-12-01T10:00:00.000Z' }),
      invoices: [
        invoice({
          number: '003',
          status: 'paid',
          sentAt: '2026-12-03T10:00:00.000Z',
          title: 'Paid newest',
        }),
        invoice({
          number: '001',
          status: 'sent',
          sentAt: '2026-11-01T10:00:00.000Z',
          title: 'Unpaid older',
        }),
        invoice({
          number: '002',
          status: 'sent',
          sentAt: '2026-12-02T10:00:00.000Z',
          title: 'Unpaid newer',
        }),
        invoice({
          number: '004',
          status: 'void',
          sentAt: '2026-12-04T10:00:00.000Z',
          title: 'Void newest',
        }),
      ],
    })

    expect(rows.map((row) => `${row.status}:${row.invoiceLabel}`)).toEqual([
      'draft:—',
      'unpaid:#002',
      'unpaid:#001',
      'void:#004',
      'paid:#003',
    ])
    expect(rows[0]).toMatchObject({
      kind: 'draft',
      periodLabel: 'December 2026',
      amountLabel: '$35.00',
    })
    expect(rows[1]).toMatchObject({
      kind: 'invoice',
      amountLabel: 'RMB 252.00',
      statusLabel: 'Unpaid',
    })
  })
})

describe('filterPaymentInvoiceTableRows', () => {
  const rows = buildPaymentInvoiceTableRows({
    draft: draft(),
    invoices: [
      invoice({ number: '001', status: 'sent', sentAt: '2026-12-01T10:00:00.000Z' }),
      invoice({ number: '002', status: 'paid', sentAt: '2026-12-02T10:00:00.000Z' }),
      invoice({ number: '003', status: 'void', sentAt: '2026-12-03T10:00:00.000Z' }),
    ],
  })

  it('filters unpaid, draft, paid, and keeps void only under all', () => {
    expect(filterPaymentInvoiceTableRows(rows, 'unpaid').map((row) => row.id)).toEqual(['001'])
    expect(filterPaymentInvoiceTableRows(rows, 'draft').map((row) => row.id)).toEqual(['draft'])
    expect(filterPaymentInvoiceTableRows(rows, 'paid').map((row) => row.id)).toEqual(['002'])
    expect(filterPaymentInvoiceTableRows(rows, 'all').map((row) => row.id)).toEqual([
      'draft',
      '001',
      '003',
      '002',
    ])
  })
})

describe('paymentInvoiceTableEmptyMessage', () => {
  it('uses filter-specific copy when rows exist but the filter is empty', () => {
    expect(paymentInvoiceTableEmptyMessage('unpaid', 2)).toBe('No unpaid invoices.')
    expect(paymentInvoiceTableEmptyMessage('draft', 2)).toBe('No draft.')
    expect(paymentInvoiceTableEmptyMessage('paid', 2)).toBe('No paid invoices.')
    expect(paymentInvoiceTableEmptyMessage('all', 0)).toBe('No invoices yet.')
  })
})

describe('paymentInvoicesSummaryLine', () => {
  it('prefers unpaid, then draft, then empty', () => {
    expect(
      paymentInvoicesSummaryLine({
        invoices: [{ status: 'sent' }, { status: 'sent' }, { status: 'paid' }],
        hasDraft: true,
      }),
    ).toBe('2 unpaid')
    expect(
      paymentInvoicesSummaryLine({
        invoices: [{ status: 'paid' }],
        hasDraft: true,
      }),
    ).toBe('Draft open')
    expect(
      paymentInvoicesSummaryLine({
        invoices: [],
        hasDraft: false,
      }),
    ).toBe('No invoices yet.')
  })
})

describe('isPaymentsSettledEmpty', () => {
  it('is true only with no draft and no invoices', () => {
    expect(isPaymentsSettledEmpty({ hasDraft: false, invoiceCount: 0 })).toBe(true)
    expect(isPaymentsSettledEmpty({ hasDraft: true, invoiceCount: 0 })).toBe(false)
    expect(isPaymentsSettledEmpty({ hasDraft: false, invoiceCount: 1 })).toBe(false)
  })
})

describe('paymentsAgreementSetupGap', () => {
  it('flags missing rate only', () => {
    expect(paymentsAgreementSetupGap({ rateUsdCents: null })).toBe('rate')
    expect(paymentsAgreementSetupGap({ rateUsdCents: 3000 })).toBe(null)
  })
})
