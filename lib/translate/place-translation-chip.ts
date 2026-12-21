/** Visual tokens for grab-and-place Chinese from the translate dock (drag preview + dropped label). */

import type { CSSProperties } from 'react'
import { annotationTextFontFamily } from '@/lib/books/annotation-text-fonts'

/** Default dock / drop size at a typical spread — only used as a measuring fallback. */
export const TRANSLATION_CHIP_FONT_SIZE_PX = 20
export const TRANSLATION_CHIP_FONT_ID = 'ui-sans' as const
/** Matches Tailwind `leading-snug`. */
export const TRANSLATION_CHIP_LINE_HEIGHT = 1.25
/** Matches Tailwind `font-medium` on the preview span. */
export const TRANSLATION_CHIP_FONT_WEIGHT = 500
/** Matches Tailwind `tracking-tight` (−0.025em). */
export const TRANSLATION_CHIP_LETTER_SPACING_EM = -0.025
/** Chinese glyphs are square and dense — a little more air than Latin text. */
export const TRANSLATION_CHIP_PAD_X_PX = 8
export const TRANSLATION_CHIP_PAD_Y_PX = 3
/** Matches Tailwind `rounded-md`. */
export const TRANSLATION_CHIP_RADIUS_PX = 6
/** Same nudge as the floating drag ghost (`left: cursor.x + 3`). */
export const TRANSLATION_CHIP_CURSOR_NUDGE_X_PX = 3

/* ---------- looks (fill + ink) ---------- */

export type TranslationChipLookId = 'dark' | 'light' | 'highlight'

export type TranslationChipLook = {
  id: TranslationChipLookId
  label: string
  description: string
  fill: string
  text: string
  /** Hairline so pale chips stay readable on white book pages. */
  edgeShadow?: string
  /** Soft edge while editing through the filled-text pill path. */
  editShadow: string
}

export const TRANSLATION_CHIP_LOOKS: readonly TranslationChipLook[] = [
  {
    id: 'dark',
    label: 'Dark',
    description: 'Charcoal pill, white text. Stands out on any page.',
    fill: '#2a2a2e',
    text: '#fafafa',
    editShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
  },
  {
    id: 'light',
    label: 'Light',
    description: 'Pale pill with a thin edge. Quieter on the page.',
    fill: '#f4f4f5',
    text: '#18181b',
    edgeShadow: 'inset 0 0 0 1px rgba(24,24,27,0.2)',
    editShadow: 'inset 0 0 0 1px rgba(24,24,27,0.12)',
  },
  {
    id: 'highlight',
    label: 'Highlight',
    description: 'Warm marker yellow. Reads like a highlighted gloss.',
    fill: '#fde68a',
    text: '#1c1917',
    editShadow: 'inset 0 0 0 1px rgba(28,25,23,0.1)',
  },
]

export const DEFAULT_TRANSLATION_CHIP_LOOK_ID: TranslationChipLookId = 'dark'

const DARK_LOOK = TRANSLATION_CHIP_LOOKS[0]!

/** Dark look values, kept as named exports for existing call sites. */
export const TRANSLATION_CHIP_FILL = DARK_LOOK.fill
export const TRANSLATION_CHIP_TEXT = DARK_LOOK.text

export function isTranslationChipLookId(id: unknown): id is TranslationChipLookId {
  return TRANSLATION_CHIP_LOOKS.some((look) => look.id === id)
}

export function translationChipLookById(id: unknown): TranslationChipLook {
  return TRANSLATION_CHIP_LOOKS.find((look) => look.id === id) ?? DARK_LOOK
}

/** Look whose fill matches, or undefined when the fill is not a chip fill. */
export function translationChipLookForFill(fill: unknown): TranslationChipLook | undefined {
  if (typeof fill !== 'string') return undefined
  const norm = fill.trim().toLowerCase()
  return TRANSLATION_CHIP_LOOKS.find((look) => look.fill === norm)
}

/** All fills a translation chip can carry (must survive load unchanged). */
export const TRANSLATION_CHIP_FILLS: readonly string[] = TRANSLATION_CHIP_LOOKS.map((l) => l.fill)

