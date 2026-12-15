import { describe, expect, it } from 'vitest'
import { shouldYieldPdfTextSelectPointer } from './pdf-text-select-pointer-hole'

describe('shouldYieldPdfTextSelectPointer', () => {
  const base = {
    draggingTextSelection: false,
    wordDragActive: false,
    overSelectionChrome: false,
    annotationHit: false,
  }

  it('keeps capture when nothing special is under the pointer', () => {
    expect(shouldYieldPdfTextSelectPointer(base)).toBe(false)
  })

  it('yields over selection chrome', () => {
    expect(shouldYieldPdfTextSelectPointer({ ...base, overSelectionChrome: true })).toBe(true)
  })

  it('yields over an annotation', () => {
    expect(shouldYieldPdfTextSelectPointer({ ...base, annotationHit: true })).toBe(true)
  })

  it('yields when both chrome and annotation are under the pointer', () => {
    expect(
      shouldYieldPdfTextSelectPointer({
        ...base,
        overSelectionChrome: true,
        annotationHit: true,
      }),
    ).toBe(true)
  })

  it('does not yield while dragging a PDF text selection', () => {
    expect(
      shouldYieldPdfTextSelectPointer({
        ...base,
        draggingTextSelection: true,
        annotationHit: true,
        overSelectionChrome: true,
      }),
    ).toBe(false)
  })

  it('does not yield while a word-pill drag is active', () => {
    expect(
      shouldYieldPdfTextSelectPointer({
        ...base,
        wordDragActive: true,
        annotationHit: true,
      }),
    ).toBe(false)
  })
})
