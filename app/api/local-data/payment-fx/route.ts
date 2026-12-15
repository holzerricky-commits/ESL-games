import { NextRequest, NextResponse } from 'next/server'
import { fetchUsdPayFxQuote } from '@/lib/students/payment-fx'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const payCurrency = url.searchParams.get('currency')?.trim() || 'RMB'
    const quote = await fetchUsdPayFxQuote(payCurrency)
    if (!quote) {
      return NextResponse.json(
        { ok: false, error: 'Could not fetch the exchange rate. Try again.' },
        { status: 502 },
      )
    }
    return NextResponse.json({
      ok: true,
      rate: quote.rate,
      rateDate: quote.rateDate,
      apiCode: quote.apiCode,
      payCurrency: payCurrency.toUpperCase(),
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
