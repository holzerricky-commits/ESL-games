import { beforeEach, describe, expect, it } from 'vitest'
import { getStudents, saveStudents } from '@/lib/storage'
import {
  applyPaymentAgreementPatch,
  formatNoticeHoursHint,
  formatRegularClassSlotLine,
  formatUsdCents,
  formatUsdPerClassRateHint,
  formatUsdPerClassRateLabel,
  normalizeBillingMonth,
  normalizeSettledMonths,
  parseNoticeHoursInput,
  parseUsdRateInput,
  resolveStudentPaymentAgreement,
  resolveStudentRateClassMinutes,
  resolveStudentRegularClassSummary,
} from '@/lib/students/payment-agreement'
import {
  getStudentProfileView,
  updateStudentPaymentAgreement,
  upsertStudentClassSession,
} from '@/lib/students/selectors'
import type { StudentRecord } from '@/lib/types'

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
  const nowIso = '2026-04-20T10:00:00.000Z'
  return {
    id: 'student-1',
    name: 'Lina',
    createdAt: nowIso,
    updatedAt: nowIso,
    assignedQuizIds: [],
    timeZone: 'Asia/Shanghai',
    ...overrides,
  }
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

describe('payment agreement defaults', () => {
  it('treats a missing agreement as private, RMB, 24 hours, and no rate', () => {
    expect(resolveStudentPaymentAgreement(undefined)).toEqual({
      billingGroup: 'private',
      isPrivate: true,
      schoolName: null,
      onParentInvoices: true,
      rateUsdCents: null,
      rateUsdLabel: '',
      classLengthMinutes: null,
      classLengthSource: 'none',
      regularClassLines: [],
      rateFieldLabel: 'USD per class',
      rateFieldHint: formatUsdPerClassRateHint(null, 'none'),
      payCurrency: 'RMB',
      noticeHours: 24,
      paidThroughMonth: null,
      settledMonths: [],
    })
  })

  it('names the rate field with the student’s usual class length', () => {
    expect(resolveStudentRateClassMinutes({ weeklySlotDurations: [25, 25] })).toBe(25)
    expect(resolveStudentRateClassMinutes({ weeklySlotDurations: [50] })).toBe(50)
    expect(resolveStudentRateClassMinutes({ weeklySlotDurations: [25, 50] })).toBeNull()
    expect(
      resolveStudentRateClassMinutes({
        weeklySlotDurations: [],
        classDurations: [50, 50, 50],
      }),
    ).toBe(50)
    expect(formatUsdPerClassRateLabel(25)).toBe('USD per 25-min class')
    expect(formatUsdPerClassRateLabel(50)).toBe('USD per 50-min class')
    expect(formatUsdPerClassRateLabel(null)).toBe('USD per class')
    expect(
      resolveStudentPaymentAgreement(undefined, {
        classLengthMinutes: 25,
        classLengthSource: 'weekly',
        regularClassLines: ['Wed 6:00 PM · 25 min · every week'],
      }).rateFieldLabel,
    ).toBe('USD per 25-min class')
  })

  it('lists weekly times and keeps Schedule as the owner of length', () => {
    expect(
      formatRegularClassSlotLine({ dayOfWeek: 3, startMinute: 18 * 60, durationMinutes: 25 }),
    ).toBe('Wed 6:00 PM · 25 min · every week')
    expect(
      resolveStudentRegularClassSummary({
        weeklySlots: [
          { dayOfWeek: 3, startMinute: 18 * 60, durationMinutes: 25 },
          { dayOfWeek: 5, startMinute: 18 * 60, durationMinutes: 25 },
        ],
      }),
    ).toMatchObject({
      classLengthMinutes: 25,
      classLengthSource: 'weekly',
      regularClassLines: ['Wed 6:00 PM · 25 min · every week', 'Fri 6:00 PM · 25 min · every week'],
    })
    expect(
      resolveStudentRegularClassSummary({
        weeklySlots: [
          { dayOfWeek: 1, startMinute: 10 * 60, durationMinutes: 30 },
          { dayOfWeek: 4, startMinute: 10 * 60, durationMinutes: 60 },
        ],
      }),
    ).toMatchObject({
      classLengthMinutes: null,
      classLengthSource: 'mixed',
    })
  })

  it('treats a named school as off parent invoices, with no rate required', () => {
    const view = resolveStudentPaymentAgreement({
      billingGroup: '  School 1  ',
      payCurrency: 'RMB',
      noticeHours: 24,
    })
    expect(view.isPrivate).toBe(false)
    expect(view.schoolName).toBe('School 1')
    expect(view.onParentInvoices).toBe(false)
    expect(view.rateUsdCents).toBeNull()
  })

  it('keeps the word private as the private group', () => {
    expect(resolveStudentPaymentAgreement({ billingGroup: 'Private', payCurrency: 'RMB', noticeHours: 24 }).isPrivate).toBe(
      true,
    )
  })
})

