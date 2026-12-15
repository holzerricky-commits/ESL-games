import { describe, expect, it } from 'vitest'
import {
  textCreationPrefsFromSelectedTextCommands,
  textCreationPrefsFromStylePatch,
  textCreationPrefsUpdateIsEmpty,
} from '@/lib/books/text-creation-prefs-from-style'
import type { TextAnnotationCommand } from '@/lib/books/annotation-command-types'
import { fontSizeNormToTextThicknessStep } from '@/lib/books/text-font-size-steps'
import {
  TRANSLATION_CHIP_FILL,
  TRANSLATION_CHIP_FONT_ID,
} from '@/lib/translate/place-translation-chip'

function textCmd(overrides: Partial<TextAnnotationCommand> = {}): TextAnnotationCommand {
  return {
    kind: 'text',
    id: 't1',
    x: 0.1,
    y: 0.1,
    text: 'hello',
    color: '#111111',
    fontSizeNorm: 0.028,
    ...overrides,
  }
}

describe('textCreationPrefsFromStylePatch', () => {
  it('maps size and ink onto Type creation prefs', () => {
    const prefs = textCreationPrefsFromStylePatch({
      color: '#2563eb',
      fontSizeNorm: 0.046,
    })
    expect(prefs.textColor).toBe('#2563eb')
    expect(prefs.textThicknessStep).toBe(fontSizeNormToTextThicknessStep(0.046))
  })

  it('skips translation-chip font and charcoal fill', () => {
    const prefs = textCreationPrefsFromStylePatch({
      fontId: TRANSLATION_CHIP_FONT_ID,
      fillColor: TRANSLATION_CHIP_FILL,
      fontSizeNorm: 0.032,
      color: '#fafafa',
    })
    expect(prefs.textFontId).toBeUndefined()
    expect(prefs.textFillColor).toBeUndefined()
    expect(prefs.textThicknessStep).toBe(fontSizeNormToTextThicknessStep(0.032))
    expect(prefs.textColor).toBe('#fafafa')
  })

  it('adopts plain/filled and align', () => {
    expect(
      textCreationPrefsFromStylePatch({
        visualStyle: 'filled',
        fillColor: '#fef3c7',
        textAlign: 'center',
        fontId: 'nunito',
      }),
    ).toEqual({
      textVisualStyle: 'filled',
      textFillColor: '#fef3c7',
      textAlign: 'center',
      textFontId: 'nunito',
    })
  })
})

describe('textCreationPrefsFromSelectedTextCommands', () => {
  it('adopts size when all selected texts share fontSizeNorm', () => {
    const prefs = textCreationPrefsFromSelectedTextCommands([
      textCmd({ id: 'a', fontSizeNorm: 0.038 }),
      textCmd({ id: 'b', fontSizeNorm: 0.038, color: '#222' }),
    ])
    expect(prefs.textThicknessStep).toBe(fontSizeNormToTextThicknessStep(0.038))
  })

  it('omits size when selected texts have mixed sizes', () => {
    const prefs = textCreationPrefsFromSelectedTextCommands([
      textCmd({ id: 'a', fontSizeNorm: 0.02 }),
      textCmd({ id: 'b', fontSizeNorm: 0.046 }),
    ])
    expect(prefs.textThicknessStep).toBeUndefined()
  })

  it('does not adopt chip font/fill from a translation chip', () => {
    const prefs = textCreationPrefsFromSelectedTextCommands([
      textCmd({
        visualStyle: 'filled',
        fontId: TRANSLATION_CHIP_FONT_ID,
        fillColor: TRANSLATION_CHIP_FILL,
        color: '#fafafa',
        fontSizeNorm: 0.04,
      }),
    ])
    expect(prefs.textFontId).toBeUndefined()
    expect(prefs.textFillColor).toBeUndefined()
    expect(prefs.textThicknessStep).toBe(fontSizeNormToTextThicknessStep(0.04))
  })
})

describe('textCreationPrefsUpdateIsEmpty', () => {
  it('detects empty updates', () => {
    expect(textCreationPrefsUpdateIsEmpty({})).toBe(true)
    expect(textCreationPrefsUpdateIsEmpty({ textColor: '#000' })).toBe(false)
  })
})
