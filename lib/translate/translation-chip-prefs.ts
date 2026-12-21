'use client'

import { useSyncExternalStore } from 'react'
import {
  DEFAULT_TRANSLATION_CHIP_LOOK_ID,
  DEFAULT_TRANSLATION_CHIP_SIZE_ID,
  isTranslationChipLookId,
  isTranslationChipSizeId,
  type TranslationChipLookId,
  translationChipFontSizeNorm,
  type TranslationChipSizeId,
} from '@/lib/translate/place-translation-chip'

/**
 * Teacher preferences for chips placed from the TRANSLATE panel.
 * Only affects chips placed afterwards; placed chips keep their saved size and fill.
 */
const STORAGE_KEY = 'esl_translation_chip_prefs_v1'

/** Sane range for a remembered (resized) chip size, as a fraction of page height. */
export const TRANSLATION_CHIP_CUSTOM_SIZE_NORM_MIN = 0.008
export const TRANSLATION_CHIP_CUSTOM_SIZE_NORM_MAX = 0.12

export type TranslationChipPrefs = {
  size?: TranslationChipSizeId
  look?: TranslationChipLookId
  /** Size the teacher last resized a chip to. Wins over `size` until a preset is picked again. */
  customSizeNorm?: number
}

function isCustomSizeNorm(n: unknown): n is number {
  return (
    typeof n === 'number' &&
    Number.isFinite(n) &&
    n >= TRANSLATION_CHIP_CUSTOM_SIZE_NORM_MIN &&
    n <= TRANSLATION_CHIP_CUSTOM_SIZE_NORM_MAX
  )
}

let memoryPrefs: TranslationChipPrefs | null = null

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined'
  } catch {
    return false
  }
}

function loadRawPrefs(): TranslationChipPrefs {
  if (!storageAvailable()) return memoryPrefs ?? {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const rec = parsed as Record<string, unknown>
    return {
      ...(isTranslationChipSizeId(rec.size) ? { size: rec.size } : {}),
      ...(isTranslationChipLookId(rec.look) ? { look: rec.look } : {}),
      ...(isCustomSizeNorm(rec.customSizeNorm) ? { customSizeNorm: rec.customSizeNorm } : {}),
    }
  } catch {
    return {}
  }
}

function saveRawPrefs(prefs: TranslationChipPrefs): void {
  if (!storageAvailable()) {
    memoryPrefs = prefs
    return
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    /* ignore */
  }
}

/** Reset for tests only. */
export function resetTranslationChipPrefsForTests(): void {
  memoryPrefs = null
  if (!storageAvailable()) return
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

export function loadTranslationChipSizeId(): TranslationChipSizeId {
  return loadRawPrefs().size ?? DEFAULT_TRANSLATION_CHIP_SIZE_ID
}

/** The size the teacher last resized a chip to, if any. */
export function loadTranslationChipCustomSizeNorm(): number | null {
  return loadRawPrefs().customSizeNorm ?? null
}

/** Font size (fraction of page height) for the next placed chip: resized size, else preset. */
export function loadTranslationChipFontSizeNorm(): number {
  const prefs = loadRawPrefs()
  return prefs.customSizeNorm ?? translationChipFontSizeNorm(prefs.size ?? DEFAULT_TRANSLATION_CHIP_SIZE_ID)
}

export function loadTranslationChipLookId(): TranslationChipLookId {
  return loadRawPrefs().look ?? DEFAULT_TRANSLATION_CHIP_LOOK_ID
}

/* ---------- live-updating preference ---------- */

const listeners = new Set<() => void>()

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

function notify() {
  listeners.forEach((fn) => fn())
}

/** Pick a preset. Forgets any remembered resized size. */
export function setTranslationChipSizeId(size: TranslationChipSizeId): void {
  const { customSizeNorm: _dropped, ...rest } = loadRawPrefs()
  saveRawPrefs({ ...rest, size })
  notify()
}

/** Remember the size a chip was resized to, so the next placed chip matches. */
export function setTranslationChipCustomSizeNorm(norm: number): void {
  if (!isCustomSizeNorm(norm)) return
  const rounded = Math.round(norm * 10000) / 10000
  const prefs = loadRawPrefs()
  if (prefs.customSizeNorm === rounded) return
  saveRawPrefs({ ...prefs, customSizeNorm: rounded })
  notify()
}

/** Forget the remembered size and go back to the preset. */
export function clearTranslationChipCustomSizeNorm(): void {
  const { customSizeNorm: _dropped, ...rest } = loadRawPrefs()
  saveRawPrefs(rest)
  notify()
}

export function setTranslationChipLookId(look: TranslationChipLookId): void {
  saveRawPrefs({ ...loadRawPrefs(), look })
  notify()
}

export function useTranslationChipSizeId(): TranslationChipSizeId {
  return useSyncExternalStore(subscribe, loadTranslationChipSizeId, () => DEFAULT_TRANSLATION_CHIP_SIZE_ID)
}

export function useTranslationChipCustomSizeNorm(): number | null {
  return useSyncExternalStore(subscribe, loadTranslationChipCustomSizeNorm, () => null)
}

export function useTranslationChipFontSizeNorm(): number {
  return useSyncExternalStore(
    subscribe,
    loadTranslationChipFontSizeNorm,
    () => translationChipFontSizeNorm(DEFAULT_TRANSLATION_CHIP_SIZE_ID),
  )
}

export function useTranslationChipLookId(): TranslationChipLookId {
  return useSyncExternalStore(subscribe, loadTranslationChipLookId, () => DEFAULT_TRANSLATION_CHIP_LOOK_ID)
}
