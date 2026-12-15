import { NextResponse } from 'next/server'
import { exampleSentencesFromVocabPages } from '@/lib/lesson-vault/vocab-page-examples-server'

export const runtime = 'nodejs'

/**
 * POST { bookId, unitId, lessonId, partId, words, startPageHint?, endPageHint? }
 * → { ok, examplesByWord } using Vocabulary-page PDF/OCR text (not AI).
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>
    const bookId = String(body.bookId ?? '').trim()
    const unitId = String(body.unitId ?? '').trim()
    const lessonId = String(body.lessonId ?? '').trim()
    const partId = String(body.partId ?? '').trim()
    const words = Array.isArray(body.words) ? body.words.map((w) => String(w ?? '').trim()).filter(Boolean) : []
    const startPageHint =
      typeof body.startPageHint === 'number' && Number.isFinite(body.startPageHint)
        ? Math.floor(body.startPageHint)
        : undefined
    const endPageHint =
      typeof body.endPageHint === 'number' && Number.isFinite(body.endPageHint)
        ? Math.floor(body.endPageHint)
        : undefined

    if (!bookId || !unitId || !lessonId || !partId) {
      return NextResponse.json(
        { ok: false, error: 'bookId, unitId, lessonId, and partId are required.' },
        { status: 400 },
      )
    }
    if (words.length === 0) {
      return NextResponse.json({ ok: true, examplesByWord: {}, pdfPages: [] })
    }

    const result = await exampleSentencesFromVocabPages({
      bookId,
      unitId,
      lessonId,
      partId,
      words: words.slice(0, 40),
      startPageHint,
      endPageHint,
    })
    return NextResponse.json({
      ok: true,
      examplesByWord: result.examplesByWord,
      pdfPages: result.pdfPages,
    })
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not read vocabulary page text.' }, { status: 500 })
  }
}
