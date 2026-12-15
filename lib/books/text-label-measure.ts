import type { TextAnnotationCommand } from '@/lib/books/annotation-command-types'
import {
  annotationTextCssWeight,
  annotationTextFontFamily,
  getAnnotationTextFont,
  type AnnotationTextFontId,
  type AnnotationTextFontWeight,
} from '@/lib/books/annotation-text-fonts'
import {
  getTextMeasureMirror,
  resolveTextLabelFieldLayout,
  textLabelNeedsPageMaxWidth,
  filledPillStackHeightPx,
  filledPillRowMinPx,
} from '@/lib/books/filled-text-layout'
import {
  textLabelStackHeightPx,
} from '@/lib/books/text-label-field-layout'
import {
  FILLED_EDIT_CHROME_INSET_PX,
  FILLED_TEXT_MEASURE_PAD_PX,
  PLAIN_TEXT_MEASURE_PAD_PX,
  textLabelBBoxLeft,
  textLabelLineHeightPx,
  textLabelBlockHeightNorm,
} from '@/lib/books/text-label-layout'
import {
  isTranslationChipText,
  TRANSLATION_CHIP_FONT_ID,
  TRANSLATION_CHIP_FONT_SIZE_PX,
  TRANSLATION_CHIP_FONT_WEIGHT,
  TRANSLATION_CHIP_LETTER_SPACING_EM,
  TRANSLATION_CHIP_LINE_HEIGHT,
  TRANSLATION_CHIP_PAD_X_PX,
  translationChipInkWidthPx,
  translationChipOuterHeightPx,
} from '@/lib/translate/place-translation-chip'

export {
  FILLED_TEXT_MEASURE_PAD_PX,
  FILLED_TEXT_PAD_X_PX,
  PLAIN_TEXT_MEASURE_PAD_PX,
  TEXT_LABEL_LINE_HEIGHT_RATIO,
  TEXT_LABEL_PAD_X_PX,
  TEXT_LABEL_PAD_Y_PX,
} from '@/lib/books/text-label-layout'

/** Minimum content width in pixels for an empty or single-glyph line. */
export const PLAIN_TEXT_MIN_WIDTH_PX = 8

/** Placement chrome for a brand-new empty label (fraction of page width). */
export const TEXT_LABEL_PLACEMENT_MIN_WIDTH_NORM = 0.06

/** Tight chrome minimum width in normalized space when page width is unknown. */
export const TEXT_LABEL_TIGHT_MIN_WIDTH_NORM = 0.002

export type TextLabelBoundsMode = 'placement' | 'tight'

export type TextLabelMeasureInput = Pick<
  TextAnnotationCommand,
  | 'x'
  | 'y'
  | 'yAnchor'
  | 'textAlign'
  | 'text'
  | 'fontSizeNorm'
  | 'fontId'
  | 'fontWeight'
  | 'italic'
  | 'maxWidthNorm'
  | 'visualStyle'
  | 'fillColor'
>

export type NormRect = { x: number; y: number; w: number; h: number }

/** Fallback average glyph width as a fraction of font size (Node / unloaded fonts). */
export const DEFAULT_TEXT_LABEL_AVG_CHAR_WIDTH_RATIO = 0.48

let measureCanvas: HTMLCanvasElement | null = null

function getMeasureCanvasContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas')
  }
  return measureCanvas.getContext('2d')
}

/** Same cap as the plain-text textarea in the DOM layer. */
export function plainTextMaxWidthPx(
  xNorm: number,
  maxWidthNorm: number | undefined,
  overlayWidthPx: number,
): number {
  const roomFromAnchor = overlayWidthPx * (1 - xNorm) - 4
  const cap = maxWidthNorm != null ? maxWidthNorm * overlayWidthPx : roomFromAnchor
  return Math.max(PLAIN_TEXT_MIN_WIDTH_PX, Math.min(roomFromAnchor, cap))
}

export function textLabelFontSizePx(fontSizeNorm: number, heightPx: number): number {
  return Math.max(10, Math.round(fontSizeNorm * heightPx))
}

function avgCharWidthRatioForFont(fontId?: AnnotationTextFontId): number {
  return getAnnotationTextFont(fontId).avgCharWidthRatio ?? DEFAULT_TEXT_LABEL_AVG_CHAR_WIDTH_RATIO
}

