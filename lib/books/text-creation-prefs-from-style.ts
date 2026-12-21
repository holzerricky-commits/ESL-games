import type {
  TextAnnotationAlign,
  TextAnnotationCommand,
} from '@/lib/books/annotation-command-types'
import type { AnnotationStrokeThicknessStep } from '@/lib/books/annotation-storage'
import {
  isAnnotationTextFontId,
  type AnnotationTextFontId,
  type AnnotationTextFontWeight,
} from '@/lib/books/annotation-text-fonts'
import { fontSizeNormToTextThicknessStep } from '@/lib/books/text-font-size-steps'
import {
  isTranslationChipText,
  TRANSLATION_CHIP_FONT_ID,
  translationChipLookForFill,
} from '@/lib/translate/place-translation-chip'

/** Creation defaults for the Type tool — last used object style becomes next place. */
export type TextCreationPrefsUpdate = {
  textColor?: string
  textThicknessStep?: AnnotationStrokeThicknessStep
  textFontId?: AnnotationTextFontId
  textFontWeight?: AnnotationTextFontWeight
  textVisualStyle?: 'plain' | 'filled'
  textFillColor?: string
  textAlign?: TextAnnotationAlign
}

function isFiniteFontSizeNorm(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0
}

/**
 * Map a selection-style patch (context bar / resize) onto Type-tool creation prefs.
 * Skips translation-chip-only font/fill so dock chips do not poison the next Type place.
 */
export function textCreationPrefsFromStylePatch(
  partial: Partial<TextAnnotationCommand>,
): TextCreationPrefsUpdate {
  const out: TextCreationPrefsUpdate = {}

  if (typeof partial.color === 'string' && partial.color.trim()) {
    out.textColor = partial.color
  }
  if (isFiniteFontSizeNorm(partial.fontSizeNorm)) {
    out.textThicknessStep = fontSizeNormToTextThicknessStep(partial.fontSizeNorm)
  }
  if (
    partial.fontId != null &&
    partial.fontId !== TRANSLATION_CHIP_FONT_ID &&
    isAnnotationTextFontId(partial.fontId)
  ) {
    out.textFontId = partial.fontId
  }
  if (partial.fontWeight === 'bold' || partial.fontWeight === 'regular') {
    out.textFontWeight = partial.fontWeight
  } else if (partial.fontWeight === undefined && 'fontWeight' in partial) {
    // Cleared bold → regular for next place.
    out.textFontWeight = 'regular'
  }
  if (partial.visualStyle === 'plain' || partial.visualStyle === 'filled') {
    out.textVisualStyle = partial.visualStyle
  }
  if (typeof partial.fillColor === 'string' && partial.fillColor.trim()) {
    const fill = partial.fillColor.trim().toLowerCase()
    if (!translationChipLookForFill(fill)) {
      out.textFillColor = partial.fillColor
    }
  }
  if (partial.textAlign === 'left' || partial.textAlign === 'center' || partial.textAlign === 'right') {
    out.textAlign = partial.textAlign
  }

  return out
}

/**
 * After scale/resize of selected text, adopt size (and shared style) for the next place.
 * Returns empty when selection has no text, or mixed sizes (size only).
 */
export function textCreationPrefsFromSelectedTextCommands(
  commands: readonly TextAnnotationCommand[],
): TextCreationPrefsUpdate {
  if (commands.length === 0) return {}

  // Never adopt chip font/fill as Type defaults; size/ink still useful.
  const sample = commands[0]!
  const chip = isTranslationChipText(sample)

  const sizes = commands.map((c) => c.fontSizeNorm)
  const sameSize = sizes.every((n) => Math.abs(n - sizes[0]!) < 1e-9)

  const partial: Partial<TextAnnotationCommand> = {
    color: sample.color,
    ...(sameSize ? { fontSizeNorm: sample.fontSizeNorm } : {}),
    ...(chip ? {} : { fontId: sample.fontId }),
    fontWeight: sample.fontWeight ?? 'regular',
    ...(chip
      ? {}
      : {
          visualStyle: sample.visualStyle === 'filled' ? 'filled' : 'plain',
          ...(typeof sample.fillColor === 'string' ? { fillColor: sample.fillColor } : {}),
        }),
    textAlign: sample.textAlign ?? 'left',
  }

  return textCreationPrefsFromStylePatch(partial)
}

export function textCreationPrefsUpdateIsEmpty(prefs: TextCreationPrefsUpdate): boolean {
  return Object.keys(prefs).length === 0
}
