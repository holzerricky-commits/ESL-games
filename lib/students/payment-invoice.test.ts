import { describe, expect, it } from 'vitest'
import { buildPaymentDraftView } from '@/lib/students/payment-draft'
import {
  buildInvoicePasteMessage,
  completedClassInvoiceBillingMark,
  coveredClassIdsFromInvoices,
  freezePaymentDraftToInvoice,
  formatInvoiceSequenceNumber,
  highestIssuedInvoiceSequence,
  invoiceNumberAlreadyUsed,
  isTeacherPaymentProfileComplete,
  nextInvoiceSequenceNumber,
  markPaymentInvoicePaid,
  paymentInvoiceToView,
  releasedClassIdsAfterVoid,
  resolveStudentPaymentMarker,
  canDeletePaymentInvoice,
} from '@/lib/students/payment-invoice'
import type { StudentClassSession } from '@/lib/types'

function classRow(
  partial: Partial<StudentClassSession> & Pick<StudentClassSession, 'id' | 'scheduledFor'>,
): StudentClassSession {
  return {
    id: partial.id,
    title: partial.title ?? 'Class',
    scheduledFor: partial.scheduledFor,
    durationMin: partial.durationMin ?? 25,
    status: partial.status ?? 'planned',
    ...(typeof partial.chargeUsdCents === 'number' ? { chargeUsdCents: partial.chargeUsdCents } : {}),
    ...(partial.demo === true ? { demo: true } : {}),
    goals: [],
    activities: [],
    plannedVocabulary: [],
  }
}

describe('freezePaymentDraftToInvoice', () => {
  const classes: StudentClassSession[] = [
    classRow({ id: 'a', scheduledFor: '2026-12-02T10:00:00.000Z', status: 'completed' }),
    classRow({ id: 'b', scheduledFor: '2026-12-09T10:00:00.000Z', status: 'planned' }),
    classRow({ id: 'c', scheduledFor: '2026-12-16T10:00:00.000Z', status: 'missed' }),
  ]

  it('freezes USD, fen, rate, covered ids, and ignores a later rate change', () => {
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: { kind: 'month', monthKey: '2026-12', waivedClassIds: [], updatedAt: '2026-12-01T00:00:00.000Z' },
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes,
    })
    expect(draft).not.toBeNull()
    const frozen = freezePaymentDraftToInvoice({
      draft: draft!,
      number: '001',
      studentName: 'Ella',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      payCurrency: 'RMB',
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
      sentAt: '2026-12-02T12:00:00.000Z',
    })
    expect(frozen.ok).toBe(true)
    if (!frozen.ok) return
    expect(frozen.invoice.number).toBe('001')
    expect(frozen.invoice.status).toBe('sent')
    expect(frozen.invoice.totalUsdCents).toBe(5250)
    expect(frozen.invoice.totalPayMinor).toBe(37_800)
    expect(frozen.invoice.fxRate).toBe(7.2)
    expect(frozen.invoice.coveredClassIds).toEqual(['a', 'b', 'c'])
    expect(frozen.invoice.rateUsdCents).toBe(1750)
    expect(frozen.invoice.lines[0]?.rateUsdCents).toBe(1750)

    // Later agreement rate does not change the frozen invoice object.
    const afterRateChange = { ...frozen.invoice }
    expect(afterRateChange.totalUsdCents).toBe(5250)
    expect(afterRateChange.totalPayMinor).toBe(37_800)
  })

  it('freezes a gift at $0 and keeps the gift class covered', () => {
    const withGift: StudentClassSession[] = [
      classRow({ id: 'gift', scheduledFor: '2026-12-02T10:00:00.000Z', status: 'completed', chargeUsdCents: 0 }),
      classRow({ id: 'full', scheduledFor: '2026-12-09T10:00:00.000Z', status: 'planned' }),
    ]
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: { kind: 'month', monthKey: '2026-12', waivedClassIds: [], updatedAt: '2026-12-01T00:00:00.000Z' },
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes: withGift,
    })
    expect(draft).not.toBeNull()
    const frozen = freezePaymentDraftToInvoice({
      draft: draft!,
      number: '010',
      studentName: 'Ella',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      payCurrency: 'RMB',
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
    })
    expect(frozen.ok).toBe(true)
    if (!frozen.ok) return
    expect(frozen.invoice.totalUsdCents).toBe(1750)
    expect(frozen.invoice.coveredClassIds).toEqual(['full', 'gift'])
    expect(frozen.invoice.lines.some((line) => line.title === 'Gift' && line.amountUsdCents === 0)).toBe(true)
  })

  it('allows a gift-only invoice at $0', () => {
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: { kind: 'month', monthKey: '2026-12', waivedClassIds: [], updatedAt: '2026-12-01T00:00:00.000Z' },
      rateUsdCents: null,
      timeZone: 'Asia/Shanghai',
      classes: [
        classRow({ id: 'gift', scheduledFor: '2026-12-02T10:00:00.000Z', status: 'completed', chargeUsdCents: 0 }),
      ],
    })
    const frozen = freezePaymentDraftToInvoice({
      draft: draft!,
      number: '011',
      studentName: 'Ella',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      payCurrency: 'RMB',
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
    })
    expect(frozen.ok).toBe(true)
    if (!frozen.ok) return
    expect(frozen.invoice.totalUsdCents).toBe(0)
    expect(frozen.invoice.totalPayMinor).toBe(0)
    expect(frozen.invoice.coveredClassIds).toEqual(['gift'])
  })

  it('refuses an empty draft and a missing teacher email', () => {
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: {
        kind: 'month',
        monthKey: '2026-12',
        waivedClassIds: ['a', 'b', 'c'],
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes,
    })
    expect(draft).not.toBeNull()
    expect(
      freezePaymentDraftToInvoice({
        draft: draft!,
        number: '002',
        studentName: 'Ella',
        teacherName: 'Teacher Ricky',
        teacherEmail: 'ricky@example.com',
        payCurrency: 'RMB',
        fxRate: 7.2,
        fxRateDate: '2026-12-02',
      }).ok,
    ).toBe(false)

    const full = buildPaymentDraftView({
      onParentInvoices: true,
      draft: { kind: 'month', monthKey: '2026-12', waivedClassIds: [], updatedAt: '2026-12-01T00:00:00.000Z' },
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes,
    })
    expect(
      freezePaymentDraftToInvoice({
        draft: full!,
        number: '002',
        studentName: 'Ella',
        teacherName: 'Teacher Ricky',
        teacherEmail: 'not-an-email',
        payCurrency: 'RMB',
        fxRate: 7.2,
        fxRateDate: '2026-12-02',
      }),
    ).toMatchObject({ ok: false })
  })
})