/** Measure one line width in pixels (no wrapping). */
export function measurePlainTextLineWidthPx(
  line: string,
  fontId: AnnotationTextFontId | undefined,
  fontSizePx: number,
  fontWeight?: AnnotationTextFontWeight,
  italic?: boolean,
): number {
  const sample = line.length > 0 ? line : ' '
  const fontFamily = annotationTextFontFamily(fontId)
  const cssWeight = annotationTextCssWeight(fontId, fontWeight)
  const cssStyle = italic ? 'italic' : 'normal'
  const ctx = getMeasureCanvasContext()
  if (ctx) {
    ctx.font = `${cssStyle} ${cssWeight} ${fontSizePx}px ${fontFamily}`
    return ctx.measureText(sample).width
  }
  const ratio = avgCharWidthRatioForFont(fontId)
  return sample.length * fontSizePx * ratio
}

function tightMinWidthNorm(widthPx: number): number {
  return Math.max(TEXT_LABEL_TIGHT_MIN_WIDTH_NORM, PLAIN_TEXT_MIN_WIDTH_PX / widthPx)
}

/** Canvas fallback when DOM mirror is unavailable (Node tests). */
function measureChipCanvasLineWidthPx(
  line: string,
  fontSizePx: number,
  fontWeight: number,
  italic?: boolean,
): number {
  const sample = line.length > 0 ? line : ' '
  const fontFamily = annotationTextFontFamily(TRANSLATION_CHIP_FONT_ID)
  const cssStyle = italic ? 'italic' : 'normal'
  const ctx = getMeasureCanvasContext()
  if (ctx) {
    ctx.font = `${cssStyle} ${fontWeight} ${fontSizePx}px ${fontFamily}`
    return ctx.measureText(sample).width
  }
  const ratio = avgCharWidthRatioForFont(TRANSLATION_CHIP_FONT_ID)
  return sample.length * fontSizePx * ratio
}

/**
 * Outer chip width via the same DOM path the on-page span uses.
 * Canvas measureText for CJK is often wider than the laid-out span — that gap
 * shows up as right-side selection padding and grows with resize.
 */
export function measureTranslationChipOuterWidthPx(text: string, fontSizePx: number): number {
  const fs =
    Number.isFinite(fontSizePx) && fontSizePx > 0 ? fontSizePx : TRANSLATION_CHIP_FONT_SIZE_PX
  const sample = text.length > 0 ? text : ' '
  if (typeof document !== 'undefined') {
    const mirror = getTextMeasureMirror()
    const fontFamily = annotationTextFontFamily(TRANSLATION_CHIP_FONT_ID)
    mirror.style.display = 'inline-block'
    mirror.style.boxSizing = 'content-box'
    mirror.style.font = 'normal'
    mirror.style.fontFamily = fontFamily
    mirror.style.fontSize = `${fs}px`
    mirror.style.fontWeight = String(TRANSLATION_CHIP_FONT_WEIGHT)
    mirror.style.fontStyle = 'normal'
    mirror.style.letterSpacing = `${TRANSLATION_CHIP_LETTER_SPACING_EM}em`
    mirror.style.lineHeight = String(TRANSLATION_CHIP_LINE_HEIGHT)
    mirror.style.paddingLeft = `${TRANSLATION_CHIP_PAD_X_PX}px`
    mirror.style.paddingRight = `${TRANSLATION_CHIP_PAD_X_PX}px`
    mirror.style.paddingTop = '0'
    mirror.style.paddingBottom = '0'
    mirror.style.whiteSpace = 'pre'
    mirror.textContent = sample
    const measured = mirror.offsetWidth
    // Restore mirror so filled/plain measures are not polluted.
    mirror.style.display = ''
    mirror.style.paddingLeft = '0'
    mirror.style.paddingRight = '0'
    mirror.style.letterSpacing = ''
    if (measured > 0) return measured
  }
  return (
    translationChipInkWidthPx(sample, fs, (line, size, weight) =>
      measureChipCanvasLineWidthPx(line, size, weight),
    ) + TRANSLATION_CHIP_PAD_X_PX * 2
  )
}

/**
 * Selection/hover bounds for translate dock chips — matches the compact preview span,
 * not the filled-pill edit shell.
 */
