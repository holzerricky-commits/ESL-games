import { describe, expect, it } from 'vitest'
import {
  buildInvoicesOverviewQueue,
  filterInvoicesOverviewRows,
  invoicesOverviewEmptyMessage,
  invoicesOverviewHeaderCounts,
  type InvoicesOverviewStudentInput,
} from '@/lib/students/invoices-overview'
import type { StudentClassSession, StudentPaymentInvoice } from '@/lib/types'

function session(
  id: string,
  scheduledFor: string,
  status: StudentClassSession['status'] = 'planned',
  durationMin = 25,
): Pick<StudentClassSession, 'id' | 'title' | 'scheduledFor' | 'durationMin' | 'status'> {
  return { id, title: 'Lesson', scheduledFor, durationMin, status }
}

function invoice(
  partial: Partial<StudentPaymentInvoice> &
    Pick<StudentPaymentInvoice, 'number' | 'status' | 'sentAt' | 'monthKey'>,
): StudentPaymentInvoice {
  return {
    kind: 'month',
    studentName: 'Ella',
    teacherName: 'Teacher Ricky',
    teacherEmail: 'ricky@example.com',
    payCurrency: 'RMB',
    rateUsdCents: 1750,
    totalUsdCents: 3500,
    totalPayMinor: 25_200,
    fxRate: 7.2,
    fxRateDate: '2026-12-02',
    coveredClassIds: ['a', 'b'],
    lines: [
      {
        monthKey: partial.monthKey ?? '2026-12',
        durationMinutes: 25,
        classCount: 2,
        amountUsdCents: 3500,
        dateLabels: ['Dec 2 · 6:00 PM'],
      },
    ],
    ...partial,
  }
}

function privateStudent(
  overrides: Partial<InvoicesOverviewStudentInput> = {},
): InvoicesOverviewStudentInput {
  return {
    id: 'stu-ella',
    name: 'Ella',
    timeZone: 'UTC',
    paymentAgreement: {
      billingGroup: 'private',
      rateUsdCents: 1750,
      payCurrency: 'RMB',
      noticeHours: 24,
    },
    scheduledClasses: [
      session('jan-1', '2027-01-06T10:00:00.000Z'),
      session('jan-2', '2027-01-13T10:00:00.000Z'),
    ],
    ...overrides,
  }
}

/** Inside look-ahead window for January 2027 (UTC). */
const IN_WINDOW = new Date('2026-12-28T12:00:00.000Z')
/** Mid-month — outside look-ahead window. */
const OUTSIDE_WINDOW = new Date('2026-12-15T12:00:00.000Z')

