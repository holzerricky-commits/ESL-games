import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { StudentPaymentInvoice } from '@/lib/types'

vi.mock('server-only', () => ({}))

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

function sampleInvoice(
  status: StudentPaymentInvoice['status'],
): StudentPaymentInvoice {
  return {
    number: '001',
    status,
    kind: 'month',
    monthKey: '2026-12',
    studentName: 'Ella Chen',
    teacherName: 'Alex Tutor',
    teacherEmail: 'alex@example.com',
    payCurrency: 'RMB',
    rateUsdCents: 2500,
    totalUsdCents: 10000,
    totalPayMinor: 72000,
    fxRate: 7.2,
    fxRateDate: '2026-12-01',
    sentAt: '2026-12-02T10:00:00.000Z',
    coveredClassIds: ['c1', 'c2', 'c3', 'c4'],
    lines: [
      {
        monthKey: '2026-12',
        durationMinutes: 60,
        classCount: 4,
        amountUsdCents: 10000,
        rateUsdCents: 2500,
        dateLabels: ['Dec 2 · 6:00 PM', 'Dec 9 · 6:00 PM', 'Dec 16 · 6:00 PM', 'Dec 23 · 6:00 PM'],
      },
    ],
    ...(status === 'paid'
      ? { paidAt: '2026-12-05T12:00:00.000Z', amountReceivedMinor: 72000 }
      : {}),
    ...(status === 'void' ? { voidedAt: '2026-12-06T12:00:00.000Z' } : {}),
  }
}

describe('renderPaymentInvoicePdf', () => {
  let renderPaymentInvoicePdf: typeof import('./payment-invoice-render').renderPaymentInvoicePdf

  beforeAll(async () => {
    ;({ renderPaymentInvoicePdf } = await import('./payment-invoice-render'))
  })

  it('returns a PDF for sent / paid / void without assets', async () => {
    for (const status of ['sent', 'paid', 'void'] as const) {
      const bytes = await renderPaymentInvoicePdf(sampleInvoice(status))
      expect(bytes.byteLength).toBeGreaterThan(500)
      expect(Buffer.from(bytes).subarray(0, 5).toString('utf8')).toBe('%PDF-')
    }
  })

  it('returns a PDF when signature and QR assets are present', async () => {
    const bytes = await renderPaymentInvoicePdf(sampleInvoice('sent'), {
      signatureBytes: PNG_1X1,
      qrBytes: PNG_1X1,
    })
    expect(bytes.byteLength).toBeGreaterThan(500)
    expect(Buffer.from(bytes).subarray(0, 5).toString('utf8')).toBe('%PDF-')
  })
})
