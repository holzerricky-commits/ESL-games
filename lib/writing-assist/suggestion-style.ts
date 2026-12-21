'use client'

import { useSyncExternalStore, type CSSProperties } from 'react'
import {
  DEFAULT_SUGGESTION_STYLE,
  loadNextWordSuggestions,
  loadSuggestionStyle,
  saveNextWordSuggestions,
  saveSuggestionStyle,
  type SuggestionStyle,
} from '@/lib/writing-assist/writing-assist-prefs'

export type { SuggestionStyle }
export type SuggestionTheme = 'light' | 'dark'

export const SUGGESTION_STYLE_OPTIONS: {
  id: SuggestionStyle
  label: string
  description: string
}[] = [
  { id: 'native', label: 'Native Floating', description: 'Floating bar, like Windows typing suggestions.' },
  { id: 'minimal', label: 'Minimal', description: 'Just the words, almost no container.' },
  { id: 'soft', label: 'Soft Container', description: 'Words inside one softly tinted container.' },
]

/* ---------- live-updating style preference ---------- */

const listeners = new Set<() => void>()

function subscribeStyle(onChange: () => void) {
  listeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** Persists the style and updates every mounted suggestion bar immediately. */
export function setSuggestionStyle(style: SuggestionStyle): void {
  saveSuggestionStyle(style)
  listeners.forEach((fn) => fn())
}

export function useSuggestionStyle(): SuggestionStyle {
  return useSyncExternalStore(subscribeStyle, loadSuggestionStyle, () => DEFAULT_SUGGESTION_STYLE)
}

/* ---------- next-word suggestions toggle (same live-update mechanism) ---------- */

export function setNextWordSuggestions(on: boolean): void {
  saveNextWordSuggestions(on)
  listeners.forEach((fn) => fn())
}

export function useNextWordSuggestions(): boolean {
  return useSyncExternalStore(subscribeStyle, loadNextWordSuggestions, () => true)
}

/* ---------- app theme (light unless <html> carries `.dark`) ---------- */

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

function getAppTheme(): SuggestionTheme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function useAppSuggestionTheme(): SuggestionTheme {
  return useSyncExternalStore(subscribeTheme, getAppTheme, () => 'light')
}

/* ---------- design tokens (CSS variables, so a preview can force a theme) ---------- */

const TOKENS: Record<SuggestionTheme, Record<string, string>> = {
  light: {
    '--wa-bg': '#FFFFFF',
    '--wa-border': 'rgba(0,0,0,0.08)',
    '--wa-shadow': '0 2px 4px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.10)',
    '--wa-text': '#1F1F1F',
    '--wa-hover': 'rgba(0,0,0,0.05)',
    '--wa-active-bg': 'rgba(0,0,0,0.07)',
    '--wa-minimal-bg': 'rgba(255,255,255,0.82)',
    '--wa-soft-bg': 'rgba(0,0,0,0.045)',
    '--wa-soft-border': 'rgba(0,0,0,0.05)',
    '--wa-soft-active-bg': '#FFFFFF',
    '--wa-soft-active-shadow': '0 1px 2px rgba(0,0,0,0.12)',
  },
  dark: {
    '--wa-bg': '#2B2B2F',
    '--wa-border': 'rgba(255,255,255,0.08)',
    '--wa-shadow': '0 2px 4px rgba(0,0,0,0.3), 0 8px 24px rgba(0,0,0,0.45)',
    '--wa-text': '#F4F4F5',
    '--wa-hover': 'rgba(255,255,255,0.07)',
    '--wa-active-bg': 'rgba(255,255,255,0.12)',
    '--wa-minimal-bg': 'rgba(28,28,33,0.82)',
    '--wa-soft-bg': 'rgba(255,255,255,0.07)',
    '--wa-soft-border': 'rgba(255,255,255,0.05)',
    '--wa-soft-active-bg': 'rgba(255,255,255,0.14)',
    '--wa-soft-active-shadow': '0 1px 2px rgba(0,0,0,0.35)',
  },
}
export function suggestionThemeVars(theme: SuggestionTheme): CSSProperties {
  return TOKENS[theme] as CSSProperties
}
