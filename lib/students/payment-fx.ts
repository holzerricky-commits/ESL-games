/**
 * FX helpers for parent invoices.
 * Source: @fawazahmed0/currency-api (same family Tuto uses). RMB and CNY are the same.
 */

/** Currencies we can price against USD via the public API. */
export const FX_PAY_CURRENCY_CODES = ['RMB', 'USD', 'EUR', 'GBP', 'HKD'] as const

export type FxPayCurrencyCode = (typeof FX_PAY_CURRENCY_CODES)[number]

/** API code for a pay currency (RMB → cny). */
export function fxApiCurrencyCode(payCurrency: string): string {
  const code = payCurrency.trim().toUpperCase()
  if (code === 'RMB' || code === 'CNY') return 'cny'
  return code.toLowerCase()
}

/** Round FX to 6 decimal places — the printed rate on the invoice. */
export function normalizeFxRate(rate: number): number | null {
  if (!Number.isFinite(rate) || rate <= 0) return null
  return Math.round(rate * 1_000_000) / 1_000_000
}

/**
 * Pay-currency minor units from USD cents and a printed rate.
 * Identity: rate × (usdCents / 100) dollars → pay major, then × 100 → minor,
 * which is Math.round(usdCents × rate).
 */
export function payMinorFromUsdCents(usdCents: number, fxRate: number): number | null {
  if (!Number.isInteger(usdCents) || usdCents < 0) return null
  const rate = normalizeFxRate(fxRate)
  if (rate === null) return null
  return Math.round(usdCents * rate)
}

/** Two-decimal label for pay-currency minor units (fen, cents, …). */
export function formatPayMinor(minor: number): string {
  const negative = minor < 0
  const abs = Math.abs(Math.trunc(minor))
  const major = Math.floor(abs / 100)
  const rem = abs % 100
  return `${negative ? '-' : ''}${major}.${String(rem).padStart(2, '0')}`
}

export type FxQuote = {
  /** Normalized 6-decimal rate. */
  rate: number
  /** YYYY-MM-DD from the FX payload (UTC). */
  rateDate: string
  /** API currency code used (e.g. cny). */
  apiCode: string
}

const FX_URLS = (dateKey: string, apiCode: string) => [
  `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${dateKey}/v1/currencies/usd.json`,
  `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json`,
  `https://${dateKey}.currency-api.pages.dev/v1/currencies/usd.json`,
  `https://latest.currency-api.pages.dev/v1/currencies/usd.json`,
]

function utcDateKey(now: Date = new Date()): string {
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  const d = String(now.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseFxPayload(payload: unknown, apiCode: string): FxQuote | null {
  if (!payload || typeof payload !== 'object') return null
  const row = payload as { date?: unknown; usd?: unknown }
  const dateRaw = typeof row.date === 'string' ? row.date.trim() : ''
  const rateDate = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null
  if (!rateDate) return null
  const usd = row.usd
  if (!usd || typeof usd !== 'object') return null
  const rawRate = (usd as Record<string, unknown>)[apiCode]
  const asNumber = typeof rawRate === 'number' ? rawRate : Number(rawRate)
  const rate = normalizeFxRate(asNumber)
  if (rate === null) return null
  return { rate, rateDate, apiCode }
}

/**
 * Fetch USD → pay currency. RMB uses CNY.
 * Tries jsDelivr then pages.dev. Returns null when every attempt fails.
 */
export async function fetchUsdPayFxQuote(
  payCurrency: string,
  options?: { now?: Date; fetchImpl?: typeof fetch },
): Promise<FxQuote | null> {
  const apiCode = fxApiCurrencyCode(payCurrency)
  if (apiCode === 'usd') {
    const rateDate = utcDateKey(options?.now)
    return { rate: 1, rateDate, apiCode: 'usd' }
  }

  const fetchImpl = options?.fetchImpl ?? fetch
  const dateKey = utcDateKey(options?.now)
  const urls = FX_URLS(dateKey, apiCode)

  for (const url of urls) {
    try {
      const res = await fetchImpl(url, { cache: 'no-store' })
      if (!res.ok) continue
      const payload = (await res.json()) as unknown
      const quote = parseFxPayload(payload, apiCode)
      if (quote) return quote
    } catch {
      // try next mirror
    }
  }
  return null
}
