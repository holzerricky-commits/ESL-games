import { describe, expect, it } from 'vitest'
import {
  isTranslationChipText,
  restoreTranslationChipFill,
  TRANSLATION_CHIP_CURSOR_NUDGE_X_PX,
  TRANSLATION_CHIP_FILL,
  TRANSLATION_CHIP_FILLS,
  TRANSLATION_CHIP_FONT_ID,
  TRANSLATION_CHIP_LOOKS,
  TRANSLATION_CHIP_PAD_X_PX,
  TRANSLATION_CHIP_PAD_Y_PX,
  TRANSLATION_CHIP_SIZES,
  TRANSLATION_CHIP_TEXT,
  translationChipFontSizeNorm,
  translationChipHeightPx,
  translationChipInkWidthPx,
  translationChipLayoutFontPx,
  translationChipLookById,
  translationChipLookForFill,
  translationChipOuterHeightPx,
  translationChipPlacementNorm,
  translationChipPreviewStyle,
  translationChipSurfaceMetrics,
} from './place-translation-chip'

describe('place-translation-chip', () => {
  it('size presets are a fixed fraction of the page, independent of screen height', () => {
    expect(translationChipFontSizeNorm()).toBe(0.024)
    expect(translationChipFontSizeNorm('small')).toBe(0.018)
    expect(translationChipFontSizeNorm('large')).toBe(0.032)
    const norms = TRANSLATION_CHIP_SIZES.map((s) => s.fontSizeNorm)
    expect([...norms].sort((a, b) => a - b)).toEqual(norms)
  })

  it('layout font px follows the on-page annotation rule (round, floor 10, no clamp)', () => {
    expect(translationChipLayoutFontPx(0.024, 800)).toBe(19)
    expect(translationChipLayoutFontPx(0.024, 4000)).toBe(96)
    expect(translationChipLayoutFontPx(0.001, 800)).toBe(10)
    expect(translationChipLayoutFontPx(0.024, 0)).toBe(Math.round(0.024 * 600))
  })

  it('surface metrics relate screen box to layout box', () => {
    expect(translationChipSurfaceMetrics(400, 800)).toEqual({ scale: 0.5, layoutHeightPx: 800 })
    expect(translationChipSurfaceMetrics(1600, 800)).toEqual({ scale: 2, layoutHeightPx: 800 })
    expect(translationChipSurfaceMetrics(700, 0)).toEqual({ scale: 1, layoutHeightPx: 700 })
    expect(translationChipSurfaceMetrics(0, 0)).toEqual({ scale: 1, layoutHeightPx: 600 })
  })

  it('ghost at surface scale equals the committed chip drawn inside the scaled surface', () => {
    const scale = 0.6
    const layoutHeight = 900
    const fontPx = translationChipLayoutFontPx(translationChipFontSizeNorm(), layoutHeight)
    const ghost = translationChipPreviewStyle(fontPx, { scale })
    const committed = translationChipPreviewStyle(fontPx)
    // The committed chip is laid out at scale 1 and the surface applies `scale` visually.
    expect(ghost.fontSize).toBeCloseTo((committed.fontSize as number) * scale, 5)
    expect(ghost.paddingLeft).toBeCloseTo((committed.paddingLeft as number) * scale, 5)
    expect(ghost.paddingTop).toBeCloseTo((committed.paddingTop as number) * scale, 5)
    expect(ghost.borderRadius).toBeCloseTo((committed.borderRadius as number) * scale, 5)
  })

  it('outer height matches preview line box + vertical pad', () => {
    expect(translationChipOuterHeightPx(20)).toBe(translationChipHeightPx())
    expect(translationChipOuterHeightPx(20)).toBe(Math.ceil(20 * 1.25) + TRANSLATION_CHIP_PAD_Y_PX * 2)
  })

  it('preview style uses the given font size so resize can scale the chip', () => {
    expect(translationChipPreviewStyle(20).fontSize).toBe(20)
    expect(translationChipPreviewStyle(32).fontSize).toBe(32)
    expect(translationChipPreviewStyle(40).lineHeight).toBe(1.25)
    expect(translationChipPreviewStyle(20).fontWeight).toBe(500)
    expect(translationChipPreviewStyle(20).letterSpacing).toBe('-0.025em')
    expect(translationChipPreviewStyle(20).paddingLeft).toBe(TRANSLATION_CHIP_PAD_X_PX)
  })

  it('preview style carries the look colours', () => {
    const dark = translationChipPreviewStyle(20)
    expect(dark.backgroundColor).toBe(TRANSLATION_CHIP_FILL)
    expect(dark.color).toBe(TRANSLATION_CHIP_TEXT)
    const light = translationChipPreviewStyle(20, { look: translationChipLookById('light') })
    expect(light.backgroundColor).toBe('#f4f4f5')
    expect(light.boxShadow).toBeTruthy()
  })

  it('ink width applies tracking-tight so selection does not overhang on the right', () => {
    const measure = (line: string, fs: number) => line.length * fs * 0.5
    const withTracking = translationChipInkWidthPx('你好世界', 20, measure)
    const withoutTracking = measure('你好世界', 20)
    expect(withTracking).toBeLessThan(withoutTracking)
    expect(withTracking).toBeCloseTo(withoutTracking + -0.025 * 20 * 3, 5)
  })

  it('detects chip annotations by filled + ui-sans + any look fill', () => {
    for (const look of TRANSLATION_CHIP_LOOKS) {
      expect(
        isTranslationChipText({
          visualStyle: 'filled',
          fontId: TRANSLATION_CHIP_FONT_ID,
          fillColor: look.fill,
        }),
      ).toBe(true)
    }
    expect(
      isTranslationChipText({
        visualStyle: 'filled',
        fontId: 'sweetkiss-light',
        fillColor: TRANSLATION_CHIP_FILL,
      }),
    ).toBe(false)
    expect(
      isTranslationChipText({
        visualStyle: 'filled',
        fontId: TRANSLATION_CHIP_FONT_ID,
        fillColor: '#123456',
      }),
    ).toBe(false)
  })

  it('look fills are unique and resolvable', () => {
    expect(new Set(TRANSLATION_CHIP_FILLS).size).toBe(TRANSLATION_CHIP_LOOKS.length)
    expect(translationChipLookForFill('#FDE68A')?.id).toBe('highlight')
    expect(translationChipLookForFill('#000000')).toBeUndefined()
    expect(translationChipLookById('nope').id).toBe('dark')
  })

  it('restores charcoal when a chip was remapped to white on a prior load', () => {
    expect(
      restoreTranslationChipFill({
        visualStyle: 'filled',
        fontId: TRANSLATION_CHIP_FONT_ID,
        color: TRANSLATION_CHIP_TEXT,
        fillColor: '#ffffff',
      }),
    ).toBe(TRANSLATION_CHIP_FILL)
    expect(
      restoreTranslationChipFill({
        visualStyle: 'filled',
        fontId: TRANSLATION_CHIP_FONT_ID,
        color: TRANSLATION_CHIP_TEXT,
        fillColor: TRANSLATION_CHIP_FILL,
      }),
    ).toBe(TRANSLATION_CHIP_FILL)
    expect(
      restoreTranslationChipFill({
        visualStyle: 'filled',
        fontId: TRANSLATION_CHIP_FONT_ID,
        color: '#1e293b',
        fillColor: '#ffffff',
      }),
    ).toBeUndefined()
  })

  it('keeps light and highlight chips as saved (dark ink must not trigger the white restore)', () => {
    expect(
      restoreTranslationChipFill({
        visualStyle: 'filled',
        fontId: TRANSLATION_CHIP_FONT_ID,
        color: '#18181b',
        fillColor: '#f4f4f5',
      }),
    ).toBe('#f4f4f5')
    expect(
      restoreTranslationChipFill({
        visualStyle: 'filled',
        fontId: TRANSLATION_CHIP_FONT_ID,
        color: '#1c1917',
        fillColor: '#fde68a',
      }),
    ).toBe('#fde68a')
  })

  it('places chip with cursor nudge and vertical center — no caret inset', () => {
    const chipH = translationChipHeightPx()
    const placed = translationChipPlacementNorm({
      clientX: 100,
      clientY: 200,
      spreadLeftPx: 0,
      spreadTopPx: 0,
      spreadWidthPx: 1000,
      spreadHeightPx: 800,
    })
    expect(placed.x).toBeCloseTo((100 + TRANSLATION_CHIP_CURSOR_NUDGE_X_PX) / 1000, 5)
    expect(placed.y).toBeCloseTo((200 - chipH / 2) / 800, 5)
    expect(placed.yAnchor).toBe('top')
  })

  it('centres on the cursor using the scaled chip height when given', () => {
    const placed = translationChipPlacementNorm({
      clientX: 100,
      clientY: 200,
      spreadLeftPx: 0,
      spreadTopPx: 0,
      spreadWidthPx: 1000,
      spreadHeightPx: 800,
      chipHeightPx: 40,
    })
    expect(placed.y).toBeCloseTo((200 - 20) / 800, 5)
  })
})
