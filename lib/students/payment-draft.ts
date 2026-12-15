import { formatInTimeZone } from 'date-fns-tz'
import {
  DEFAULT_STUDENT_TIME_ZONE,
  isValidIanaTimeZone,
  wallClockInZone,
  zonedDateKeyToday,
} from '@/lib/schedule/zoned-time'
import { WEEK_STARTS_ON } from '@/lib/schedule/week-view-layout'
import { formatUsdCents, normalizeBillingMonth } from '@/lib/students/payment-agreement'
import {
  buildCatchUpList,
  classBillingMonthKey,
  formatBillingMonthLabel,
  formatBillingPeriodLabel,
} from '@/lib/students/payment-catch-up'
import {
  hasCustomCharge,
  isGiftCharge,
  resolveClassChargeUsdCents,
} from '@/lib/students/class-charge'
import type { StudentPaymentDraftView } from '@/lib/students/types'
import type {
  StudentClassSession,
  StudentClassStatus,
  StudentPaymentDraft,
  StudentPaymentDraftKind,
} from '@/lib/types'

export type PaymentDraftClassRole = 'scheduled' | 'completed' | 'no_show'

export type PaymentDraftClassLine = {
  classId: string
  scheduledFor: string
  whenLabel: string
  durationMinutes: number
  title: string
  status: StudentClassStatus
  role: PaymentDraftClassRole
  waived: boolean
  /** Stored override. Undefined = normal rate. `0` = gift. */
  chargeUsdCents?: number
  demo?: boolean
  /** Resolved USD cents for this class. Null when a standing rate is still needed. */
  amountUsdCents: number | null
  /** True when chargeUsdCents === 0. */
  isGift: boolean
}

export type PaymentDraftAmountLine = {
  durationMinutes: number
  classCount: number
  /** Whole USD cents for this line. Null when no rate is set. */
  amountUsdCents: number | null
  /** USD cents per class on this line. Null when unresolved. */
  rateUsdCents: number | null
  /** e.g. "4 × 25 min · $17.50 = $70.00" or "Gift · Dec 2 · 6:00 PM · $0.00" */
  label: string
  /** Optional frozen title, e.g. "Gift". */
  title?: string
  /** Class dates on this line. */
  dateLabels: string[]
}

export type PaymentDraftMonthBlock = {
  monthKey: string
  monthLabel: string
  amountLines: PaymentDraftAmountLine[]
  classes: PaymentDraftClassLine[]
  chargedClassCount: number
  amountUsdCents: number | null
}

export type PaymentDraftBuiltView = {
  kind: StudentPaymentDraftKind
  monthKey: string | null
  /** Period label, e.g. "December 2026" or "Nov–Dec 2026". */
  title: string
  months: PaymentDraftMonthBlock[]
  chargedClassCount: number
  totalUsdCents: number | null
  totalUsdLabel: string
  waivedClassIds: string[]
  updatedAt: string
}

const MONTH_DRAFT_STATUSES: ReadonlySet<StudentClassStatus> = new Set([
  'planned',
  'prepared',
  'in_progress',
  'completed',
  'missed',
])

function resolveZone(timeZone: string | null | undefined): string {
  const raw = typeof timeZone === 'string' ? timeZone.trim() : ''
  if (raw && isValidIanaTimeZone(raw)) return raw
  return DEFAULT_STUDENT_TIME_ZONE
}

function formatClassWhenLabel(scheduledFor: string, timeZone: string): string {
  try {
    return formatInTimeZone(new Date(scheduledFor), timeZone, 'MMM d · h:mm a')
  } catch {
    return scheduledFor
  }
}

function roleForStatus(status: StudentClassStatus): PaymentDraftClassRole {
  if (status === 'missed') return 'no_show'
  if (status === 'completed') return 'completed'
  return 'scheduled'
}

