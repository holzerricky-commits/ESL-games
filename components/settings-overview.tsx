'use client'

import { Switch } from '@/components/ui/switch'
import { setNextWordSuggestions, useNextWordSuggestions } from '@/lib/writing-assist/suggestion-style'
import { LocalDataBackupCard } from '@/components/local-data-backup-card'
import { TeacherPaymentProfileSection } from '@/components/teacher-payment-profile-section'
import { SettingsShell } from '@/components/settings/settings-shell'
import {
  SETTINGS_FIELD_CLASS,
  SettingsRow,
  SettingsRows,
  SettingsValue,
} from '@/components/settings/settings-primitives'
import { TypingSuggestionStylePicker } from '@/components/settings/typing-suggestion-style-picker'
import { TranslationChipPicker } from '@/components/settings/translation-chip-picker'

function NextWordSuggestionsRow() {
  const on = useNextWordSuggestions()
  return (
    <SettingsRow
      label="Next-word suggestions"
      description="Suggest the next word right after you press space while typing in the book."
      htmlFor="next-word-suggestions"
    >
      <Switch id="next-word-suggestions" checked={on} onCheckedChange={setNextWordSuggestions} />
    </SettingsRow>
  )
}

export function SettingsOverview() {
  return (
    <SettingsShell
      panels={{
        general: (
          <SettingsRows>
            <SettingsRow label="Name" description="Who you are in this classroom.">
              <SettingsValue>Teacher Ricky</SettingsValue>
            </SettingsRow>
            <SettingsRow label="Mode" description="What you can do in class.">
              <SettingsValue>Teacher controls all actions</SettingsValue>
            </SettingsRow>
            <LocalDataBackupCard />
          </SettingsRows>
        ),
        account: (
          <SettingsRows>
            <TeacherPaymentProfileSection />
          </SettingsRows>
        ),
        appearance: (
          <SettingsRows>
            <SettingsRow label="Theme" description="Choose how the app looks." comingSoon>
              <select
                aria-label="Theme"
                className={SETTINGS_FIELD_CLASS}
                defaultValue="light"
                disabled
              >
                <option value="light">Light</option>
              </select>
            </SettingsRow>
          </SettingsRows>
        ),
        visual: (
          <SettingsRows>
            <TypingSuggestionStylePicker />
            <TranslationChipPicker />
          </SettingsRows>
        ),
        notifications: (
          <SettingsRows>
            <SettingsRow
              label="Class reminders"
              description="Alerts before a class starts."
              comingSoon
            >
              <SettingsValue>No notification settings yet.</SettingsValue>
            </SettingsRow>
          </SettingsRows>
        ),
        preferences: (
          <SettingsRows>
            <NextWordSuggestionsRow />
            <SettingsRow
              label="Quick action hints"
              description="Small tips next to tools while you teach."
              htmlFor="show-hints"
              comingSoon
            >
              <Switch id="show-hints" defaultChecked disabled />
            </SettingsRow>
            <SettingsRow
              label="Compact sidebar"
              description="Show only icons in the left sidebar."
              htmlFor="compact-nav"
              comingSoon
            >
              <Switch id="compact-nav" disabled />
            </SettingsRow>
          </SettingsRows>
        ),
      }}
    />
  )
}