describe('payment agreement amounts', () => {
  it('stores 17.50 as 1750 cents and shows two decimals', () => {
    const parsed = parseUsdRateInput('17.50')
    expect(parsed).toEqual({ ok: true, cents: 1750 })
    if (!parsed.ok || parsed.cents === null) return
    expect(formatUsdCents(parsed.cents)).toBe('17.50')
    expect(parseUsdRateInput('17.5')).toEqual({ ok: true, cents: 1750 })
    expect(parseUsdRateInput('$17')).toEqual({ ok: true, cents: 1700 })
    expect(parseUsdRateInput('')).toEqual({ ok: true, cents: null })
  })

  it('rejects more than two decimals and a rate that is too high', () => {
    expect(parseUsdRateInput('17.555').ok).toBe(false)
    expect(parseUsdRateInput('-1').ok).toBe(false)
    expect(parseUsdRateInput('100000.01').ok).toBe(false)
  })

  it('keeps notice hours inside 0 to 168, defaulting when the stored value is unusable', () => {
    expect(parseNoticeHoursInput('24')).toEqual({ ok: true, hours: 24 })
    expect(parseNoticeHoursInput('0')).toEqual({ ok: true, hours: 0 })
    expect(parseNoticeHoursInput('168')).toEqual({ ok: true, hours: 168 })
    expect(parseNoticeHoursInput('169').ok).toBe(false)
    expect(parseNoticeHoursInput('1.5').ok).toBe(false)
    expect(formatNoticeHoursHint(0)).toMatch(/anytime before class/i)
    expect(formatNoticeHoursHint(24)).toMatch(/0 = anytime before class/i)
    expect(formatNoticeHoursHint(24)).toMatch(/24h/i)
    expect(
      resolveStudentPaymentAgreement({
        billingGroup: 'private',
        payCurrency: 'usd',
        noticeHours: 1.5 as unknown as number,
      }).noticeHours,
    ).toBe(24)
    expect(
      resolveStudentPaymentAgreement({
        billingGroup: 'private',
        payCurrency: 'usd',
        noticeHours: 12,
      }).payCurrency,
    ).toBe('USD')
  })

  it('moves a student to a school without dropping a rate already set', () => {
    const withRate = applyPaymentAgreementPatch(undefined, {
      billingGroup: 'private',
      rateUsdCents: 1750,
      payCurrency: 'RMB',
      noticeHours: 24,
    })
    expect(withRate.ok).toBe(true)
    if (!withRate.ok) return
    const school = applyPaymentAgreementPatch(withRate.agreement, { billingGroup: 'School 1' })
    expect(school.ok).toBe(true)
    if (!school.ok) return
    expect(school.agreement.billingGroup).toBe('School 1')
    expect(school.agreement.rateUsdCents).toBe(1750)
    expect(resolveStudentPaymentAgreement(school.agreement).onParentInvoices).toBe(false)
  })
})

