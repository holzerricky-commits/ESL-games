import { describe, expect, it, vi } from 'vitest'
import {
  fetchUsdPayFxQuote,
  formatPayMinor,
  fxApiCurrencyCode,
  normalizeFxRate,
  payMinorFromUsdCents,
} from '@/lib/students/payment-fx'

describe('payment-fx', () => {
  it('maps RMB to cny', () => {
    expect(fxApiCurrencyCode('RMB')).toBe('cny')
    expect(fxApiCurrencyCode('cny')).toBe('cny')
    expect(fxApiCurrencyCode('EUR')).toBe('eur')
  })

  it('rounds the printed rate to 6 decimals', () => {
    expect(normalizeFxRate(7.1234567)).toBe(7.123457)
    expect(normalizeFxRate(0)).toBeNull()
    expect(normalizeFxRate(-1)).toBeNull()
  })

  it('computes fen as Math.round(usdCents × rate)', () => {
    // $70.00 × 7.2 = ¥504.00
    expect(payMinorFromUsdCents(7000, 7.2)).toBe(50_400)
    // Identity with the printed rate stored on the invoice
    const rate = normalizeFxRate(7.123456)!
    const usd = 1750
    expect(payMinorFromUsdCents(usd, rate)).toBe(Math.round(usd * rate))
  })

  it('formats pay minor with two decimals', () => {
    expect(formatPayMinor(50_400)).toBe('504.00')
    expect(formatPayMinor(1)).toBe('0.01')
  })

  it('fetches a quote from the first successful mirror', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes('jsdelivr')) {
        return {
          ok: true,
          json: async () => ({ date: '2026-12-02', usd: { cny: 7.2 } }),
        }
      }
      throw new Error('should not reach')
    })
    const quote = await fetchUsdPayFxQuote('RMB', {
      now: new Date('2026-12-02T12:00:00Z'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(quote).toEqual({ rate: 7.2, rateDate: '2026-12-02', apiCode: 'cny' })
    expect(fetchImpl).toHaveBeenCalled()
  })

  it('returns null when every mirror fails', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline')
    })
    const quote = await fetchUsdPayFxQuote('RMB', {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(quote).toBeNull()
  })

  it('short-circuits USD pay currency to rate 1', async () => {
    const fetchImpl = vi.fn()
    const quote = await fetchUsdPayFxQuote('USD', {
      now: new Date('2026-12-02T12:00:00Z'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(quote).toEqual({ rate: 1, rateDate: '2026-12-02', apiCode: 'usd' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