function uniqueSortedIds(ids: ReadonlyArray<unknown>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of ids) {
    if (typeof raw !== 'string') continue
    const id = raw.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

function asDraftView(
  draft: StudentPaymentDraftView | StudentPaymentDraft | null | undefined,
): StudentPaymentDraftView | null {
  if (!draft || typeof draft !== 'object') return null
  if (draft.kind === 'catch_up') {
    return {
      kind: 'catch_up',
      monthKey: null,
      waivedClassIds: uniqueSortedIds(draft.waivedClassIds),
      updatedAt:
        typeof draft.updatedAt === 'string' && draft.updatedAt.trim()
          ? draft.updatedAt.trim()
          : new Date(0).toISOString(),
    }
  }
  if (draft.kind === 'month') {
    const monthKey = normalizeBillingMonth(
      'monthKey' in draft ? draft.monthKey : undefined,
    )
    if (!monthKey) return null
    return {
      kind: 'month',
      monthKey,
      waivedClassIds: uniqueSortedIds(draft.waivedClassIds),
      updatedAt:
        typeof draft.updatedAt === 'string' && draft.updatedAt.trim()
          ? draft.updatedAt.trim()
          : new Date(0).toISOString(),
    }
  }
  return null
}

/** Normalize a stored draft. Invalid kind / month → null. */
export function resolveStudentPaymentDraft(
  raw: StudentPaymentDraft | null | undefined,
): StudentPaymentDraftView | null {
  return asDraftView(raw)
}

/** Current calendar month in the student timezone, as YYYY-MM. */
export function currentBillingMonthKey(
  timeZone: string | null | undefined,
  now: Date = new Date(),
): string {
  const zone = resolveZone(timeZone)
  return zonedDateKeyToday(zone, now).slice(0, 7)
}

/** Shift a YYYY-MM by whole months. */
export function addBillingMonths(monthKey: string, delta: number): string | null {
  const month = normalizeBillingMonth(monthKey)
  if (!month) return null
  const year = Number(month.slice(0, 4))
  const monthIndex = Number(month.slice(5, 7)) - 1 + delta
  const date = new Date(year, monthIndex, 1)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

/** Next calendar month in the student timezone, as YYYY-MM. */
export function nextBillingMonthKey(
  timeZone: string | null | undefined,
  now: Date = new Date(),
): string {
  return addBillingMonths(currentBillingMonthKey(timeZone, now), 1) ?? currentBillingMonthKey(timeZone, now)
}

/**
 * Month to auto-draft for advance billing, or null if outside the window.
 * Opens 5 days before the next month; stays on the new month for its first 5 days (late OK).
 */
export function nextMonthDraftTargetKey(
  timeZone: string | null | undefined,
  now: Date = new Date(),
): string | null {
  const zone = resolveZone(timeZone)
  const todayKey = zonedDateKeyToday(zone, now)
  const current = todayKey.slice(0, 7)
  const next = addBillingMonths(current, 1)
  if (!next) return null

  const todayUtc = Date.UTC(
    Number(todayKey.slice(0, 4)),
    Number(todayKey.slice(5, 7)) - 1,
    Number(todayKey.slice(8, 10)),
  )
  const nextStartUtc = Date.UTC(Number(next.slice(0, 4)), Number(next.slice(5, 7)) - 1, 1)
  const daysUntilNext = Math.round((nextStartUtc - todayUtc) / 86_400_000)
  if (daysUntilNext <= 5 && daysUntilNext >= 0) return next

  const dayOfMonth = Number(todayKey.slice(8, 10))
  if (dayOfMonth <= 5) return current
  return null
}

/** Last calendar day of YYYY-MM as a Date at local midnight (for daysAheadToCover). */
export function endOfBillingMonthDate(monthKey: string): Date | null {
  const month = normalizeBillingMonth(monthKey)
  if (!month) return null
  const year = Number(month.slice(0, 4))
  const monthIndex = Number(month.slice(5, 7)) - 1
  return new Date(year, monthIndex + 1, 0)
}

export type PaymentDraftCalendarMark = {
  classId: string
  status: StudentClassStatus
  whenLabel: string
  /** Gift class (`chargeUsdCents === 0`). */
  isGift: boolean
}

export type PaymentDraftCalendarDay = {
  /** YYYY-MM-DD in the student timezone. */
  dateKey: string
  dayOfMonth: number
  inMonth: boolean
  marks: PaymentDraftCalendarMark[]
}

export type PaymentDraftMonthCalendar = {
  monthKey: string
  weeks: PaymentDraftCalendarDay[][]
}

/**
 * Month grid for draft review — includes cancelled / missed / completed / upcoming
 * so the teacher can spot gaps before issuing.
 */
export function buildPaymentDraftMonthCalendar(input: {
  monthKey: string
  timeZone: string | null | undefined
  classes: ReadonlyArray<
    Pick<StudentClassSession, 'id' | 'scheduledFor' | 'durationMin' | 'status' | 'chargeUsdCents'>
  >
}): PaymentDraftMonthCalendar | null {
  const monthKey = normalizeBillingMonth(input.monthKey)
  if (!monthKey) return null
  const zone = resolveZone(input.timeZone)
  const year = Number(monthKey.slice(0, 4))
  const monthIndex = Number(monthKey.slice(5, 7)) - 1
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()

  const marksByDate = new Map<string, PaymentDraftCalendarMark[]>()
  for (const session of input.classes) {
    const wall = wallClockInZone(session.scheduledFor, zone)
    if (!wall) continue
    const sessionMonth = wall.dateKey.slice(0, 7)
    if (sessionMonth !== monthKey) continue
    const mark: PaymentDraftCalendarMark = {
      classId: session.id,
      status: session.status,
      whenLabel: formatClassWhenLabel(session.scheduledFor, zone),
      isGift: isGiftCharge(session.chargeUsdCents),
    }
    const bucket = marksByDate.get(wall.dateKey)
    if (bucket) bucket.push(mark)
    else marksByDate.set(wall.dateKey, [mark])
  }

  const firstOfMonth = new Date(year, monthIndex, 1)
  const startDow = firstOfMonth.getDay()
  const leading = (startDow - WEEK_STARTS_ON + 7) % 7
  const totalCells = Math.ceil((leading + daysInMonth) / 7) * 7

  const days: PaymentDraftCalendarDay[] = []
  for (let i = 0; i < totalCells; i++) {
    const dayNumber = i - leading + 1
    const inMonth = dayNumber >= 1 && dayNumber <= daysInMonth
    const date = new Date(year, monthIndex, dayNumber)
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    const dateKey = `${y}-${m}-${d}`
    days.push({
      dateKey,
      dayOfMonth: date.getDate(),
      inMonth,
      marks: inMonth ? (marksByDate.get(dateKey) ?? []).slice().sort((a, b) => a.whenLabel.localeCompare(b.whenLabel)) : [],
    })
  }

  const weeks: PaymentDraftCalendarDay[][] = []
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7))
  }
  return { monthKey, weeks }
}

