import { describe, expect, it } from 'vitest'
import { nextNumPagesAfterSelectionChange } from './book-reader-selection-num-pages'
import { getUnitReaderBounds, getVisiblePdfPages } from './page-range'
import { normalizePageTurnTarget } from './reader-spread-navigation'
import { shouldApplyInitialReaderSelection } from './resolve-initial-book-reader-selection'
import type { BookRecord, BookUnitRecord } from './types'

const unit: BookUnitRecord = {
  id: 'unit-b',
  title: 'Unit B',
  filePath: 'book-library/reader/unit-b.pdf',
}
const book: BookRecord = { id: 'book', title: 'Reader', units: [unit] }

describe('nextNumPagesAfterSelectionChange', () => {
  it('clears the count when no cache helper is provided', () => {
    expect(nextNumPagesAfterSelectionChange('unit-a')).toBeNull()
  })

  it('clears the count when the next unit has not been opened', () => {
    expect(nextNumPagesAfterSelectionChange('unit-a', () => null)).toBeNull()
    expect(nextNumPagesAfterSelectionChange('unit-a', () => undefined)).toBeNull()
    expect(nextNumPagesAfterSelectionChange('unit-a', () => 0)).toBeNull()
    expect(nextNumPagesAfterSelectionChange('unit-b', (id) => (id === 'unit-a' ? 12 : null))).toBeNull()
  })

  it('restores a positive cached page count for the next unit', () => {
    expect(nextNumPagesAfterSelectionChange('unit-b', (id) => (id === 'unit-b' ? 42 : null))).toBe(42)
  })

  it('clears the count for a blank unit id', () => {
    expect(nextNumPagesAfterSelectionChange(null, () => 12)).toBeNull()
    expect(nextNumPagesAfterSelectionChange('  ', () => 12)).toBeNull()
  })

  it('does not pull a later landing page back when the next file length is unknown', () => {
    const visible = getVisiblePdfPages(unit, null, book)
    const bounds = getUnitReaderBounds(unit, null, book)
    expect(normalizePageTurnTarget({ nextPage: 80, visiblePages: visible, readerBounds: bounds })).toBe(80)

    const staleVisible = getVisiblePdfPages(unit, 12, book)
    const staleBounds = getUnitReaderBounds(unit, 12, book)
    expect(
      normalizePageTurnTarget({ nextPage: 80, visiblePages: staleVisible, readerBounds: staleBounds }),
    ).toBeLessThanOrEqual(12)
  })
})

describe('markSelectionApplied early-return contract', () => {
  it('skips reseed when lastApplied already matches the prefer selection', () => {
    const lastApplied = { bookId: 'book-a', unitId: 'unit-a' }
    expect(shouldApplyInitialReaderSelection(lastApplied, 'book-a', 'unit-a')).toBe(false)
    expect(shouldApplyInitialReaderSelection(lastApplied, 'book-b', 'unit-a')).toBe(true)
  })
})
