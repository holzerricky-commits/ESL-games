import type { StudentPaymentAgreement } from '@/lib/types'
import type { StudentPaymentAgreementView } from '@/lib/students/types'
import { DAY_LABELS, fmtScheduleMinute } from '@/lib/schedule/schedule-time-labels'

/** Stored billing group for a parent-invoice student. */
export const PRIVATE_BILLING_GROUP = 'private'

/** What the parent pays in, until the teacher picks another currency. */
export const DEFAULT_PAY_CURRENCY = 'RMB'

/**
 * Free-cancel window until the teacher overrides it.
 * 0 means the parent can cancel anytime before class starts.
 */
export const DEFAULT_NOTICE_HOURS = 24

/** Inclusive upper bound for the notice window (one week). */
export const MAX_NOTICE_HOURS = 168

/** $10,000.00 — above any real per-class rate, so a stray extra digit is rejected. */
export const MAX_RATE_USD_CENTS = 1_000_000

export const MAX_SCHOOL_NAME_LENGTH = 80

/** Currencies the teacher can pick. RMB is the default. USD stays the price either way. */
export const PAY_CURRENCY_OPTIONS = ['RMB', 'USD', 'EUR', 'GBP', 'HKD'] as const

export interface StudentPaymentAgreementPatch {
  /** `private`, or a school name. */
  billingGroup?: string
  /** Whole USD cents. Null clears a rate that was set. */
  rateUsdCents?: number | null
  payCurrency?: string
  noticeHours?: number
  /** YYYY-MM. Null clears paid through. */
  paidThroughMonth?: string | null
  /** Extra YYYY-MM values marked settled without moving paid through. */
  settledMonths?: string[]
}

export function formatUsdCents(cents: number): string {
  const negative = cents < 0
  const abs = Math.abs(Math.trunc(cents))
  const dollars = Math.floor(abs / 100)
  const rem = abs % 100
  return `${negative ? '-' : ''}${dollars}.${String(rem).padStart(2, '0')}`
}

export type StudentRegularClassSlot = {
  dayOfWeek: number
  startMinute: number
  durationMinutes: number
}

export type StudentRateClassLengthSource = StudentPaymentAgreementView['classLengthSource']

export interface StudentRegularClassSummary {
  classLengthMinutes: number | null
  classLengthSource: StudentRateClassLengthSource
  regularClassLines: string[]
}

/**
 * One shared length → that length. Empty or mixed → null.
 * Weekly slots win over the calendar when both are passed in.
 */
export function resolveStudentRateClassMinutes(input: {
  weeklySlotDurations?: ReadonlyArray<number>
  classDurations?: ReadonlyArray<number>
}): number | null {
  const fromSlots = uniquePositiveDuration(input.weeklySlotDurations)
  if (fromSlots !== undefined) return fromSlots
  return uniquePositiveDuration(input.classDurations) ?? null
}

function uniquePositiveDuration(values: ReadonlyArray<number> | undefined): number | null | undefined {
  if (!values || values.length === 0) return undefined
  const cleaned = values
    .map((n) => (Number.isFinite(n) ? Math.floor(n) : 0))
    .filter((n) => n > 0)
  if (cleaned.length === 0) return undefined
  const first = cleaned[0]!
  if (cleaned.every((n) => n === first)) return first
  return null
}

/** One weekly time as shown on Payments / Schedule. */
export function formatRegularClassSlotLine(slot: StudentRegularClassSlot): string {
  const day = DAY_LABELS[slot.dayOfWeek] ?? 'Day'
  return `${day} ${fmtScheduleMinute(slot.startMinute)} · ${slot.durationMinutes} min · every week`
}

