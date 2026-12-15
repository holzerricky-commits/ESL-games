import { formatInTimeZone } from 'date-fns-tz'
import {
  DEFAULT_STUDENT_TIME_ZONE,
  isValidIanaTimeZone,
  wallClockInZone,
} from '@/lib/schedule/zoned-time'
import { normalizeBillingMonth } from '@/lib/students/payment-agreement'
import type { StudentClassSession } from '@/lib/types'

export type CatchUpClassLine = {
  classId: string
  scheduledFor: string
  /** Date + time in the student timezone, e.g. "Nov 12 · 6:00 PM". */
  whenLabel: string
  durationMinutes: number
  title: string
}

export type CatchUpMonthGroup = {
  /** YYYY-MM */
  monthKey: string
  /** e.g. "November 2026" */
  monthLabel: string
  classes: CatchUpClassLine[]
}

function resolveZone(timeZone: string | null | undefined): string {
  const raw = typeof timeZone === 'string' ? timeZone.trim() : ''
  if (raw && isValidIanaTimeZone(raw)) return raw
  return DEFAULT_STUDENT_TIME_ZONE
}

/** Calendar month of a class in the student’s timezone. */
export function classBillingMonthKey(
  scheduledFor: string,
  timeZone: string | null | undefined,
): string | null {
  const wall = wallClockInZone(scheduledFor, resolveZone(timeZone))
  if (!wall) return null
  return wall.dateKey.slice(0, 7)
}

export function formatBillingMonthLabel(monthKey: string): string {
  const month = normalizeBillingMonth(monthKey)
  if (!month) return monthKey
  const year = Number(month.slice(0, 4))
  const monthIndex = Number(month.slice(5, 7)) - 1
  return new Date(year, monthIndex, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })
}

function shortBillingMonthLabel(monthKey: string): string {
  const month = normalizeBillingMonth(monthKey)
  if (!month) return monthKey
  const year = Number(month.slice(0, 4))
  const monthIndex = Number(month.slice(5, 7)) - 1
  return new Date(year, monthIndex, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Period title for a past-months draft or invoice.
 * One month → "December 2026". Same year span → "Nov–Dec 2026".
 * Across years → "Nov 2026–Jan 2027". Empty → "Past months".
 */
export function formatBillingPeriodLabel(monthKeys: ReadonlyArray<string>): string {
  const months = [
    ...new Set(
      monthKeys
        .map((key) => normalizeBillingMonth(key))
        .filter((key): key is string => Boolean(key)),
    ),
  ].sort()
  if (months.length === 0) return 'Past months'
  if (months.length === 1) return formatBillingMonthLabel(months[0]!)

  const first = months[0]!
  const last = months[months.length - 1]!
  const firstYear = first.slice(0, 4)
  const lastYear = last.slice(0, 4)
  if (firstYear === lastYear) {
    const firstShort = shortBillingMonthLabel(first).replace(` ${firstYear}`, '')
    const lastShort = shortBillingMonthLabel(last).replace(` ${lastYear}`, '')
    return `${firstShort}–${lastShort} ${firstYear}`
  }
  return `${shortBillingMonthLabel(first)}–${shortBillingMonthLabel(last)}`
}

function formatClassWhenLabel(scheduledFor: string, timeZone: string): string {
  try {
    return formatInTimeZone(new Date(scheduledFor), timeZone, 'MMM d · h:mm a')
  } catch {
    return scheduledFor
  }
}

/**
 * Legacy helper for reading old catch_up drafts only.
 * Groups completed uncovered classes by month — no settlement cutoff.
 */
export function buildCatchUpList(input: {
  onParentInvoices: boolean
  timeZone: string | null | undefined
  paidThroughMonth?: string | null
  settledMonths?: string[]
  classes: ReadonlyArray<
    Pick<StudentClassSession, 'id' | 'title' | 'scheduledFor' | 'durationMin' | 'status'>
  >
  coveredClassIds?: ReadonlySet<string> | ReadonlyArray<string>
}): CatchUpMonthGroup[] {
  if (!input.onParentInvoices) return []

  const zone = resolveZone(input.timeZone)
  const covered =
    input.coveredClassIds instanceof Set
      ? input.coveredClassIds
      : new Set(
          Array.isArray(input.coveredClassIds)
            ? input.coveredClassIds.filter((id) => typeof id === 'string' && id.trim())
            : [],
        )

  const byMonth = new Map<string, CatchUpClassLine[]>()

  for (const session of input.classes) {
    if (session.status !== 'completed') continue
    if (covered.has(session.id)) continue
    const monthKey = classBillingMonthKey(session.scheduledFor, zone)
    if (!monthKey) continue

    const line: CatchUpClassLine = {
      classId: session.id,
      scheduledFor: session.scheduledFor,
      whenLabel: formatClassWhenLabel(session.scheduledFor, zone),
      durationMinutes: Math.max(0, Math.floor(session.durationMin) || 0),
      title: session.title?.trim() || '',
    }
    const bucket = byMonth.get(monthKey)
    if (bucket) bucket.push(line)
    else byMonth.set(monthKey, [line])
  }

  const months = [...byMonth.keys()].sort()
  return months.map((monthKey) => {
    const classes = (byMonth.get(monthKey) ?? []).sort(
      (a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime(),
    )
    return {
      monthKey,
      monthLabel: formatBillingMonthLabel(monthKey),
      classes,
    }
  })
}