export function measureTranslationChipBounds(
  input: TextLabelMeasureInput,
  widthPx: number,
  heightPx: number,
  opts?: { textOverride?: string },
): NormRect {
  const text = opts?.textOverride ?? input.text
  const fontSizePx = textLabelFontSizePx(input.fontSizeNorm, heightPx)
  const lines = (text.length > 0 ? text : ' ').split('\n')
  let outerWidthPx = PLAIN_TEXT_MIN_WIDTH_PX + TRANSLATION_CHIP_PAD_X_PX * 2
  for (const line of lines) {
    outerWidthPx = Math.max(
      outerWidthPx,
      measureTranslationChipOuterWidthPx(line.length > 0 ? line : ' ', fontSizePx),
    )
  }
  const lineBoxPx = Math.ceil(fontSizePx * TRANSLATION_CHIP_LINE_HEIGHT)
  const outerHeightPx =
    translationChipOuterHeightPx(fontSizePx) + Math.max(0, lines.length - 1) * lineBoxPx
  const maxWidthNorm = input.maxWidthNorm ?? 0.88
  const minWidthNorm = tightMinWidthNorm(widthPx)
  const w = Math.min(maxWidthNorm, Math.max(minWidthNorm, outerWidthPx / widthPx))
  const h = outerHeightPx / heightPx
  const y = input.yAnchor === 'center' ? input.y - h / 2 : input.y
  const x = textLabelBBoxLeft(input.x, w)
  return { x, y, w, h }
}

/**
 * Filled label bounds — matches on-page pill stack + edit chrome inset (DOM shell).
 * Uses the same pill layout path as the live editor when DOM is available.
 */
export function measureFilledTextLabelBounds(
  input: TextLabelMeasureInput,
  widthPx: number,
  heightPx: number,
  opts?: {
    mode?: TextLabelBoundsMode
    textOverride?: string
    growOnly?: boolean
    latchedMaxWidth?: boolean
  },
): NormRect {
  const mode = opts?.mode ?? 'tight'
  const text = opts?.textOverride ?? input.text
  const hasContent = text.trim().length > 0
  const fontSizePx = textLabelFontSizePx(input.fontSizeNorm, heightPx)
  const fontFamily = annotationTextFontFamily(input.fontId)
  const cssWeight = annotationTextCssWeight(input.fontId, input.fontWeight)
  const cssStyle = input.italic ? 'italic' : undefined
  const rowMinPx = filledPillRowMinPx(fontSizePx)
  const maxWidthNorm = input.maxWidthNorm ?? 0.88
  const minWidthNorm =
    mode === 'placement' ? TEXT_LABEL_PLACEMENT_MIN_WIDTH_NORM : tightMinWidthNorm(widthPx)

  let fieldWidthPx = PLAIN_TEXT_MIN_WIDTH_PX
  let segmentCount = 1

  if (typeof document !== 'undefined') {
    const layout = resolveTextLabelFieldLayout(
      hasContent ? text : '',
      fontFamily,
      fontSizePx,
      input.x,
      widthPx,
      {
        variant: 'filled',
        maxWidthNorm: input.maxWidthNorm,
        emptyPlaceholder: hasContent ? undefined : text || opts?.textOverride,
        growOnly: opts?.growOnly,
        latchedMaxWidth: opts?.latchedMaxWidth,
        fontWeight: cssWeight,
        ...(cssStyle ? { fontStyle: cssStyle } : {}),
      },
    )
    fieldWidthPx = layout.fieldWidthPx
    segmentCount = Math.max(1, layout.segments.length)
  } else {
    const lines = text.length > 0 ? text.split('\n') : [' ']
    segmentCount = Math.max(1, lines.length)
    for (const line of lines) {
      fieldWidthPx = Math.max(
        fieldWidthPx,
        measurePlainTextLineWidthPx(
          line,
          input.fontId,
          fontSizePx,
          input.fontWeight,
          input.italic,
        ) + FILLED_TEXT_MEASURE_PAD_PX,
      )
    }
    const maxWidthPx = plainTextMaxWidthPx(input.x, input.maxWidthNorm, widthPx)
    fieldWidthPx = Math.min(fieldWidthPx, maxWidthPx)
  }

  const stackHeightPx = filledPillStackHeightPx(
    segmentCount,
    rowMinPx,
    hasContent || Boolean(opts?.textOverride?.trim()),
  )
  const outerWidthPx = fieldWidthPx + FILLED_EDIT_CHROME_INSET_PX * 2
  const outerHeightPx = stackHeightPx + FILLED_EDIT_CHROME_INSET_PX * 2
  const w = Math.min(maxWidthNorm, Math.max(minWidthNorm, outerWidthPx / widthPx))
  const h = outerHeightPx / heightPx
  const y = input.yAnchor === 'center' ? input.y - h / 2 : input.y
  const x = textLabelBBoxLeft(input.x, w)
  return { x, y, w, h }
}

/**
 * Plain label bounds — same latch/wrap layout path as the on-page textarea.
 */