/** Weekly times own the length. Calendar lengths are only a fallback when there is no weekly time. */
export function resolveStudentRegularClassSummary(input: {
  weeklySlots?: ReadonlyArray<StudentRegularClassSlot>
  classDurations?: ReadonlyArray<number>
}): StudentRegularClassSummary {
  const weeklySlots = [...(input.weeklySlots ?? [])]
    .map((slot) => ({
      dayOfWeek: Math.max(0, Math.min(6, Math.floor(slot.dayOfWeek))),
      startMinute: Math.max(0, Math.floor(slot.startMinute)),
      durationMinutes: Math.floor(slot.durationMinutes),
    }))
    .filter((slot) => slot.durationMinutes > 0)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute)

  const regularClassLines = weeklySlots.map((slot) => formatRegularClassSlotLine(slot))
  const fromSlots = uniquePositiveDuration(weeklySlots.map((slot) => slot.durationMinutes))
  if (fromSlots !== undefined) {
    return {
      classLengthMinutes: fromSlots,
      classLengthSource: fromSlots === null ? 'mixed' : 'weekly',
      regularClassLines,
    }
  }

  const fromClasses = uniquePositiveDuration(input.classDurations)
  if (fromClasses === undefined) {
    return { classLengthMinutes: null, classLengthSource: 'none', regularClassLines: [] }
  }
  if (fromClasses === null) {
    return { classLengthMinutes: null, classLengthSource: 'mixed', regularClassLines: [] }
  }
  return {
    classLengthMinutes: fromClasses,
    classLengthSource: 'calendar',
    regularClassLines: [`${fromClasses} min on the calendar`],
  }
}

/** Field label naming the class length when we know it. */
export function formatUsdPerClassRateLabel(minutes: number | null): string {
  if (minutes == null) return 'USD per class'
  return `USD per ${minutes}-min class`
}

export function formatUsdPerClassRateHint(
  minutes: number | null,
  source: StudentRateClassLengthSource = minutes == null ? 'none' : 'weekly',
): string {
  if (source === 'mixed') return 'One rate still applies until Schedule has a single length.'
  if (minutes == null || source === 'none') return 'Example 17.50. Add a weekly time to name the length.'
  if (source === 'calendar') return `One ${minutes}-minute class. Prefer a weekly time on Schedule.`
  return `One ${minutes}-minute class.`
}

/** Parse a dollar field. Empty means no rate yet. At most two decimal places. */
export function parseUsdRateInput(
  raw: string,
): { ok: true; cents: number | null } | { ok: false; error: string } {
  const trimmed = raw.trim().replace(/^\$/, '').replace(/\s+/g, '')
  if (!trimmed) return { ok: true, cents: null }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { ok: false, error: 'Use dollars and cents, like 17.50.' }
  }
  const [whole, frac = ''] = trimmed.split('.')
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents > MAX_RATE_USD_CENTS) {
    return { ok: false, error: 'That rate is too high.' }
  }
  return { ok: true, cents }
}

export function parseNoticeHoursInput(
  raw: string,
): { ok: true; hours: number } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'Use whole hours.' }
  const hours = Number(trimmed)
  if (hours > MAX_NOTICE_HOURS) {
    return { ok: false, error: `Use 0 to ${MAX_NOTICE_HOURS} hours.` }
  }
  return { ok: true, hours }
}

/** Help under the free-cancel field. 0 is the no-notice / anytime-before-class option. */
export function formatNoticeHoursHint(hours: number): string {
  if (hours === 0) return 'Free cancel anytime before class starts.'
  return `Free cancel ${hours}h before start. 0 = anytime before class.`
}

export function normalizePayCurrency(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_PAY_CURRENCY
  const code = raw.trim().toUpperCase()
  if (!code) return DEFAULT_PAY_CURRENCY
  if ((PAY_CURRENCY_OPTIONS as readonly string[]).includes(code)) return code
  if (/^[A-Z]{3,6}$/.test(code)) return code
  return DEFAULT_PAY_CURRENCY
}

/** Empty or the word private (any case) is the private group. Anything else is a school name. */
export function normalizeBillingGroup(raw: unknown): string {
  if (typeof raw !== 'string') return PRIVATE_BILLING_GROUP
  const trimmed = raw.trim().replace(/\s+/g, ' ')
  if (!trimmed || trimmed.toLowerCase() === PRIVATE_BILLING_GROUP) return PRIVATE_BILLING_GROUP
  return trimmed.slice(0, MAX_SCHOOL_NAME_LENGTH)
}