/* ---------- sizes (relative to the page, not the screen) ---------- */

export type TranslationChipSizeId = 'small' | 'medium' | 'large'

export type TranslationChipSize = {
  id: TranslationChipSizeId
  label: string
  description: string
  /** Stored `fontSizeNorm` — fraction of surface height. */
  fontSizeNorm: number
}

export const TRANSLATION_CHIP_SIZES: readonly TranslationChipSize[] = [
  { id: 'small', label: 'Small', description: 'Fits tight gaps and captions.', fontSizeNorm: 0.018 },
  { id: 'medium', label: 'Medium', description: 'Balanced for most pages.', fontSizeNorm: 0.024 },
  { id: 'large', label: 'Large', description: 'Easy to read from across the room.', fontSizeNorm: 0.032 },
]

export const DEFAULT_TRANSLATION_CHIP_SIZE_ID: TranslationChipSizeId = 'medium'

export function isTranslationChipSizeId(id: unknown): id is TranslationChipSizeId {
  return TRANSLATION_CHIP_SIZES.some((size) => size.id === id)
}

export function translationChipSizeById(id: unknown): TranslationChipSize {
  return (
    TRANSLATION_CHIP_SIZES.find((size) => size.id === id) ??
    TRANSLATION_CHIP_SIZES.find((size) => size.id === DEFAULT_TRANSLATION_CHIP_SIZE_ID)!
  )
}

/**
 * Stored font size for a new chip. A fixed fraction of the surface height, so a chip
 * looks the same relative to the page regardless of window size or zoom.
 */
export function translationChipFontSizeNorm(
  sizeId: TranslationChipSizeId = DEFAULT_TRANSLATION_CHIP_SIZE_ID,
): number {
  return translationChipSizeById(sizeId).fontSizeNorm
}

/**
 * Font px in the surface's own (untransformed) layout space — same rule the on-page
 * annotation layer uses (`round(fontSizeNorm * heightPx)`, floor 10).
 */
export function translationChipLayoutFontPx(fontSizeNorm: number, layoutHeightPx: number): number {
  const h = Number.isFinite(layoutHeightPx) && layoutHeightPx > 0 ? layoutHeightPx : 600
  return Math.max(10, Math.round(fontSizeNorm * h))
}

/**
 * Relate a surface's on-screen box to its layout box. Spreads and boards are laid out at
 * a fixed size and then shrunk/grown by CSS transforms (fit scale, focus zoom), so screen
 * height and layout height differ. `scale` converts layout px to screen px.
 */
export function translationChipSurfaceMetrics(
  rectHeightPx: number,
  layoutHeightPx: number,
): { scale: number; layoutHeightPx: number } {
  const rect = Number.isFinite(rectHeightPx) && rectHeightPx > 0 ? rectHeightPx : 0
  const layout = Number.isFinite(layoutHeightPx) && layoutHeightPx > 0 ? layoutHeightPx : 0
  if (rect > 0 && layout > 0) return { scale: rect / layout, layoutHeightPx: layout }
  const fallback = rect > 0 ? rect : layout > 0 ? layout : 600
  return { scale: 1, layoutHeightPx: fallback }
}

/** Read {@link translationChipSurfaceMetrics} from a live element. */
export function translationChipSurfaceMetricsFromElement(
  el: HTMLElement,
): { scale: number; layoutHeightPx: number } {
  return translationChipSurfaceMetrics(el.getBoundingClientRect().height, el.offsetHeight)
}

/**
 * Structure only — size/padding/colour come from {@link translationChipPreviewStyle}
 * so resize (fontSizeNorm) actually scales the on-page chip.
 */
export const TRANSLATION_CHIP_PREVIEW_CLASS =
  'inline-block rounded-md bg-[#2a2a2e] font-medium tracking-tight text-[#fafafa]'

/** Soft edge while editing through the filled-text pill path (not the dock drop shadow). */
export const TRANSLATION_CHIP_EDIT_SHADOW = DARK_LOOK.editShadow

