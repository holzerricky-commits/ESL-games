import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearTranslationChipCustomSizeNorm,
  loadTranslationChipCustomSizeNorm,
  loadTranslationChipFontSizeNorm,
  setTranslationChipCustomSizeNorm,
  loadTranslationChipLookId,
  loadTranslationChipSizeId,
  resetTranslationChipPrefsForTests,
  setTranslationChipLookId,
  setTranslationChipSizeId,
} from './translation-chip-prefs'

describe('translation-chip-prefs', () => {
  beforeEach(() => {
    resetTranslationChipPrefsForTests()
  })

  it('defaults to medium + dark', () => {
    expect(loadTranslationChipSizeId()).toBe('medium')
    expect(loadTranslationChipLookId()).toBe('dark')
  })

  it('persists size and look independently', () => {
    setTranslationChipSizeId('large')
    expect(loadTranslationChipSizeId()).toBe('large')
    expect(loadTranslationChipLookId()).toBe('dark')
    setTranslationChipLookId('highlight')
    expect(loadTranslationChipSizeId()).toBe('large')
    expect(loadTranslationChipLookId()).toBe('highlight')
  })

  it('remembers a resized chip size for the next chip', () => {
    expect(loadTranslationChipFontSizeNorm()).toBe(0.024)
    setTranslationChipCustomSizeNorm(0.041)
    expect(loadTranslationChipFontSizeNorm()).toBe(0.041)
    expect(loadTranslationChipCustomSizeNorm()).toBe(0.041)
  })

  it('ignores absurd sizes', () => {
    setTranslationChipCustomSizeNorm(5)
    setTranslationChipCustomSizeNorm(0)
    expect(loadTranslationChipCustomSizeNorm()).toBeNull()
  })

  it('picking a preset or clearing forgets the resized size', () => {
    setTranslationChipCustomSizeNorm(0.041)
    setTranslationChipSizeId('large')
    expect(loadTranslationChipFontSizeNorm()).toBe(0.032)
    setTranslationChipCustomSizeNorm(0.05)
    clearTranslationChipCustomSizeNorm()
    expect(loadTranslationChipFontSizeNorm()).toBe(0.032)
  })
})
