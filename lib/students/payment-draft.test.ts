import { beforeEach, describe, expect, it } from 'vitest'
import { getStudents, saveStudents } from '@/lib/storage'
import {
  buildPaymentDraftMonthCalendar,
  buildPaymentDraftView,
  listPaymentDraftCandidateClassIds,
  nextMonthDraftTargetKey,
  resolveStudentPaymentDraft,
  withClassWaived,
} from '@/lib/students/payment-draft'
import {
  discardStudentPaymentDraft,
  getStudentProfileView,
  setStudentPaymentDraftClassWaived,
  startStudentPaymentDraft,
  updateStudentPaymentAgreement,
} from '@/lib/students/selectors'
import type { StudentClassSession, StudentRecord } from '@/lib/types'

class LocalStorageMock {
  private map = new Map<string, string>()

  clear() {
    this.map.clear()
  }

  getItem(key: string) {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null
  }

  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null
  }

  removeItem(key: string) {
    this.map.delete(key)
  }

  setItem(key: string, value: string) {
    this.map.set(key, value)
  }

  get length() {
    return this.map.size
  }
}

function seedStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  const nowIso = '2026-12-02T10:00:00.000Z'
  return {
    id: 'student-1',
    name: 'Ella',
    createdAt: nowIso,
    updatedAt: nowIso,
    assignedQuizIds: [],
    timeZone: 'Asia/Shanghai',
    ...overrides,
  }
}

function session(
  id: string,
  scheduledFor: string,
  status: StudentClassSession['status'],
  durationMin = 25,
  extras: Pick<StudentClassSession, 'chargeUsdCents' | 'demo'> = {},
): Pick<
  StudentClassSession,
  'id' | 'title' | 'scheduledFor' | 'durationMin' | 'status' | 'chargeUsdCents' | 'demo'
> {
  return { id, title: 'Lesson', scheduledFor, durationMin, status, ...extras }
}

beforeEach(() => {
  const storage = new LocalStorageMock()
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    writable: true,
    configurable: true,
  })
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage },
    writable: true,
    configurable: true,
  })
})