type ClassChargeFields = Pick<StudentClassSession, 'chargeUsdCents' | 'demo'>

function toClassLine(
  input: {
    classId: string
    scheduledFor: string
    whenLabel: string
    durationMinutes: number
    title: string
    status: StudentClassStatus
    waived: boolean
  } & ClassChargeFields,
  rateUsdCents: number | null,
): PaymentDraftClassLine {
  const amountUsdCents = resolveClassChargeUsdCents(input.chargeUsdCents, rateUsdCents)
  return {
    classId: input.classId,
    scheduledFor: input.scheduledFor,
    whenLabel: input.whenLabel,
    durationMinutes: input.durationMinutes,
    title: input.title,
    status: input.status,
    role: roleForStatus(input.status),
    waived: input.waived,
    ...(hasCustomCharge(input.chargeUsdCents) ? { chargeUsdCents: input.chargeUsdCents } : {}),
    ...(input.demo === true ? { demo: true } : {}),
    amountUsdCents,
    isGift: isGiftCharge(input.chargeUsdCents),
  }
}

function buildAmountLines(charged: ReadonlyArray<PaymentDraftClassLine>): PaymentDraftAmountLine[] {
  const lines: PaymentDraftAmountLine[] = []

  // Full-price classes (no override) group by duration.
  const fullPrice = charged.filter((row) => !hasCustomCharge(row.chargeUsdCents))
  const byDuration = new Map<number, PaymentDraftClassLine[]>()
  for (const row of fullPrice) {
    const bucket = byDuration.get(row.durationMinutes) ?? []
    bucket.push(row)
    byDuration.set(row.durationMinutes, bucket)
  }
  for (const durationMinutes of [...byDuration.keys()].sort((a, b) => a - b)) {
    const rows = byDuration.get(durationMinutes) ?? []
    const classCount = rows.length
    const rateUsdCents = rows[0]?.amountUsdCents ?? null
    const amountUsdCents =
      rateUsdCents === null ? null : rateUsdCents * classCount
    const rateLabel = rateUsdCents === null ? '—' : `$${formatUsdCents(rateUsdCents)}`
    const amountLabel = amountUsdCents === null ? '—' : `$${formatUsdCents(amountUsdCents)}`
    lines.push({
      durationMinutes,
      classCount,
      amountUsdCents,
      rateUsdCents,
      dateLabels: rows.map((row) => row.whenLabel),
      label: `${classCount} × ${durationMinutes} min · ${rateLabel} = ${amountLabel}`,
    })
  }

  // Gifts and custom prices each get their own line, in schedule order.
  const specials = charged
    .filter((row) => hasCustomCharge(row.chargeUsdCents))
    .slice()
    .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())
  for (const row of specials) {
    const amountUsdCents = row.amountUsdCents
    const rateUsdCents = amountUsdCents
    if (row.isGift) {
      lines.push({
        durationMinutes: row.durationMinutes,
        classCount: 1,
        amountUsdCents: 0,
        rateUsdCents: 0,
        title: 'Gift',
        dateLabels: [row.whenLabel],
        label: `Gift · ${row.whenLabel} · $0.00`,
      })
    } else {
      const amountLabel = amountUsdCents === null ? '—' : `$${formatUsdCents(amountUsdCents)}`
      lines.push({
        durationMinutes: row.durationMinutes,
        classCount: 1,
        amountUsdCents,
        rateUsdCents,
        dateLabels: [row.whenLabel],
        label: `${row.whenLabel} · ${row.durationMinutes} min · ${amountLabel}`,
      })
    }
  }

  return lines
}