describe('buildInvoicesOverviewQueue', () => {
  it('lists a private draft under Needs send fields', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          avatarUrl: '/student-avatars/stu-ella.png',
          paymentDraft: {
            kind: 'month',
            monthKey: '2027-01',
            waivedClassIds: [],
            updatedAt: '2026-12-28T08:00:00.000Z',
          },
        }),
      ],
      IN_WINDOW,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      kind: 'draft',
      statusLabel: 'Draft',
      studentName: 'Ella',
      avatarUrl: '/student-avatars/stu-ella.png',
      periodKey: '2027-01',
      nextHint: 'Send',
      href: '/students/stu-ella?tab=payments',
      invoiceNumber: '',
    })
    expect(rows[0].amountLabel).toMatch(/\$/)
  })

  it('lists unpaid sent invoices', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          paymentInvoices: [
            invoice({
              number: '006',
              status: 'sent',
              monthKey: '2026-12',
              sentAt: '2026-11-28T10:00:00.000Z',
            }),
          ],
        }),
      ],
      OUTSIDE_WINDOW,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      kind: 'unpaid',
      statusLabel: 'Unpaid',
      amountLabel: 'RMB 252.00',
      nextHint: 'Mark paid',
      periodLabel: 'December 2026',
      invoiceNumber: '006',
    })
  })

  it('adds Needs draft inside the window when rate is set and classes exist', () => {
    const rows = buildInvoicesOverviewQueue([privateStudent()], IN_WINDOW)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      kind: 'needs_draft',
      statusLabel: 'Needs draft',
      periodKey: '2027-01',
      periodLabel: 'January 2027',
      amountLabel: '—',
      nextHint: 'Create draft',
    })
  })

  it('omits school students', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          name: 'Yushang',
          id: 'stu-school',
          paymentAgreement: {
            billingGroup: 'School 1',
            payCurrency: 'RMB',
            noticeHours: 24,
          },
          paymentDraft: {
            kind: 'month',
            monthKey: '2027-01',
            waivedClassIds: [],
            updatedAt: '2026-12-28T08:00:00.000Z',
          },
        }),
      ],
      IN_WINDOW,
    )
    expect(rows).toEqual([])
  })

  it('omits Needs draft when no rate is set', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          paymentAgreement: {
            billingGroup: 'private',
            payCurrency: 'RMB',
            noticeHours: 24,
          },
        }),
      ],
      IN_WINDOW,
    )
    expect(rows).toEqual([])
  })

  it('omits Needs draft outside the five-day window', () => {
    const rows = buildInvoicesOverviewQueue([privateStudent()], OUTSIDE_WINDOW)
    expect(rows).toEqual([])
  })

  it('omits Needs draft when an open draft already exists', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          paymentDraft: {
            kind: 'month',
            monthKey: '2027-01',
            waivedClassIds: [],
            updatedAt: '2026-12-28T08:00:00.000Z',
          },
        }),
      ],
      IN_WINDOW,
    )
    expect(rows.map((row) => row.kind)).toEqual(['draft'])
  })

  it('omits Needs draft when the target month is already sent or paid', () => {
    const sent = buildInvoicesOverviewQueue(
      [
        privateStudent({
          paymentInvoices: [
            invoice({
              number: '007',
              status: 'sent',
              monthKey: '2027-01',
              sentAt: '2026-12-27T10:00:00.000Z',
              coveredClassIds: ['jan-1', 'jan-2'],
              lines: [
                {
                  monthKey: '2027-01',
                  durationMinutes: 25,
                  classCount: 2,
                  amountUsdCents: 3500,
                  dateLabels: [],
                },
              ],
            }),
          ],
        }),
      ],
      IN_WINDOW,
    )
    expect(sent.map((row) => row.kind)).toEqual(['unpaid'])

    const paid = buildInvoicesOverviewQueue(
      [
        privateStudent({
          paymentInvoices: [
            invoice({
              number: '008',
              status: 'paid',
              monthKey: '2027-01',
              sentAt: '2026-12-20T10:00:00.000Z',
              paidAt: '2026-12-22T10:00:00.000Z',
              coveredClassIds: ['jan-1', 'jan-2'],
              lines: [
                {
                  monthKey: '2027-01',
                  durationMinutes: 25,
                  classCount: 2,
                  amountUsdCents: 3500,
                  dateLabels: [],
                },
              ],
            }),
          ],
        }),
      ],
      IN_WINDOW,
    )
    expect(paid).toEqual([])
  })

  it('omits Needs draft when the month has no billable classes', () => {
    const rows = buildInvoicesOverviewQueue(
      [privateStudent({ scheduledClasses: [] })],
      IN_WINDOW,
    )
    expect(rows).toEqual([])
  })

  it('omits paid-only students with nothing actionable', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          paymentInvoices: [
            invoice({
              number: '009',
              status: 'paid',
              monthKey: '2026-11',
              sentAt: '2026-10-28T10:00:00.000Z',
              paidAt: '2026-11-01T10:00:00.000Z',
            }),
          ],
          scheduledClasses: [],
        }),
      ],
      OUTSIDE_WINDOW,
    )
    expect(rows).toEqual([])
  })

  it('lists on-break private drafts', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          rosterStatus: 'on_break',
          paymentDraft: {
            kind: 'month',
            monthKey: '2027-01',
            waivedClassIds: [],
            updatedAt: '2026-12-28T08:00:00.000Z',
          },
        }),
      ],
      IN_WINDOW,
    )
    expect(rows.map((row) => row.kind)).toEqual(['draft'])
  })

  it('lists on-break private unpaid invoices', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          rosterStatus: 'on_break',
          paymentInvoices: [
            invoice({
              number: '014',
              status: 'sent',
              monthKey: '2026-12',
              sentAt: '2026-11-28T10:00:00.000Z',
            }),
          ],
        }),
      ],
      OUTSIDE_WINDOW,
    )
    expect(rows.map((row) => row.kind)).toEqual(['unpaid'])
  })

  it('omits Needs draft for on-break private students even inside the window', () => {
    const rows = buildInvoicesOverviewQueue(
      [privateStudent({ rosterStatus: 'on_break' })],
      IN_WINDOW,
    )
    expect(rows).toEqual([])
  })

  it('omits Needs draft for former private students even inside the window', () => {
    const rows = buildInvoicesOverviewQueue(
      [privateStudent({ rosterStatus: 'former' })],
      IN_WINDOW,
    )
    expect(rows).toEqual([])
  })

  it('lists former private unpaid invoices', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          rosterStatus: 'former',
          paymentInvoices: [
            invoice({
              number: '016',
              status: 'sent',
              monthKey: '2026-12',
              sentAt: '2026-11-28T10:00:00.000Z',
            }),
          ],
        }),
      ],
      OUTSIDE_WINDOW,
    )
    expect(rows.map((row) => row.kind)).toEqual(['unpaid'])
  })

  it('omits settled on-break private students with nothing actionable', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          rosterStatus: 'on_break',
          paymentInvoices: [
            invoice({
              number: '015',
              status: 'paid',
              monthKey: '2026-11',
              sentAt: '2026-10-28T10:00:00.000Z',
              paidAt: '2026-11-01T10:00:00.000Z',
            }),
          ],
          scheduledClasses: [],
        }),
      ],
      IN_WINDOW,
    )
    expect(rows).toEqual([])
  })

  it('emits draft and unpaid as separate rows for the same student', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          paymentDraft: {
            kind: 'month',
            monthKey: '2027-01',
            waivedClassIds: [],
            updatedAt: '2026-12-28T08:00:00.000Z',
          },
          paymentInvoices: [
            invoice({
              number: '010',
              status: 'sent',
              monthKey: '2026-12',
              sentAt: '2026-11-28T10:00:00.000Z',
            }),
          ],
        }),
      ],
      IN_WINDOW,
    )
    expect(rows.map((row) => row.kind)).toEqual(['draft', 'unpaid'])
  })

  it('sorts Needs draft before Draft before Unpaid (oldest unpaid first)', () => {
    const rows = buildInvoicesOverviewQueue(
      [
        privateStudent({
          id: 'stu-b',
          name: 'Bea',
          scheduledClasses: [],
          paymentInvoices: [
            invoice({
              number: '011',
              status: 'sent',
              monthKey: '2026-11',
              sentAt: '2026-11-20T10:00:00.000Z',
              studentName: 'Bea',
            }),
            invoice({
              number: '012',
              status: 'sent',
              monthKey: '2026-12',
              sentAt: '2026-12-01T10:00:00.000Z',
              studentName: 'Bea',
            }),
          ],
        }),
        privateStudent({
          id: 'stu-a',
          name: 'Ada',
          paymentDraft: {
            kind: 'month',
            monthKey: '2027-01',
            waivedClassIds: [],
            updatedAt: '2026-12-28T08:00:00.000Z',
          },
        }),
        privateStudent({
          id: 'stu-c',
          name: 'Cara',
        }),
      ],
      IN_WINDOW,
    )
    expect(
      rows.map((row) => `${row.kind}:${row.studentName}:${row.kind === 'unpaid' ? row.sentAt : row.periodKey}`),
    ).toEqual([
      'needs_draft:Cara:2027-01',
      'draft:Ada:2027-01',
      'unpaid:Bea:2026-11-20T10:00:00.000Z',
      'unpaid:Bea:2026-12-01T10:00:00.000Z',
    ])
  })
})