describe('buildPaymentDraftView — month', () => {
  const decemberClasses = [
    session('nov-completed', '2026-11-10T10:00:00.000Z', 'completed'),
    session('dec-completed', '2026-12-02T10:00:00.000Z', 'completed'),
    session('dec-planned-a', '2026-12-09T10:00:00.000Z', 'planned'),
    session('dec-planned-b', '2026-12-16T10:00:00.000Z', 'planned'),
    session('dec-missed', '2026-12-05T10:00:00.000Z', 'missed'),
    session('dec-cancelled', '2026-12-12T10:00:00.000Z', 'cancelled'),
    session('jan-planned', '2027-01-06T10:00:00.000Z', 'planned'),
  ]

  it('includes December calendar + completed unbilled + missed; excludes settled November and cancelled', () => {
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: {
        kind: 'month',
        monthKey: '2026-12',
        waivedClassIds: [],
        updatedAt: '2026-12-02T12:00:00.000Z',
      },
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes: decemberClasses,
    })
    expect(draft).not.toBeNull()
    expect(draft!.months).toHaveLength(1)
    expect(draft!.months[0]!.classes.map((row) => row.classId)).toEqual([
      'dec-completed',
      'dec-missed',
      'dec-planned-a',
      'dec-planned-b',
    ])
    expect(draft!.chargedClassCount).toBe(4)
    expect(draft!.totalUsdCents).toBe(7000)
    expect(draft!.totalUsdLabel).toBe('$70.00')
    expect(draft!.months[0]!.classes.find((row) => row.classId === 'dec-missed')?.role).toBe('no_show')
  })

  it('counts five weekly occurrences across five weeks, not a flat 8', () => {
    const fiveWeeks = [
      session('w1', '2026-12-01T10:00:00.000Z', 'planned'),
      session('w2', '2026-12-08T10:00:00.000Z', 'planned'),
      session('w3', '2026-12-15T10:00:00.000Z', 'planned'),
      session('w4', '2026-12-22T10:00:00.000Z', 'planned'),
      session('w5', '2026-12-29T10:00:00.000Z', 'planned'),
      session('next-month', '2027-01-05T10:00:00.000Z', 'planned'),
    ]
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: {
        kind: 'month',
        monthKey: '2026-12',
        waivedClassIds: [],
        updatedAt: '2026-12-02T12:00:00.000Z',
      },
      rateUsdCents: 2000,
      timeZone: 'Asia/Shanghai',
      classes: fiveWeeks,
    })
    expect(draft!.chargedClassCount).toBe(5)
    expect(draft!.totalUsdCents).toBe(10_000)
  })

  it('drops one rate when a class is waived, including a missed class', () => {
    const withMissedWaived = buildPaymentDraftView({
      onParentInvoices: true,
      draft: {
        kind: 'month',
        monthKey: '2026-12',
        waivedClassIds: ['dec-missed'],
        updatedAt: '2026-12-02T12:00:00.000Z',
      },
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes: decemberClasses,
    })
    expect(withMissedWaived!.chargedClassCount).toBe(3)
    expect(withMissedWaived!.totalUsdCents).toBe(5250)

    const restored = buildPaymentDraftView({
      onParentInvoices: true,
      draft: withClassWaived(
        {
          kind: 'month',
          monthKey: '2026-12',
          waivedClassIds: ['dec-missed'],
          updatedAt: '2026-12-02T12:00:00.000Z',
        },
        'dec-missed',
        false,
      ),
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes: decemberClasses,
    })
    expect(restored!.chargedClassCount).toBe(4)
    expect(restored!.totalUsdCents).toBe(7000)
  })

  it('counts a gift at $0 and a discount at its own price', () => {
    const classes = [
      session('gift', '2026-12-02T10:00:00.000Z', 'completed', 25, { chargeUsdCents: 0 }),
      session('discount', '2026-12-09T10:00:00.000Z', 'completed', 25, { chargeUsdCents: 500 }),
      session('full', '2026-12-16T10:00:00.000Z', 'planned', 25),
    ]
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: {
        kind: 'month',
        monthKey: '2026-12',
        waivedClassIds: [],
        updatedAt: '2026-12-02T12:00:00.000Z',
      },
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes,
    })
    expect(draft).not.toBeNull()
    expect(draft!.chargedClassCount).toBe(3)
    expect(draft!.totalUsdCents).toBe(2250)
    expect(draft!.months[0]!.classes.find((row) => row.classId === 'gift')?.isGift).toBe(true)
    expect(draft!.months[0]!.amountLines.some((line) => line.title === 'Gift')).toBe(true)
    expect(draft!.months[0]!.amountLines.some((line) => line.amountUsdCents === 500)).toBe(true)
  })

  it('can total a gift-only month at $0 without a standing rate', () => {
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: {
        kind: 'month',
        monthKey: '2026-12',
        waivedClassIds: [],
        updatedAt: '2026-12-02T12:00:00.000Z',
      },
      rateUsdCents: null,
      timeZone: 'Asia/Shanghai',
      classes: [session('gift', '2026-12-02T10:00:00.000Z', 'completed', 25, { chargeUsdCents: 0 })],
    })
    expect(draft!.chargedClassCount).toBe(1)
    expect(draft!.totalUsdCents).toBe(0)
    expect(draft!.totalUsdLabel).toBe('$0.00')
  })

  it('marks gift days on the draft calendar', () => {
    const calendar = buildPaymentDraftMonthCalendar({
      monthKey: '2026-12',
      timeZone: 'Asia/Shanghai',
      classes: [
        session('gift', '2026-12-02T10:00:00.000Z', 'completed', 25, { chargeUsdCents: 0 }),
        session('full', '2026-12-09T10:00:00.000Z', 'planned', 25),
      ],
    })
    expect(calendar).not.toBeNull()
    const giftDay = calendar!.weeks.flat().find((day) => day.marks.some((mark) => mark.isGift))
    expect(giftDay?.dateKey).toBe('2026-12-02')
  })

  it('updates the total when the live rate changes; stored draft has no cents', () => {
    const draftRecord = {
      kind: 'month' as const,
      monthKey: '2026-12',
      waivedClassIds: [] as string[],
      updatedAt: '2026-12-02T12:00:00.000Z',
    }
    expect(resolveStudentPaymentDraft(draftRecord)).toEqual({
      kind: 'month',
      monthKey: '2026-12',
      waivedClassIds: [],
      updatedAt: '2026-12-02T12:00:00.000Z',
    })
    expect(draftRecord).not.toHaveProperty('rateUsdCents')
    expect(draftRecord).not.toHaveProperty('totalUsdCents')

    const atOldRate = buildPaymentDraftView({
      onParentInvoices: true,
      draft: draftRecord,
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes: decemberClasses,
    })
    const atNewRate = buildPaymentDraftView({
      onParentInvoices: true,
      draft: draftRecord,
      rateUsdCents: 2000,
      timeZone: 'Asia/Shanghai',
      classes: decemberClasses,
    })
    expect(atOldRate!.totalUsdCents).toBe(7000)
    expect(atNewRate!.totalUsdCents).toBe(8000)
  })

  it('returns null for a school student', () => {
    expect(
      buildPaymentDraftView({
        onParentInvoices: false,
        draft: {
          kind: 'month',
          monthKey: '2026-12',
          waivedClassIds: [],
          updatedAt: '2026-12-02T12:00:00.000Z',
        },
        rateUsdCents: 1750,
        timeZone: 'Asia/Shanghai',
        classes: decemberClasses,
      }),
    ).toBeNull()
  })
})