function sumAmountLines(lines: ReadonlyArray<PaymentDraftAmountLine>): number | null {
  let total = 0
  for (const line of lines) {
    if (line.amountUsdCents === null) return null
    total += line.amountUsdCents
  }
  return total
}

function buildMonthBlock(
  monthKey: string,
  classes: PaymentDraftClassLine[],
): PaymentDraftMonthBlock {
  const charged = classes.filter((row) => !row.waived)
  const chargedClassCount = charged.length
  const amountLines = buildAmountLines(charged)
  return {
    monthKey,
    monthLabel: formatBillingMonthLabel(monthKey),
    amountLines,
    classes,
    chargedClassCount,
    amountUsdCents: sumAmountLines(amountLines),
  }
}

/** Legacy catch-up drafts only: completed uncovered classes, no settlement cutoff. */
function collectCatchUpBlocks(input: {
  timeZone: string
  classes: ReadonlyArray<
    Pick<StudentClassSession, 'id' | 'title' | 'scheduledFor' | 'durationMin' | 'status' | 'chargeUsdCents' | 'demo'>
  >
  waived: ReadonlySet<string>
  rateUsdCents: number | null
  covered: ReadonlySet<string>
}): PaymentDraftMonthBlock[] {
  const groups = buildCatchUpList({
    onParentInvoices: true,
    timeZone: input.timeZone,
    paidThroughMonth: null,
    settledMonths: [],
    classes: input.classes,
    coveredClassIds: input.covered,
  })

  return groups.map((group) => {
    const classes: PaymentDraftClassLine[] = group.classes.map((row) => {
      const session = input.classes.find((c) => c.id === row.classId)
      const status = (session?.status ?? 'completed') as StudentClassStatus
      return toClassLine(
        {
          classId: row.classId,
          scheduledFor: row.scheduledFor,
          whenLabel: row.whenLabel,
          durationMinutes: row.durationMinutes,
          title: row.title,
          status,
          waived: input.waived.has(row.classId),
          chargeUsdCents: session?.chargeUsdCents,
          demo: session?.demo,
        },
        input.rateUsdCents,
      )
    })
    return buildMonthBlock(group.monthKey, classes)
  })
}

function asCoveredSet(
  covered: ReadonlySet<string> | ReadonlyArray<string> | null | undefined,
): Set<string> {
  if (covered instanceof Set) return covered
  if (!Array.isArray(covered)) return new Set()
  return new Set(covered.filter((id) => typeof id === 'string' && id.trim()))
}