describe('filterInvoicesOverviewRows', () => {
  const sample = buildInvoicesOverviewQueue(
    [
      privateStudent({
        id: 'stu-draft',
        name: 'Drafty',
        paymentDraft: {
          kind: 'month',
          monthKey: '2027-01',
          waivedClassIds: [],
          updatedAt: '2026-12-28T08:00:00.000Z',
        },
      }),
      privateStudent({
        id: 'stu-unpaid',
        name: 'Unpaid',
        scheduledClasses: [],
        paymentInvoices: [
          invoice({
            number: '013',
            status: 'sent',
            monthKey: '2026-12',
            sentAt: '2026-11-28T10:00:00.000Z',
            studentName: 'Unpaid',
          }),
        ],
      }),
      privateStudent({
        id: 'stu-needs',
        name: 'Needs',
      }),
    ],
    IN_WINDOW,
  )

  it('defaults Needs send to draft + needs_draft', () => {
    expect(filterInvoicesOverviewRows(sample, 'needs_send').map((row) => row.kind).sort()).toEqual([
      'draft',
      'needs_draft',
    ])
  })

  it('filters unpaid only', () => {
    expect(filterInvoicesOverviewRows(sample, 'unpaid').map((row) => row.kind)).toEqual(['unpaid'])
  })

  it('keeps all actionable', () => {
    expect(filterInvoicesOverviewRows(sample, 'all')).toHaveLength(3)
  })
})

describe('invoicesOverviewEmptyMessage', () => {
  it('returns a short empty line', () => {
    expect(invoicesOverviewEmptyMessage('needs_send', 0)).toBe('Nothing to send.')
    expect(invoicesOverviewEmptyMessage('needs_send', 2)).toBe('Nothing to send.')
    expect(invoicesOverviewEmptyMessage('unpaid', 2)).toBe('No unpaid invoices.')
    expect(invoicesOverviewEmptyMessage('all', 0)).toBe('Nothing to send or chase.')
  })
})

describe('invoicesOverviewHeaderCounts', () => {
  it('joins non-zero kind counts with middots', () => {
    expect(
      invoicesOverviewHeaderCounts([
        { kind: 'draft' },
        { kind: 'draft' },
        { kind: 'needs_draft' },
        { kind: 'unpaid' },
      ]),
    ).toBe('2 drafts · 1 needs draft · 1 unpaid')
  })

  it('uses singular labels and skips zero parts', () => {
    expect(invoicesOverviewHeaderCounts([{ kind: 'unpaid' }])).toBe('1 unpaid')
    expect(invoicesOverviewHeaderCounts([{ kind: 'draft' }])).toBe('1 draft')
    expect(invoicesOverviewHeaderCounts([{ kind: 'needs_draft' }])).toBe('1 needs draft')
  })

  it('returns empty when the queue is empty', () => {
    expect(invoicesOverviewHeaderCounts([])).toBe('')
  })
})