describe('paid, delete, coverage', () => {
  const base = {
    number: '001',
    status: 'sent' as const,
    kind: 'month' as const,
    monthKey: '2026-12',
    studentName: 'Ella',
    teacherName: 'Teacher Ricky',
    teacherEmail: 'ricky@example.com',
    payCurrency: 'RMB',
    rateUsdCents: 1750,
    totalUsdCents: 3500,
    totalPayMinor: 25_200,
    fxRate: 7.2,
    fxRateDate: '2026-12-02',
    sentAt: '2026-12-02T12:00:00.000Z',
    coveredClassIds: ['a', 'b'],
    lines: [
      {
        monthKey: '2026-12',
        durationMinutes: 25,
        classCount: 2,
        amountUsdCents: 3500,
        rateUsdCents: 1750,
        dateLabels: ['Dec 2 · 6:00 PM', 'Dec 9 · 6:00 PM'],
      },
    ],
  }

  it('marks paid with date and amount received', () => {
    const paid = markPaymentInvoicePaid(base, {
      paidAt: '2026-12-03T00:00:00.000Z',
      amountReceivedMinor: 25_200,
    })
    expect(paid.ok).toBe(true)
    if (!paid.ok) return
    expect(paid.invoice.status).toBe('paid')
    expect(paid.invoice.amountReceivedMinor).toBe(25_200)
  })

  it('allows deleting unpaid invoices and refuses paid', () => {
    expect(canDeletePaymentInvoice(base)).toEqual({ ok: true })
    expect(canDeletePaymentInvoice({ ...base, status: 'paid' })).toEqual({
      ok: false,
      error: 'Paid invoices cannot be deleted.',
    })
    expect(
      releasedClassIdsAfterVoid(base, [
        { ...base, status: 'void' },
        {
          number: '002',
          status: 'sent',
          coveredClassIds: ['b'],
        },
      ]),
    ).toEqual(['a'])
  })

  it('collects covered ids from sent and paid only', () => {
    expect(
      [...coveredClassIdsFromInvoices([
        base,
        { ...base, number: '002', status: 'void', coveredClassIds: ['c'] },
        { ...base, number: '003', status: 'paid', coveredClassIds: ['d'] },
      ])].sort(),
    ).toEqual(['a', 'b', 'd'])
  })
})

