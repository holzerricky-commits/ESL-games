/** Visual tokens for grab-and-place Chinese from the translate dock (drag preview + dropped label). */

import type { CSSProperties } from 'react'
import { annotationTextFontFamily } from '@/lib/books/annotation-text-fonts'

export const TRANSLATION_CHIP_FILL = '#2a2a2e'
export const TRANSLATION_CHIP_TEXT = '#fafafa'
/** Default dock / drop size — ~Tailwind `text-xl`. */
export const TRANSLATION_CHIP_FONT_SIZE_PX = 20
export const TRANSLATION_CHIP_FONT_ID = 'ui-sans' as const
/** Matches Tailwind `leading-snug`. */
export const TRANSLATION_CHIP_LINE_HEIGHT = 1.25
/** Matches Tailwind `font-medium` on the preview span. */
export const TRANSLATION_CHIP_FONT_WEIGHT = 500
/** Matches Tailwind `tracking-tight` (−0.025em). */
export const TRANSLATION_CHIP_LETTER_SPACING_EM = -0.025
/** Matches Tailwind `px-1.5` / `py-0.5` at the default font size. */
export const TRANSLATION_CHIP_PAD_X_PX = 6
export const TRANSLATION_CHIP_PAD_Y_PX = 2
/** Same nudge as the floating drag ghost (`left: cursor.x + 3`). */
export const TRANSLATION_CHIP_CURSOR_NUDGE_X_PX = 3

/**
 * Structure only — size/padding come from {@link translationChipPreviewStyle}
 * so resize (fontSizeNorm) actually scales the on-page chip.
 */
export const TRANSLATION_CHIP_PREVIEW_CLASS =
  'inline-block rounded-md bg-[#2a2a2e] font-medium tracking-tight text-[#fafafa]'

/** Soft edge while editing through the filled-text pill path (not the dock drop shadow). */
export const TRANSLATION_CHIP_EDIT_SHADOW = 'inset 0 0 0 1px rgba(255,255,255,0.08)'

/** Inline size for chip preview / drag ghost — must match selection chrome measure. */
export function translationChipPreviewStyle(
  fontSizePx: number = TRANSLATION_CHIP_FONT_SIZE_PX,
): CSSProperties {
  const fs =
    Number.isFinite(fontSizePx) && fontSizePx > 0 ? fontSizePx : TRANSLATION_CHIP_FONT_SIZE_PX
  return {
    fontFamily: annotationTextFontFamily(TRANSLATION_CHIP_FONT_ID),
    fontSize: fs,
    lineHeight: TRANSLATION_CHIP_LINE_HEIGHT,
    fontWeight: TRANSLATION_CHIP_FONT_WEIGHT,
    letterSpacing: `${TRANSLATION_CHIP_LETTER_SPACING_EM}em`,
    paddingLeft: TRANSLATION_CHIP_PAD_X_PX,
    paddingRight: TRANSLATION_CHIP_PAD_X_PX,
    paddingTop: TRANSLATION_CHIP_PAD_Y_PX,
    paddingBottom: TRANSLATION_CHIP_PAD_Y_PX,
  }
}

/**
 * Ink width for one chip line — same weight + tracking as the preview span
 * (not ui-sans’s default 600 measure, which left a gap on the right).
 */
export function translationChipInkWidthPx(
  text: string,
  fontSizePx: number,
  measureLineWidthPx: (line: string, fontSizePx: number, fontWeight: number) => number,
): number {
  const sample = text.length > 0 ? text : ' '
  const fs =
    Number.isFinite(fontSizePx) && fontSizePx > 0 ? fontSizePx : TRANSLATION_CHIP_FONT_SIZE_PX
  const base = measureLineWidthPx(sample, fs, TRANSLATION_CHIP_FONT_WEIGHT)
  if (sample.length <= 1) return base
  return base + TRANSLATION_CHIP_LETTER_SPACING_EM * fs * (sample.length - 1)
}

export function translationChipFontSizeNorm(spreadHeightPx: number): number {
  const h = Number.isFinite(spreadHeightPx) && spreadHeightPx > 0 ? spreadHeightPx : 600
  return Math.max(0.012, TRANSLATION_CHIP_FONT_SIZE_PX / h)
}

/** Outer chip height in CSS px — font line box + vertical padding (matches the preview span). */
export function translationChipOuterHeightPx(fontSizePx: number): number {
  const fs =
    Number.isFinite(fontSizePx) && fontSizePx > 0 ? fontSizePx : TRANSLATION_CHIP_FONT_SIZE_PX
  return Math.ceil(fs * TRANSLATION_CHIP_LINE_HEIGHT) + TRANSLATION_CHIP_PAD_Y_PX * 2
}

/** Default chip height at the dock preview font size. */
export function translationChipHeightPx(): number {
  return translationChipOuterHeightPx(TRANSLATION_CHIP_FONT_SIZE_PX)
}

/**
 * Place the chip so its on-page position matches the floating drag ghost at click time
 * (left edge at cursor+nudge, vertically centered on the cursor). No text-tool caret inset.
 */
export function translationChipPlacementNorm(opts: {
  clientX: number
  clientY: number
  spreadLeftPx: number
  spreadTopPx: number
  spreadWidthPx: number
  spreadHeightPx: number
}): { x: number; y: number; yAnchor: 'top' } {
  const { spreadWidthPx, spreadHeightPx } = opts
  if (!(spreadWidthPx > 0) || !(spreadHeightPx > 0)) {
    return { x: 0, y: 0, yAnchor: 'top' }
  }
  const chipH = translationChipHeightPx()
  const leftPx = opts.clientX + TRANSLATION_CHIP_CURSOR_NUDGE_X_PX - opts.spreadLeftPx
  const topPx = opts.clientY - chipH / 2 - opts.spreadTopPx
  const x = Math.max(0, Math.min(1, leftPx / spreadWidthPx))
  const y = Math.max(0, Math.min(1, topPx / spreadHeightPx))
  return { x, y, yAnchor: 'top' }
}

export function isTranslationChipText(cmd: {
  visualStyle?: string
  fontId?: string
  fillColor?: string
}): boolean {
  if (cmd.visualStyle !== 'filled') return false
  if (cmd.fontId !== TRANSLATION_CHIP_FONT_ID) return false
  const fill = typeof cmd.fillColor === 'string' ? cmd.fillColor.trim().toLowerCase() : ''
  return fill === TRANSLATION_CHIP_FILL
}

/**
 * Chips saved before charcoal was allowlisted were remapped to white on load.
 * Detect that signature and restore the dark fill so they look the same next class.
 */
export function restoreTranslationChipFill(cmd: {
  visualStyle?: string
  fontId?: string
  color?: string
  fillColor?: string
}): string | undefined {
  if (cmd.visualStyle !== 'filled') return undefined
  if (cmd.fontId !== TRANSLATION_CHIP_FONT_ID) return undefined
  const ink = typeof cmd.color === 'string' ? cmd.color.trim().toLowerCase() : ''
  // Accept prior light ink (#f4f4f5) and current #fafafa
  if (ink !== TRANSLATION_CHIP_TEXT && ink !== '#f4f4f5') return undefined
  const fill = typeof cmd.fillColor === 'string' ? cmd.fillColor.trim().toLowerCase() : ''
  if (fill === TRANSLATION_CHIP_FILL) return TRANSLATION_CHIP_FILL
  // Default / white after migrateTextFillColor ate the charcoal
  if (fill === '#ffffff' || fill === '') return TRANSLATION_CHIP_FILL
  return undefined
}
