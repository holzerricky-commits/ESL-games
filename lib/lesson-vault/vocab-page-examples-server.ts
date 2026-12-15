import 'server-only'

import { PDFDocument } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import { loadBookLibrary } from '@/lib/books/server'
import { pageRangeForIndex } from '@/lib/books/toc-page-range'
import { resolveVocabPartPdfWindow } from '@/lib/books/vocab-context-two-pages'
import { resolveUnitPdfAbsolutePath } from '@/lib/context/resolve-unit-pdf-path'
import { readUnitPagesText } from '@/lib/books/unit-page-text-server'
import { exampleSentencesForWords } from '@/lib/lesson-vault/page-example-sentence'

export type VocabPageExamplesInput = {
  bookId: string
  unitId: string
  lessonId: string
  partId: string
  words: readonly string[]
  startPageHint?: number
  endPageHint?: number
}

/**
 * Pull example sentences for headwords from the Vocabulary part's PDF/OCR page text.
 */
export async function exampleSentencesFromVocabPages(
  input: VocabPageExamplesInput,
): Promise<{ examplesByWord: Record<string, string>; pdfPages: number[] }> {
  const words = input.words.map((w) => w.trim()).filter(Boolean)
  if (words.length === 0) return { examplesByWord: {}, pdfPages: [] }

  const library = await loadBookLibrary()
  const book = library.books.find((b) => b.id === input.bookId)
  const unit = book?.units.find((u) => u.id === input.unitId)
  const lesson = unit?.lessons?.find((l) => l.id === input.lessonId)
  const parts = lesson?.parts ?? []
  const partIndex = parts.findIndex((p) => p.id === input.partId)
  const part = partIndex >= 0 ? parts[partIndex] : null

  const range = part
    ? pageRangeForIndex(parts, partIndex)
    : {
        start: input.startPageHint ?? null,
        end: input.endPageHint ?? null,
      }

  const startHint = range.start ?? input.startPageHint ?? null
  const endHint = range.end ?? input.endPageHint ?? (startHint != null ? startHint + 1 : null)
  if (startHint == null) return { examplesByWord: {}, pdfPages: [] }

  const abs = await resolveUnitPdfAbsolutePath(input.bookId, input.unitId)
  let totalPdfPages: number | null = null
  if (abs) {
    try {
      const src = await PDFDocument.load(await readFile(abs))
      totalPdfPages = src.getPageCount()
    } catch {
      totalPdfPages = null
    }
  }

  const window = resolveVocabPartPdfWindow(startHint, endHint, book, unit, totalPdfPages)
  const pdfPages: number[] = []
  for (let p = window.start; p <= window.end; p++) pdfPages.push(p)

  const pages = await readUnitPagesText(input.bookId, input.unitId, pdfPages)
  if (!pages) return { examplesByWord: {}, pdfPages }

  return {
    examplesByWord: exampleSentencesForWords(
      pages.map((page) => page.text),
      words,
    ),
    pdfPages,
  }
}