function readRateCents(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return null
  if (raw < 0 || raw > MAX_RATE_USD_CENTS) return null
  return raw
}

function readNoticeHours(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return DEFAULT_NOTICE_HOURS
  if (raw < 0 || raw > MAX_NOTICE_HOURS) return DEFAULT_NOTICE_HOURS
  return raw
}

/** YYYY-MM only. Invalid values become null. */
export function normalizeBillingMonth(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!/^\d{4}-\d{2}$/.test(trimmed)) return null
  const year = Number(trimmed.slice(0, 4))
  const month = Number(trimmed.slice(5, 7))
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null
  if (!Number.isInteger(month) || month < 1 || month > 12) return null
  return trimmed
}

/**
 * Unique YYYY-MM values, sorted ascending.
 * Drops anything on or before paid through (those months are already covered).
 */
export function normalizeSettledMonths(
  raw: unknown,
  paidThroughMonth: string | null,
): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  for (const entry of raw) {
    const month = normalizeBillingMonth(entry)
    if (!month) continue
    if (paidThroughMonth && month <= paidThroughMonth) continue
    seen.add(month)
  }
  return [...seen].sort()
}

/** Fill defaults. A named school is enough to leave the student off parent invoices. */
export function resolveStudentPaymentAgreement(
  raw: StudentPaymentAgreement | null | undefined,
  options?: {
    classLengthMinutes?: number | null
    classLengthSource?: StudentRateClassLengthSource
    regularClassLines?: string[]
  },
): StudentPaymentAgreementView {
  const billingGroup = normalizeBillingGroup(raw?.billingGroup)
  const isPrivate = billingGroup === PRIVATE_BILLING_GROUP
  const rateUsdCents = readRateCents(raw?.rateUsdCents)
  const classLengthMinutes =
    options && 'classLengthMinutes' in options ? (options.classLengthMinutes ?? null) : null
  const classLengthSource = options?.classLengthSource ?? (classLengthMinutes == null ? 'none' : 'weekly')
  const regularClassLines = options?.regularClassLines ?? []
  const paidThroughMonth = normalizeBillingMonth(raw?.paidThroughMonth)
  const settledMonths = normalizeSettledMonths(raw?.settledMonths, paidThroughMonth)
  return {
    billingGroup,
    isPrivate,
    schoolName: isPrivate ? null : billingGroup,
    onParentInvoices: isPrivate,
    rateUsdCents,
    rateUsdLabel: rateUsdCents === null ? '' : formatUsdCents(rateUsdCents),
    classLengthMinutes,
    classLengthSource,
    regularClassLines,
    rateFieldLabel: formatUsdPerClassRateLabel(classLengthMinutes),
    rateFieldHint: formatUsdPerClassRateHint(classLengthMinutes, classLengthSource),
    payCurrency: normalizePayCurrency(raw?.payCurrency),
    noticeHours: readNoticeHours(raw?.noticeHours),
    paidThroughMonth,
    settledMonths,
  }
}

function agreementForSave(view: StudentPaymentAgreementView): StudentPaymentAgreement {
  const agreement: StudentPaymentAgreement = {
    billingGroup: view.billingGroup,
    payCurrency: view.payCurrency,
    noticeHours: view.noticeHours,
  }
  if (view.rateUsdCents !== null) agreement.rateUsdCents = view.rateUsdCents
  if (view.paidThroughMonth) agreement.paidThroughMonth = view.paidThroughMonth
  if (view.settledMonths.length > 0) agreement.settledMonths = [...view.settledMonths]
  return agreement
}

