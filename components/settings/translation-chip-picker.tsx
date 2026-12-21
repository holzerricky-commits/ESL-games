'use client'

import { Button } from '@/components/ui/button'
import {
  SettingsOptionTile,
  SettingsRow,
  SettingsTileGroup,
} from '@/components/settings/settings-primitives'
import {
  TRANSLATION_CHIP_LOOKS,
  TRANSLATION_CHIP_PREVIEW_CLASS,
  TRANSLATION_CHIP_SIZES,
  translationChipFontSizeNorm,
  translationChipLayoutFontPx,
  translationChipLookById,
  translationChipPreviewStyle,
  type TranslationChipLookId,
} from '@/lib/translate/place-translation-chip'
import {
  clearTranslationChipCustomSizeNorm,
  setTranslationChipLookId,
  setTranslationChipSizeId,
  useTranslationChipCustomSizeNorm,
  useTranslationChipFontSizeNorm,
  useTranslationChipLookId,
  useTranslationChipSizeId,
} from '@/lib/translate/translation-chip-prefs'

/** Virtual page height the preview chips are sized against (same rule as the real book). */
const PREVIEW_PAGE_HEIGHT_PX = 720

const PREVIEW_WORD = '苹果'

const TILE_WIDTH = 'w-[11rem]'

function PagePreview({
  fontSizeNorm,
  lookId,
}: {
  fontSizeNorm: number
  lookId: TranslationChipLookId
}) {
  const fontPx = translationChipLayoutFontPx(fontSizeNorm, PREVIEW_PAGE_HEIGHT_PX)
  return (
    <div className="flex h-[72px] items-center bg-[#FFFEFA] px-4 text-[#1f2328]" aria-hidden>
      <p className="flex items-center gap-x-1.5 whitespace-nowrap text-[13px] leading-6">
        <span>An apple</span>
        <span
          className={TRANSLATION_CHIP_PREVIEW_CLASS}
          style={translationChipPreviewStyle(fontPx, { look: translationChipLookById(lookId) })}
        >
          {PREVIEW_WORD}
        </span>
      </p>
    </div>
  )
}

/**
 * Translation chip rows: size and look for Chinese words placed from the TRANSLATE panel.
 * Changes apply to the next chip you place; chips already on a page keep their style.
 * Resizing a placed chip on the page also sets the size for the next one.
 */
export function TranslationChipPicker() {
  const sizeId = useTranslationChipSizeId()
  const customSizeNorm = useTranslationChipCustomSizeNorm()
  const fontSizeNorm = useTranslationChipFontSizeNorm()
  const lookId = useTranslationChipLookId()

  return (
    <>
      <SettingsRow
        label="Translation chip size"
        description="How big Chinese words are when you place them on a page or the board. Resize a chip on the page and the next one matches."
      >
        <div className="flex flex-col gap-4">
          <SettingsTileGroup label="Translation chip size">
            {TRANSLATION_CHIP_SIZES.map((size) => (
              <SettingsOptionTile
                key={size.id}
                selected={customSizeNorm == null && size.id === sizeId}
                onSelect={() => setTranslationChipSizeId(size.id)}
                label={size.label}
                description={size.description}
                isDefault={size.id === 'medium'}
                widthClassName={TILE_WIDTH}
              >
                <PagePreview fontSizeNorm={translationChipFontSizeNorm(size.id)} lookId={lookId} />
              </SettingsOptionTile>
            ))}
          </SettingsTileGroup>
          {customSizeNorm != null ? (
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-muted-foreground">
              <span>Using the size you last resized a chip to.</span>
              <Button type="button" variant="outline" size="sm" onClick={clearTranslationChipCustomSizeNorm}>
                Use a preset
              </Button>
            </div>
          ) : null}
        </div>
      </SettingsRow>
      <SettingsRow
        label="Translation chip look"
        description="The color of placed Chinese words. Chips already placed keep their look."
      >
        <SettingsTileGroup label="Translation chip look">
          {TRANSLATION_CHIP_LOOKS.map((look) => (
            <SettingsOptionTile
              key={look.id}
              selected={look.id === lookId}
              onSelect={() => setTranslationChipLookId(look.id)}
              label={look.label}
              description={look.description}
              isDefault={look.id === 'dark'}
              widthClassName={TILE_WIDTH}
            >
              <PagePreview fontSizeNorm={fontSizeNorm} lookId={look.id} />
            </SettingsOptionTile>
          ))}
        </SettingsTileGroup>
      </SettingsRow>
    </>
  )
}