describe('buildPaymentDraftView — catch-up', () => {
  it('lists completed unbilled months only, with no planned classes from the month ahead', () => {
    const classes = [
      session('oct', '2026-10-08T10:00:00.000Z', 'completed'),
      session('nov', '2026-11-10T10:00:00.000Z', 'completed'),
      session('dec-done', '2026-12-02T10:00:00.000Z', 'completed'),
      session('dec-planned', '2026-12-09T10:00:00.000Z', 'planned'),
      session('dec-missed', '2026-12-05T10:00:00.000Z', 'missed'),
    ]
    const draft = buildPaymentDraftView({
      onParentInvoices: true,
      draft: {
        kind: 'catch_up',
        monthKey: null,
        waivedClassIds: [],
        updatedAt: '2026-12-02T12:00:00.000Z',
      },
      rateUsdCents: 1750,
      timeZone: 'Asia/Shanghai',
      classes,
    })
    expect(draft!.months.map((m) => m.monthKey)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(draft!.months.flatMap((m) => m.classes.map((c) => c.classId))).toEqual([
      'oct',
      'nov',
      'dec-done',
    ])
    expect(draft!.chargedClassCount).toBe(3)
    expect(draft!.title).toBe('Oct–Dec 2026')
  })
})

describe('payment draft save', () => {
  it('saves and reloads a month draft with waived ids; completed class stays Unbilled', () => {
    saveStudents([
      seedStudent({
        paymentAgreement: {
          billingGroup: 'private',
          payCurrency: 'RMB',
          noticeHours: 24,
          rateUsdCents: 1750,
        },
        scheduledClasses: [
          {
            id: 'dec-completed',
            title: 'Lesson',
            scheduledFor: '2026-12-02T10:00:00.000Z',
            durationMin: 25,
            status: 'completed',
            goals: [],
            activities: [],
            plannedVocabulary: [],
            introducedWords: [],
            practicedWords: [],
            reviewedWords: [],
            learnedWords: [],
            createdAt: '2026-12-02T10:00:00.000Z',
            updatedAt: '2026-12-02T10:00:00.000Z',
          },
          {
            id: 'dec-planned',
            title: 'Lesson',
            scheduledFor: '2026-12-09T10:00:00.000Z',
            durationMin: 25,
            status: 'planned',
            goals: [],
            activities: [],
            plannedVocabulary: [],
            introducedWords: [],
            practicedWords: [],
            reviewedWords: [],
            learnedWords: [],
            createdAt: '2026-12-02T10:00:00.000Z',
            updatedAt: '2026-12-02T10:00:00.000Z',
          },
        ],
      }),
    ])

    const started = startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })
    expect(started).toEqual({ ok: true, changed: true })

    const waived = setStudentPaymentDraftClassWaived('student-1', 'dec-planned', true)
    expect(waived).toEqual({ ok: true, changed: true })

    const stored = getStudents().find((row) => row.id === 'student-1')
    expect(stored?.paymentDraft).toMatchObject({
      kind: 'month',
      monthKey: '2026-12',
      waivedClassIds: ['dec-planned'],
    })
    expect(stored?.paymentDraft).not.toHaveProperty('rateUsdCents')

    const profile = getStudentProfileView('student-1')
    expect(profile?.paymentDraft).toMatchObject({
      kind: 'month',
      monthKey: '2026-12',
      waivedClassIds: ['dec-planned'],
    })

    const discarded = discardStudentPaymentDraft('student-1')
    expect(discarded).toEqual({ ok: true, changed: true })
    expect(getStudents().find((row) => row.id === 'student-1')?.paymentDraft).toBeUndefined()
  })

  it('refuses a school student and hides the draft on the profile', () => {
    saveStudents([
      seedStudent({
        paymentAgreement: {
          billingGroup: 'School 1',
          payCurrency: 'RMB',
          noticeHours: 24,
        },
        paymentDraft: {
          kind: 'month',
          monthKey: '2026-12',
          waivedClassIds: [],
          updatedAt: '2026-12-02T12:00:00.000Z',
        },
        scheduledClasses: [
          {
            id: 'dec-planned',
            title: 'Lesson',
            scheduledFor: '2026-12-09T10:00:00.000Z',
            durationMin: 25,
            status: 'planned',
            goals: [],
            activities: [],
            plannedVocabulary: [],
            introducedWords: [],
            practicedWords: [],
            reviewedWords: [],
            learnedWords: [],
            createdAt: '2026-12-02T10:00:00.000Z',
            updatedAt: '2026-12-02T10:00:00.000Z',
          },
        ],
      }),
    ])

    expect(startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })).toEqual({
      ok: false,
      error: 'School students are not on parent invoices.',
    })
    expect(getStudentProfileView('student-1')?.paymentDraft).toBeNull()
  })

  it('refuses a month draft with no classes', () => {
    saveStudents([
      seedStudent({
        paymentAgreement: {
          billingGroup: 'private',
          payCurrency: 'RMB',
          noticeHours: 24,
        },
      }),
    ])
    expect(startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })).toEqual({
      ok: false,
      error: 'No classes on that month to draft.',
    })
  })

  it('keeps candidate ids for a catch-up draft from completed classes only', () => {
    const ids = listPaymentDraftCandidateClassIds({
      kind: 'catch_up',
      onParentInvoices: true,
      timeZone: 'Asia/Shanghai',
      classes: [
        session('dec-done', '2026-12-02T10:00:00.000Z', 'completed'),
        session('dec-planned', '2026-12-09T10:00:00.000Z', 'planned'),
      ],
    })
    expect(ids).toEqual(['dec-done'])
  })

  it('opens the next-month draft window in the last five days and stays late into the month', () => {
    expect(nextMonthDraftTargetKey('UTC', new Date('2026-12-27T12:00:00.000Z'))).toBe('2027-01')
    expect(nextMonthDraftTargetKey('UTC', new Date('2027-01-03T12:00:00.000Z'))).toBe('2027-01')
    expect(nextMonthDraftTargetKey('UTC', new Date('2027-01-15T12:00:00.000Z'))).toBeNull()
  })

  it('builds a month calendar that includes cancelled classes for review', () => {
    const calendar = buildPaymentDraftMonthCalendar({
      monthKey: '2026-12',
      timeZone: 'UTC',
      classes: [
        session('done', '2026-12-02T10:00:00.000Z', 'completed'),
        session('cancel', '2026-12-09T10:00:00.000Z', 'cancelled'),
        session('next', '2027-01-06T10:00:00.000Z', 'planned'),
      ],
    })
    expect(calendar).not.toBeNull()
    const days = calendar!.weeks.flat()
    expect(days.find((day) => day.dateKey === '2026-12-02')?.marks.map((m) => m.status)).toEqual([
      'completed',
    ])
    expect(days.find((day) => day.dateKey === '2026-12-09')?.marks.map((m) => m.status)).toEqual([
      'cancelled',
    ])
    expect(days.find((day) => day.dateKey === '2027-01-06')).toBeUndefined()
  })

  it('changing the agreement rate after a draft exists does not rewrite the draft object', () => {
    saveStudents([
      seedStudent({
        paymentAgreement: {
          billingGroup: 'private',
          payCurrency: 'RMB',
          noticeHours: 24,
          rateUsdCents: 1750,
        },
        scheduledClasses: [
          {
            id: 'dec-planned',
            title: 'Lesson',
            scheduledFor: '2026-12-09T10:00:00.000Z',
            durationMin: 25,
            status: 'planned',
            goals: [],
            activities: [],
            plannedVocabulary: [],
            introducedWords: [],
            practicedWords: [],
            reviewedWords: [],
            learnedWords: [],
            createdAt: '2026-12-02T10:00:00.000Z',
            updatedAt: '2026-12-02T10:00:00.000Z',
          },
        ],
      }),
    ])
    expect(startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' }).ok).toBe(true)
    const before = getStudents().find((row) => row.id === 'student-1')?.paymentDraft
    expect(updateStudentPaymentAgreement('student-1', { rateUsdCents: 2000 })).toEqual({
      ok: true,
      changed: true,
    })
    const after = getStudents().find((row) => row.id === 'student-1')?.paymentDraft
    expect(after).toEqual(before)
  })
})