export function applyPaymentAgreementPatch(
  current: StudentPaymentAgreement | null | undefined,
  patch: StudentPaymentAgreementPatch,
): { ok: true; agreement: StudentPaymentAgreement } | { ok: false; error: string } {
  const resolved = resolveStudentPaymentAgreement(current)
  let billingGroup = resolved.billingGroup
  let rateUsdCents = resolved.rateUsdCents
  let payCurrency = resolved.payCurrency
  let noticeHours = resolved.noticeHours
  let paidThroughMonth = resolved.paidThroughMonth
  let settledMonths = resolved.settledMonths

  if (patch.billingGroup !== undefined) {
    if (typeof patch.billingGroup !== 'string') {
      return { ok: false, error: 'Enter a school name, or choose Private.' }
    }
    const trimmed = patch.billingGroup.trim().replace(/\s+/g, ' ')
    if (!trimmed) return { ok: false, error: 'Enter a school name, or choose Private.' }
    if (trimmed.length > MAX_SCHOOL_NAME_LENGTH) {
      return { ok: false, error: 'Use a shorter school name.' }
    }
    billingGroup = trimmed.toLowerCase() === PRIVATE_BILLING_GROUP ? PRIVATE_BILLING_GROUP : trimmed
  }

  if (patch.rateUsdCents !== undefined) {
    if (patch.rateUsdCents === null) {
      rateUsdCents = null
    } else if (
      typeof patch.rateUsdCents !== 'number' ||
      !Number.isInteger(patch.rateUsdCents) ||
      patch.rateUsdCents < 0 ||
      patch.rateUsdCents > MAX_RATE_USD_CENTS
    ) {
      return { ok: false, error: 'Use dollars and cents, like 17.50.' }
    } else {
      rateUsdCents = patch.rateUsdCents
    }
  }

  if (patch.payCurrency !== undefined) {
    if (typeof patch.payCurrency !== 'string' || !patch.payCurrency.trim()) {
      return { ok: false, error: 'Choose a pay currency.' }
    }
    const requested = patch.payCurrency.trim().toUpperCase()
    const next = normalizePayCurrency(patch.payCurrency)
    if (next !== requested) return { ok: false, error: 'Use a currency code like RMB.' }
    payCurrency = next
  }

  if (patch.noticeHours !== undefined) {
    if (
      typeof patch.noticeHours !== 'number' ||
      !Number.isInteger(patch.noticeHours) ||
      patch.noticeHours < 0 ||
      patch.noticeHours > MAX_NOTICE_HOURS
    ) {
      return { ok: false, error: `Use 0 to ${MAX_NOTICE_HOURS} hours.` }
    }
    noticeHours = patch.noticeHours
  }

  if (patch.paidThroughMonth !== undefined) {
    if (patch.paidThroughMonth === null || patch.paidThroughMonth === '') {
      paidThroughMonth = null
    } else {
      const month = normalizeBillingMonth(patch.paidThroughMonth)
      if (!month) return { ok: false, error: 'Use a month like 2026-11.' }
      paidThroughMonth = month
    }
  }

  if (patch.settledMonths !== undefined) {
    if (!Array.isArray(patch.settledMonths)) {
      return { ok: false, error: 'Settled months must be a list of YYYY-MM values.' }
    }
    for (const entry of patch.settledMonths) {
      if (normalizeBillingMonth(entry) === null) {
        return { ok: false, error: 'Use a month like 2026-11.' }
      }
    }
    settledMonths = normalizeSettledMonths(patch.settledMonths, paidThroughMonth)
  } else {
    settledMonths = normalizeSettledMonths(settledMonths, paidThroughMonth)
  }

  return {
    ok: true,
    agreement: agreementForSave({
      ...resolved,
      billingGroup,
      isPrivate: billingGroup === PRIVATE_BILLING_GROUP,
      schoolName: billingGroup === PRIVATE_BILLING_GROUP ? null : billingGroup,
      onParentInvoices: billingGroup === PRIVATE_BILLING_GROUP,
      rateUsdCents,
      rateUsdLabel: rateUsdCents === null ? '' : formatUsdCents(rateUsdCents),
      payCurrency,
      noticeHours,
      paidThroughMonth,
      settledMonths,
    }),
  }
}

/** True when `next` matches the agreement already stored, including defaults when nothing is stored. */
export function paymentAgreementUnchanged(
  current: StudentPaymentAgreement | null | undefined,
  next: StudentPaymentAgreement,
): boolean {
  const canonical = agreementForSave(resolveStudentPaymentAgreement(current))
  return JSON.stringify(canonical) === JSON.stringify(next)
}