/**
 * Inline style for chip preview / drag ghost — must match selection chrome measure.
 * `scale` multiplies every dimension so the ghost (screen px) equals the committed chip
 * (layout px inside a scaled spread).
 */
export function translationChipPreviewStyle(
  fontSizePx: number = TRANSLATION_CHIP_FONT_SIZE_PX,
  opts?: { scale?: number; look?: TranslationChipLook },
): CSSProperties {
  const fs =
    Number.isFinite(fontSizePx) && fontSizePx > 0 ? fontSizePx : TRANSLATION_CHIP_FONT_SIZE_PX
  const scale = opts?.scale != null && Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 1
  const look = opts?.look ?? DARK_LOOK
  return {
    fontFamily: annotationTextFontFamily(TRANSLATION_CHIP_FONT_ID),
    fontSize: fs * scale,
    lineHeight: TRANSLATION_CHIP_LINE_HEIGHT,
    fontWeight: TRANSLATION_CHIP_FONT_WEIGHT,
    letterSpacing: `${TRANSLATION_CHIP_LETTER_SPACING_EM}em`,
    paddingLeft: TRANSLATION_CHIP_PAD_X_PX * scale,
    paddingRight: TRANSLATION_CHIP_PAD_X_PX * scale,
    paddingTop: TRANSLATION_CHIP_PAD_Y_PX * scale,
    paddingBottom: TRANSLATION_CHIP_PAD_Y_PX * scale,
    borderRadius: TRANSLATION_CHIP_RADIUS_PX * scale,
    backgroundColor: look.fill,
    color: look.text,
    ...(look.edgeShadow ? { boxShadow: look.edgeShadow } : {}),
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

/** Outer chip height in CSS px — font line box + vertical padding (matches the preview span). */
export function translationChipOuterHeightPx(fontSizePx: number): number {
  const fs =
    Number.isFinite(fontSizePx) && fontSizePx > 0 ? fontSizePx : TRANSLATION_CHIP_FONT_SIZE_PX
  return Math.ceil(fs * TRANSLATION_CHIP_LINE_HEIGHT) + TRANSLATION_CHIP_PAD_Y_PX * 2
}

/** Default chip height at the fallback font size. */
export function translationChipHeightPx(): number {
  return translationChipOuterHeightPx(TRANSLATION_CHIP_FONT_SIZE_PX)
}

/**
 * Place the chip so its on-page position matches the floating drag ghost at click time
 * (left edge at cursor+nudge, vertically centered on the cursor). No text-tool caret inset.
 * Pass `chipHeightPx` (screen px) when the chip is not the default height.
 */
export function translationChipPlacementNorm(opts: {
  clientX: number
  clientY: number
  spreadLeftPx: number
  spreadTopPx: number
  spreadWidthPx: number
  spreadHeightPx: number
  chipHeightPx?: number
}): { x: number; y: number; yAnchor: 'top' } {
  const { spreadWidthPx, spreadHeightPx } = opts
  if (!(spreadWidthPx > 0) || !(spreadHeightPx > 0)) {
    return { x: 0, y: 0, yAnchor: 'top' }
  }
  const chipH =
    opts.chipHeightPx != null && Number.isFinite(opts.chipHeightPx) && opts.chipHeightPx > 0
      ? opts.chipHeightPx
      : translationChipHeightPx()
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
  return translationChipLookForFill(cmd.fillColor) != null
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
  const fill = typeof cmd.fillColor === 'string' ? cmd.fillColor.trim().toLowerCase() : ''
  // Any chip look fill is already correct — keep it.
  if (translationChipLookForFill(fill)) return fill
  const ink = typeof cmd.color === 'string' ? cmd.color.trim().toLowerCase() : ''
  // Accept prior light ink (#f4f4f5) and current #fafafa
  if (ink !== TRANSLATION_CHIP_TEXT && ink !== '#f4f4f5') return undefined
  // Default / white after migrateTextFillColor ate the charcoal
  if (fill === '#ffffff' || fill === '') return TRANSLATION_CHIP_FILL
  return undefined
}
