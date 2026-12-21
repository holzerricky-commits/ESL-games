'use client'

import { useState } from 'react'
import { WritingAssistPredictionStrip } from '@/components/writing-assist/writing-assist-ghost-hint'
import {
  SettingsOptionTile,
  SettingsRow,
  SettingsTileGroup,
} from '@/components/settings/settings-primitives'
import type { GhostSuggestion } from '@/lib/writing-assist/ghost-complete'
import {
  SUGGESTION_STYLE_OPTIONS,
  setSuggestionStyle,
  useSuggestionStyle,
  type SuggestionStyle,
  type SuggestionTheme,
} from '@/lib/writing-assist/suggestion-style'
import { cn } from '@/lib/utils'

const PREVIEW_PARTIAL = 'bett'
const PREVIEW_CANDIDATES: GhostSuggestion[] = ['better', 'betting', 'betty'].map((word) => ({
  word,
  suffix: word.slice(PREVIEW_PARTIAL.length),
}))

const PREVIEW_SURFACE: Record<SuggestionTheme, string> = {
  light: 'bg-[#FFFEFA] text-[#1f2328]',
  dark: 'bg-[#1c1c21] text-[#f4f4f5]',
}

function StylePreview({ style, theme }: { style: SuggestionStyle; theme: SuggestionTheme }) {
  return (
    <div
      className={cn('flex h-[104px] items-end px-5 pb-4 transition-colors', PREVIEW_SURFACE[theme])}
      aria-hidden
    >
      <p className="relative whitespace-pre text-[16px] leading-7">
        <span>I want </span>
        <span className="relative">
          <span>{PREVIEW_PARTIAL}</span>
          <span className="ml-px inline-block h-4 w-px translate-y-1 bg-current opacity-80" />
          {/* Shifted left of the word so the bar stays inside the narrow preview tile. */}
          <span className="absolute bottom-full left-[-3.25rem] mb-1.5">
            <WritingAssistPredictionStrip
              candidates={PREVIEW_CANDIDATES}
              activeIndex={0}
              partial={PREVIEW_PARTIAL}
              variant={style}
              theme={theme}
              interactive={false}
              minCandidates={1}
            />
          </span>
        </span>
      </p>
    </div>
  )
}

function PreviewThemeSwitch({
  value,
  onChange,
}: {
  value: SuggestionTheme
  onChange: (next: SuggestionTheme) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Preview theme"
      className="inline-flex rounded-md bg-muted p-0.5 text-xs"
    >
      {(['light', 'dark'] as const).map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={cn(
            'rounded px-3 py-1 font-medium capitalize transition-colors',
            value === id
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {id}
        </button>
      ))}
    </div>
  )
}

/** Typing Suggestions row: three live previews; clicking one applies it everywhere immediately. */
export function TypingSuggestionStylePicker() {
  const selected = useSuggestionStyle()
  // Preview-only: never touches the app's global theme.
  const [previewTheme, setPreviewTheme] = useState<SuggestionTheme>('light')

  return (
    <SettingsRow
      label="Typing suggestions"
      description="How word completions look while you type in the book."
      labelExtra={<PreviewThemeSwitch value={previewTheme} onChange={setPreviewTheme} />}
    >
      <SettingsTileGroup label="Typing suggestion style">
        {SUGGESTION_STYLE_OPTIONS.map((option) => (
          <SettingsOptionTile
            key={option.id}
            selected={option.id === selected}
            onSelect={() => setSuggestionStyle(option.id)}
            label={option.label}
            description={option.description}
            isDefault={option.id === 'native'}
            widthClassName="w-[17rem]"
          >
            <StylePreview style={option.id} theme={previewTheme} />
          </SettingsOptionTile>
        ))}
      </SettingsTileGroup>
    </SettingsRow>
  )
}
