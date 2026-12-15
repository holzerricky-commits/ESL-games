import { describe, expect, it } from 'vitest'
import {
  paidAtFromDateText,
  parsePaidAmountMinor,
} from '@/lib/students/payment-invoice-actions-client'

describe('parsePaidAmountMinor', () => {
  it('parses major units to whole fen/cents', () => {
    expect(parsePaidAmountMinor('252.00')).toBe(25_200)
    expect(parsePaidAmountMinor(' 10.5 ')).toBe(1050)
    expect(parsePaidAmountMinor('0')).toBe(0)
  })

  it('rejects invalid amounts (empty becomes 0, same as student Payments)', () => {
    expect(parsePaidAmountMinor('')).toBe(0)
    expect(parsePaidAmountMinor('abc')).toBeNull()
    expect(parsePaidAmountMinor('-1')).toBeNull()
  })
})

describe('paidAtFromDateText', () => {
  it('uses noon UTC for a date key', () => {
    expect(paidAtFromDateText('2026-12-06')).toBe('2026-12-06T12:00:00.000Z')
  })

  it('falls back to now when empty', () => {
    const before = Date.now()
    const iso = paidAtFromDateText('  ')
    const after = Date.now()
    const ms = Date.parse(iso)
    expect(ms).toBeGreaterThanOrEqual(before)
    expect(ms).toBeLessThanOrEqual(after)
  })
})
