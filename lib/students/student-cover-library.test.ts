import { describe, expect, it } from 'vitest'
import {
  NATURE_COVER_CATALOG,
  STUDENT_COVER_STYLES,
  buildCoverPresetFromSeed,
  buildQuoteCoverFromSeed,
  buildStudentCoverLibraryGrid,
  coverLibraryItemsEqual,
  coverPresetBackgroundStyle,
  coverPresetCssGradient,
} from '@/lib/students/student-cover-library'

describe('student-cover-library', () => {
  it('exposes distinct medium tabs', () => {
    expect(STUDENT_COVER_STYLES).toEqual(['nature', 'shapes', 'patterns', 'quotes', 'soft'])
  })

  it('nature catalog has curated photo urls', () => {
    expect(NATURE_COVER_CATALOG.length).toBeGreaterThanOrEqual(20)
    for (const photo of NATURE_COVER_CATALOG) {
      expect(photo.kind).toBe('photo')
      expect(photo.style).toBe('nature')
      expect(photo.imageUrl).toContain('images.unsplash.com/photo-')
      expect(photo.thumbUrl).toContain('images.unsplash.com/photo-')
    }
  })

  it('buildCoverPresetFromSeed is deterministic per procedural style', () => {
    const a = buildCoverPresetFromSeed('shapes', 'demo-seed')
    const b = buildCoverPresetFromSeed('shapes', 'demo-seed')
    const soft = buildCoverPresetFromSeed('soft', 'demo-seed')
    const patterned = buildCoverPresetFromSeed('patterns', 'demo-seed')
    expect(a).toEqual(b)
    expect(a.kind).toBe('procedural')
    expect(a.pattern).toBeTruthy()
    expect(soft.pattern).toBeUndefined()
    expect(patterned.pattern).toBeTruthy()
    expect(coverLibraryItemsEqual(a, b)).toBe(true)
    expect(coverLibraryItemsEqual(a, soft)).toBe(false)
  })

  it('buildQuoteCoverFromSeed returns quote items', () => {
    const quote = buildQuoteCoverFromSeed('seed-1')
    expect(quote.kind).toBe('quote')
    expect(quote.style).toBe('quotes')
    expect(quote.text.length).toBeGreaterThan(0)
    expect(quote.stops.length).toBeGreaterThanOrEqual(2)
  })

  it('buildStudentCoverLibraryGrid returns style-specific items and shuffle changes them', () => {
    const nature = buildStudentCoverLibraryGrid({ style: 'nature', count: 12, shuffleKey: 0 })
    const natureShuffled = buildStudentCoverLibraryGrid({ style: 'nature', count: 12, shuffleKey: 1 })
    expect(nature).toHaveLength(12)
    expect(nature.every((item) => item.kind === 'photo')).toBe(true)
    expect(nature.map((i) => i.id).join('|')).not.toBe(natureShuffled.map((i) => i.id).join('|'))

    const shapes = buildStudentCoverLibraryGrid({ style: 'shapes', count: 12, shuffleKey: 0 })
    expect(shapes.every((item) => item.kind === 'procedural' && item.style === 'shapes')).toBe(true)

    const quotes = buildStudentCoverLibraryGrid({ style: 'quotes', count: 12, shuffleKey: 0 })
    expect(quotes.every((item) => item.kind === 'quote')).toBe(true)
  })

  it('coverPresetCssGradient works for procedural soft washes', () => {
    const soft = buildCoverPresetFromSeed('soft', 'wash')
    const css = coverPresetCssGradient(soft)
    expect(css).toContain('linear-gradient(')
    expect(coverPresetBackgroundStyle(soft).backgroundImage).toBe(css)
  })
})