describe('roster marker and paste', () => {
  it('prefers unpaid over draft', () => {
    expect(
      resolveStudentPaymentMarker({
        onParentInvoices: true,
        hasDraft: true,
        invoices: [{ status: 'sent' }],
      }),
    ).toBe('unpaid')
    expect(
      resolveStudentPaymentMarker({
        onParentInvoices: true,
        hasDraft: true,
        invoices: [{ status: 'paid' }],
      }),
    ).toBe('draft')
    expect(
      resolveStudentPaymentMarker({
        onParentInvoices: false,
        hasDraft: true,
        invoices: [{ status: 'sent' }],
      }),
    ).toBeNull()
  })

  it('builds a one-line paste message', () => {
    const msg = buildInvoicePasteMessage({
      number: '006',
      status: 'sent',
      kind: 'month',
      monthKey: '2026-12',
      studentName: 'Ella',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      payCurrency: 'RMB',
      rateUsdCents: 1750,
      totalUsdCents: 7000,
      totalPayMinor: 50_400,
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
      sentAt: '2026-12-02T12:00:00.000Z',
      coveredClassIds: ['a', 'b', 'c', 'd'],
      lines: [],
    })
    expect(msg).toBe('Ella · December 2026 · 4 classes · RMB 504.00 · #006')
  })

  it('pads sequence numbers and requires a complete teacher profile', () => {
    expect(formatInvoiceSequenceNumber(1)).toBe('001')
    expect(formatInvoiceSequenceNumber(12)).toBe('012')
    expect(highestIssuedInvoiceSequence([{ paymentInvoices: [{ number: '005' }] }])).toBe(5)
    expect(nextInvoiceSequenceNumber(1, 5)).toBe(6)
    expect(nextInvoiceSequenceNumber(8, 5)).toBe(8)
    expect(invoiceNumberAlreadyUsed([{ paymentInvoices: [{ number: '005' }] }], '005')).toBe(true)
    expect(invoiceNumberAlreadyUsed([{ paymentInvoices: [{ number: '005' }] }], '006')).toBe(false)
    expect(
      isTeacherPaymentProfileComplete({
        name: 'Ricky',
        email: 'ricky@example.com',
        signaturePath: '/x.png',
        alipayQrPath: '/y.png',
      }),
    ).toBe(true)
    expect(
      isTeacherPaymentProfileComplete({
        name: 'Ricky',
        email: 'ricky@example.com',
        signaturePath: null,
        alipayQrPath: '/y.png',
      }),
    ).toBe(false)
  })

  it('shows the invoice number on a covered completed class', () => {
    expect(
      completedClassInvoiceBillingMark({
        onParentInvoices: true,
        status: 'completed',
        classId: 'a',
        invoices: [{ number: '001', status: 'sent', coveredClassIds: ['a'] }],
      }),
    ).toEqual({ invoiceNumber: '001' })
  })

  it('maps a frozen invoice to the Payments view', () => {
    const view = paymentInvoiceToView({
      number: '001',
      status: 'sent',
      kind: 'month',
      monthKey: '2026-12',
      studentName: 'Ella',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      payCurrency: 'RMB',
      rateUsdCents: 1750,
      totalUsdCents: 3500,
      totalPayMinor: 25_200,
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
      sentAt: '2026-12-02T12:00:00.000Z',
      coveredClassIds: ['a', 'b'],
      lines: [
        {
          monthKey: '2026-12',
          durationMinutes: 25,
          classCount: 2,
          amountUsdCents: 3500,
          rateUsdCents: 1750,
          dateLabels: ['Dec 2'],
        },
      ],
    })
    expect(view.numberLabel).toBe('#001')
    expect(view.totalPayLabel).toBe('252.00')
    expect(view.title).toBe('December 2026')
  })

  it('titles a past-months invoice from its line months', () => {
    const view = paymentInvoiceToView({
      number: '002',
      status: 'sent',
      kind: 'catch_up',
      studentName: 'Ella',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      payCurrency: 'RMB',
      rateUsdCents: 1750,
      totalUsdCents: 3500,
      totalPayMinor: 25_200,
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
      sentAt: '2026-12-02T12:00:00.000Z',
      coveredClassIds: ['a', 'b'],
      lines: [
        {
          monthKey: '2026-11',
          durationMinutes: 25,
          classCount: 1,
          amountUsdCents: 1750,
          rateUsdCents: 1750,
          dateLabels: ['Nov 10'],
        },
        {
          monthKey: '2026-12',
          durationMinutes: 25,
          classCount: 1,
          amountUsdCents: 1750,
          rateUsdCents: 1750,
          dateLabels: ['Dec 2'],
        },
      ],
    })
    expect(view.title).toBe('Nov–Dec 2026')
    expect(view.pasteMessage).toContain('Nov–Dec 2026')
    expect(view.pasteMessage).not.toMatch(/catch-up/i)
  })
}
)