function collectMonthClasses(input: {
  monthKey: string
  timeZone: string
  classes: ReadonlyArray<
    Pick<StudentClassSession, 'id' | 'title' | 'scheduledFor' | 'durationMin' | 'status' | 'chargeUsdCents' | 'demo'>
  >
  waived: ReadonlySet<string>
  covered: ReadonlySet<string>
  rateUsdCents: number | null
}): PaymentDraftClassLine[] {
  const lines: PaymentDraftClassLine[] = []
  for (const session of input.classes) {
    if (!MONTH_DRAFT_STATUSES.has(session.status)) continue
    if (input.covered.has(session.id)) continue
    const monthKey = classBillingMonthKey(session.scheduledFor, input.timeZone)
    if (monthKey !== input.monthKey) continue
    lines.push(
      toClassLine(
        {
          classId: session.id,
          scheduledFor: session.scheduledFor,
          whenLabel: formatClassWhenLabel(session.scheduledFor, input.timeZone),
          durationMinutes: Math.max(0, Math.floor(session.durationMin) || 0),
          title: session.title?.trim() || '',
          status: session.status,
          waived: input.waived.has(session.id),
          chargeUsdCents: session.chargeUsdCents,
          demo: session.demo,
        },
        input.rateUsdCents,
      ),
    )
  }
  return lines.sort(
    (a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime(),
  )
}

/**
 * Live draft contents from the calendar + stored waive list.
 * School students and invalid drafts return null.
 * Classes already on a sent/paid invoice are skipped.
 */
export function buildPaymentDraftView(input: {
  onParentInvoices: boolean
  draft: StudentPaymentDraftView | StudentPaymentDraft | null | undefined
  rateUsdCents: number | null
  timeZone: string | null | undefined
  classes: ReadonlyArray<
    Pick<StudentClassSession, 'id' | 'title' | 'scheduledFor' | 'durationMin' | 'status' | 'chargeUsdCents' | 'demo'>
  >
  coveredClassIds?: ReadonlySet<string> | ReadonlyArray<string>
}): PaymentDraftBuiltView | null {
  if (!input.onParentInvoices) return null
  const draft = asDraftView(input.draft)
  if (!draft) return null

  const zone = resolveZone(input.timeZone)
  const waived = new Set(draft.waivedClassIds)
  const covered = asCoveredSet(input.coveredClassIds)
  const rateUsdCents =
    typeof input.rateUsdCents === 'number' && Number.isInteger(input.rateUsdCents) && input.rateUsdCents >= 0
      ? input.rateUsdCents
      : null

  const months =
    draft.kind === 'catch_up'
      ? collectCatchUpBlocks({
          timeZone: zone,
          classes: input.classes,
          waived,
          rateUsdCents,
          covered,
        })
      : (() => {
          const classes = collectMonthClasses({
            monthKey: draft.monthKey!,
            timeZone: zone,
            classes: input.classes,
            waived,
            covered,
            rateUsdCents,
          })
          return classes.length > 0 ? [buildMonthBlock(draft.monthKey!, classes)] : []
        })()

  const chargedClassCount = months.reduce((sum, block) => sum + block.chargedClassCount, 0)
  const monthTotals = months.map((block) => block.amountUsdCents)
  const totalUsdCents = monthTotals.some((value) => value === null)
    ? null
    : monthTotals.reduce<number>((sum, value) => sum + (value ?? 0), 0)
  const totalUsdLabel =
    totalUsdCents === null
      ? chargedClassCount === 0
        ? '$0.00'
        : 'Set a rate'
      : `$${formatUsdCents(totalUsdCents)}`

  return {
    kind: draft.kind,
    monthKey: draft.monthKey,
    title:
      draft.kind === 'catch_up'
        ? formatBillingPeriodLabel(months.map((block) => block.monthKey))
        : formatBillingMonthLabel(draft.monthKey!),
    months,
    chargedClassCount,
    totalUsdCents,
    totalUsdLabel,
    waivedClassIds: draft.waivedClassIds,
    updatedAt: draft.updatedAt,
  }
}

/** Classes that would appear on a new draft before any waivers. Empty → do not save. */
export function listPaymentDraftCandidateClassIds(input: {
  kind: StudentPaymentDraftKind
  monthKey?: string | null
  onParentInvoices: boolean
  timeZone: string | null | undefined
  classes: ReadonlyArray<
    Pick<StudentClassSession, 'id' | 'title' | 'scheduledFor' | 'durationMin' | 'status' | 'chargeUsdCents' | 'demo'>
  >
  coveredClassIds?: ReadonlySet<string> | ReadonlyArray<string>
}): string[] {
  const monthKey = input.kind === 'month' ? normalizeBillingMonth(input.monthKey) : null
  if (input.kind === 'month' && !monthKey) return []
  const built = buildPaymentDraftView({
    onParentInvoices: input.onParentInvoices,
    draft: {
      kind: input.kind,
      monthKey,
      waivedClassIds: [],
      updatedAt: new Date(0).toISOString(),
    },
    rateUsdCents: null,
    timeZone: input.timeZone,
    classes: input.classes,
    coveredClassIds: input.coveredClassIds,
  })
  if (!built) return []
  return built.months.flatMap((month) => month.classes.map((row) => row.classId))
}

export function paymentDraftForSave(view: StudentPaymentDraftView): StudentPaymentDraft {
  const draft: StudentPaymentDraft = {
    kind: view.kind,
    waivedClassIds: uniqueSortedIds(view.waivedClassIds),
    updatedAt: view.updatedAt,
  }
  if (view.kind === 'month' && view.monthKey) draft.monthKey = view.monthKey
  return draft
}

export function withClassWaived(
  draft: StudentPaymentDraftView,
  classId: string,
  waived: boolean,
): StudentPaymentDraftView {
  const id = classId.trim()
  if (!id) return draft
  const set = new Set(draft.waivedClassIds)
  if (waived) set.add(id)
  else set.delete(id)
  return {
    ...draft,
    waivedClassIds: [...set].sort(),
    updatedAt: new Date().toISOString(),
  }
}
