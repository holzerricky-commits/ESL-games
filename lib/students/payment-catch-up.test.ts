import { describe, expect, it } from 'vitest'
import {
  buildCatchUpList,
  classBillingMonthKey,
  formatBillingPeriodLabel,
} from '@/lib/students/payment-catch-up'
import type { StudentClassSession } from '@/lib/types'

function session(
  id: string,
  scheduledFor: string,
  status: StudentClassSession['status'] = 'completed',
  durationMin = 25,
): StudentClassSession {
  return {
    id,
    title: id,
    scheduledFor,
    durationMin,
    status,
    createdAt: scheduledFor,
    updatedAt: scheduledFor,
  }
}

describe('classBillingMonthKey', () => {
  it('uses the student timezone, not UTC', () => {
    expect(classBillingMonthKey('2026-11-30T16:00:00.000Z', 'Asia/Shanghai')).toBe('2026-12')
    expect(classBillingMonthKey('2026-11-30T16:00:00.000Z', 'America/New_York')).toBe('2026-11')
  })
})

describe('formatBillingPeriodLabel', () => {
  it('formats one month, a same-year span, and a cross-year span', () => {
    expect(formatBillingPeriodLabel(['2026-12'])).toBe('December 2026')
    expect(formatBillingPeriodLabel(['2026-11', '2026-12'])).toBe('Nov–Dec 2026')
    expect(formatBillingPeriodLabel(['2026-11', '2027-01'])).toBe('Nov 2026–Jan 2027')
  })

  it('falls back when there are no month keys', () => {
    expect(formatBillingPeriodLabel([])).toBe('Past months')
  })
})

describe('buildCatchUpList', () => {
  const classes = [
    session('nov-a', '2026-11-10T10:00:00.000Z'),
    session('nov-b', '2026-11-17T10:00:00.000Z'),
    session('dec-a', '2026-12-01T10:00:00.000Z'),
    session('dec-planned', '2026-12-08T10:00:00.000Z', 'planned'),
  ]

  it('groups completed uncovered classes by month with no settlement cutoff', () => {
    const list = buildCatchUpList({
      onParentInvoices: true,
      timeZone: 'UTC',
      classes,
      coveredClassIds: ['nov-a'],
    })
    expect(list.map((row) => row.monthKey)).toEqual(['2026-11', '2026-12'])
    expect(list[0]?.classes.map((row) => row.classId)).toEqual(['nov-b'])
    expect(list[1]?.classes.map((row) => row.classId)).toEqual(['dec-a'])
  })

  it('returns nothing for a school student', () => {
    expect(
      buildCatchUpList({
        onParentInvoices: false,
        timeZone: 'UTC',
        classes,
      }),
    ).toEqual([])
  })
})