export function measurePlainTextLabelBounds(
  input: TextLabelMeasureInput,
  widthPx: number,
  heightPx: number,
  opts?: {
    mode?: TextLabelBoundsMode
    textOverride?: string
    growOnly?: boolean
    latchedMaxWidth?: boolean
  },
): NormRect {
  const mode = opts?.mode ?? 'tight'
  const text = opts?.textOverride ?? input.text
  const hasContent = text.trim().length > 0
  const fontSizePx = textLabelFontSizePx(input.fontSizeNorm, heightPx)
  const fontFamily = annotationTextFontFamily(input.fontId)
  const cssWeight = annotationTextCssWeight(input.fontId, input.fontWeight)
  const cssStyle = input.italic ? 'italic' : undefined
  const lineRowMinPx = textLabelLineHeightPx(fontSizePx)
  const maxWidthNorm = input.maxWidthNorm ?? 0.88
  const minWidthNorm =
    mode === 'placement' ? TEXT_LABEL_PLACEMENT_MIN_WIDTH_NORM : tightMinWidthNorm(widthPx)

  let fieldWidthPx = PLAIN_TEXT_MIN_WIDTH_PX
  let segmentCount = 1

  if (typeof document !== 'undefined') {
    const layout = resolveTextLabelFieldLayout(
      hasContent ? text : '',
      fontFamily,
      fontSizePx,
      input.x,
      widthPx,
      {
        variant: 'plain',
        maxWidthNorm: input.maxWidthNorm,
        emptyPlaceholder: hasContent ? undefined : text || opts?.textOverride,
        growOnly: opts?.growOnly,
        latchedMaxWidth: opts?.latchedMaxWidth,
        fontWeight: cssWeight,
        ...(cssStyle ? { fontStyle: cssStyle } : {}),
      },
    )
    fieldWidthPx = layout.fieldWidthPx
    segmentCount = Math.max(1, layout.segments.length)
  } else {
    const lines = text.length > 0 ? text.split('\n') : [' ']
    segmentCount = Math.max(1, lines.length)
    for (const line of lines) {
      fieldWidthPx = Math.max(
        fieldWidthPx,
        measurePlainTextLineWidthPx(
          line,
          input.fontId,
          fontSizePx,
          input.fontWeight,
          input.italic,
        ) + PLAIN_TEXT_MEASURE_PAD_PX,
      )
    }
    const maxWidthPx = plainTextMaxWidthPx(input.x, input.maxWidthNorm, widthPx)
    fieldWidthPx = Math.min(fieldWidthPx, maxWidthPx)
  }

  const stackHeightPx = textLabelStackHeightPx(
    segmentCount,
    lineRowMinPx,
    hasContent || Boolean(opts?.textOverride?.trim()),
    'plain',
  )
  const w = Math.min(maxWidthNorm, Math.max(minWidthNorm, fieldWidthPx / widthPx))
  const h = stackHeightPx / heightPx
  const y = input.yAnchor === 'center' ? input.y - h / 2 : input.y
  const x = textLabelBBoxLeft(input.x, w)
  return { x, y, w, h }
}

/**
 * Measured bounds for a plain (non-filled) text label — same rules as the on-page textarea.
 * Use `placement` for empty new labels; `tight` for hover, edit, and select chrome.
 */
export function measureTextLabelBounds(
  input: TextLabelMeasureInput,
  widthPx: number,
  heightPx: number,
  opts?: {
    mode?: TextLabelBoundsMode
    textOverride?: string
    growOnly?: boolean
    latchedMaxWidth?: boolean
    /** When false, translation chips use the compact preview box (select/hover). Default true keeps edit shell. */
    useFilledEditShellForChips?: boolean
  },
): NormRect {
  if (
    input.visualStyle === 'filled' &&
    isTranslationChipText(input) &&
    opts?.useFilledEditShellForChips === false
  ) {
    return measureTranslationChipBounds(input, widthPx, heightPx, opts)
  }
  if (input.visualStyle === 'filled') {
    return measureFilledTextLabelBounds(input, widthPx, heightPx, opts)
  }

  return measurePlainTextLabelBounds(input, widthPx, heightPx, opts)
}

/** Legacy char-count heuristic — eraser hit tests only (no page dimensions available). */
export function textCommandHeuristicBBox(cmd: TextAnnotationCommand): NormRect {
  const lines = cmd.text.length > 0 ? cmd.text.split('\n') : ['']
  const lineCount = lines.length
  const maxW = cmd.maxWidthNorm ?? 0.88
  const w = Math.min(
    maxW,
    Math.max(0.06, ...lines.map((line) => line.length * cmd.fontSizeNorm * 0.55)),
  )
  const h = textLabelBlockHeightNorm(cmd.fontSizeNorm, lineCount)
  const y = cmd.yAnchor === 'center' ? cmd.y - h / 2 : cmd.y
  const x = textLabelBBoxLeft(cmd.x, w)
  return { x, y, w, h }
}