describe('payment agreement save', () => {
  it('reloads the private rate, RMB, and 24 hours from the student record', () => {
    saveStudents([seedStudent()])
    const saved = updateStudentPaymentAgreement('student-1', {
      rateUsdCents: 1750,
      payCurrency: 'RMB',
      noticeHours: 24,
    })
    expect(saved).toEqual({ ok: true, changed: true })

    const stored = getStudents().find((row) => row.id === 'student-1')
    expect(stored?.name).toBe('Lina')
    expect(stored?.timeZone).toBe('Asia/Shanghai')
    expect(stored?.paymentAgreement).toEqual({
      billingGroup: 'private',
      payCurrency: 'RMB',
      noticeHours: 24,
      rateUsdCents: 1750,
    })

    const profile = getStudentProfileView('student-1')
    expect(profile?.paymentAgreement).toMatchObject({
      isPrivate: true,
      onParentInvoices: true,
      rateUsdLabel: '17.50',
      rateUsdCents: 1750,
      payCurrency: 'RMB',
      noticeHours: 24,
      rateFieldLabel: 'USD per class',
    })
  })

  it('labels the rate with the class length from the calendar when there is one length', () => {
    saveStudents([seedStudent()])
    const created = upsertStudentClassSession('student-1', {
      title: 'Lesson',
      scheduledFor: '2026-05-01T10:00:00.000Z',
      durationMin: 25,
    })
    expect(created.ok).toBe(true)
    const profile = getStudentProfileView('student-1')
    expect(profile?.paymentAgreement.classLengthMinutes).toBe(25)
    expect(profile?.paymentAgreement.classLengthSource).toBe('calendar')
    expect(profile?.paymentAgreement.rateFieldLabel).toBe('USD per 25-min class')
    expect(profile?.paymentAgreement.regularClassLines).toEqual(['25 min on the calendar'])
    expect(profile?.paymentAgreement.rateFieldHint).toBe(formatUsdPerClassRateHint(25, 'calendar'))
  })

  it('saves a school name and leaves the student off parent invoices', () => {
    saveStudents([seedStudent()])
    const school = updateStudentPaymentAgreement('student-1', { billingGroup: 'School 1' })
    expect(school.ok).toBe(true)
    const profile = getStudentProfileView('student-1')
    expect(profile?.paymentAgreement.schoolName).toBe('School 1')
    expect(profile?.paymentAgreement.onParentInvoices).toBe(false)
    expect(profile?.paymentAgreement.rateUsdCents).toBeNull()
  })

  it('does not write the record when the values are still the defaults', () => {
    saveStudents([seedStudent()])
    const saved = updateStudentPaymentAgreement('student-1', {
      billingGroup: 'private',
      payCurrency: 'RMB',
      noticeHours: 24,
      rateUsdCents: null,
    })
    expect(saved).toEqual({ ok: true, changed: false })
    expect(getStudents().find((row) => row.id === 'student-1')?.paymentAgreement).toBeUndefined()
  })

  it('saves paid through and drops settled months on or before it', () => {
    saveStudents([seedStudent()])
    const first = updateStudentPaymentAgreement('student-1', {
      paidThroughMonth: '2026-09',
      settledMonths: ['2026-10', '2026-08', '2026-10'],
    })
    expect(first).toEqual({ ok: true, changed: true })
    expect(getStudents().find((row) => row.id === 'student-1')?.paymentAgreement).toMatchObject({
      paidThroughMonth: '2026-09',
      settledMonths: ['2026-10'],
    })

    const advanced = updateStudentPaymentAgreement('student-1', { paidThroughMonth: '2026-10' })
    expect(advanced).toEqual({ ok: true, changed: true })
    const stored = getStudents().find((row) => row.id === 'student-1')?.paymentAgreement
    expect(stored?.paidThroughMonth).toBe('2026-10')
    expect(stored?.settledMonths).toBeUndefined()
    expect(getStudentProfileView('student-1')?.paymentAgreement.settledMonths).toEqual([])
  })
})

describe('billing month helpers', () => {
  it('accepts YYYY-MM and rejects bad months', () => {
    expect(normalizeBillingMonth('2026-11')).toBe('2026-11')
    expect(normalizeBillingMonth(' 2026-01 ')).toBe('2026-01')
    expect(normalizeBillingMonth('2026-13')).toBeNull()
    expect(normalizeBillingMonth('2026-1')).toBeNull()
    expect(normalizeBillingMonth('November 2026')).toBeNull()
  })

  it('keeps settled months after paid through only', () => {
    expect(normalizeSettledMonths(['2026-10', '2026-12', '2026-10', 'bad'], '2026-11')).toEqual([
      '2026-12',
    ])
    expect(normalizeSettledMonths(['2026-10'], null)).toEqual(['2026-10'])
  })
})
