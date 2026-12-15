/**
 * Which activity Extra practice opens for a path row.
 */

import { isPracticeVocabularyDiceSheet } from '@/lib/practice-sheets/dice'
import {
  isPracticeChooseSheet,
  isPracticeFillSheet,
  isPracticeGiveSheet,
  isPracticeSheetShell,
  practiceFocusKindLabel,
  practiceSheetTypeLabel,
  type PracticeSheet,
} from '@/lib/practice-sheets/types'

export type PracticeSheetOpenMode = 'edit-shell' | 'dice' | 'give' | 'fill' | 'choose'

export function resolvePracticeSheetOpenMode(sheet: PracticeSheet): PracticeSheetOpenMode {
  if (isPracticeSheetShell(sheet)) return 'edit-shell'
  if (isPracticeVocabularyDiceSheet(sheet)) return 'dice'
  if (isPracticeFillSheet(sheet)) return 'fill'
  if (isPracticeChooseSheet(sheet)) return 'choose'
  if (isPracticeGiveSheet(sheet)) return 'give'
  return 'choose'
}

/** Short label for the unit path list subtitle. */
export function practiceSheetOpenModePathLabel(mode: PracticeSheetOpenMode): string {
  if (mode === 'edit-shell') return 'Add items'
  if (mode === 'dice') return 'Dice'
  if (mode === 'give') return 'Give the form'
  if (mode === 'fill') return 'Fill the gap'
  return 'Choose the answer'
}

export function practiceSheetOpenModePathLabelForSheet(sheet: PracticeSheet): string {
  return practiceSheetOpenModePathLabel(resolvePracticeSheetOpenMode(sheet))
}

/** Header while playing a non-vocab Give sheet. */
export function practiceGivePlayHeader(sheet: PracticeSheet): string {
  const kind = practiceFocusKindLabel(sheet.focusKind)
  if (kind) return kind
  return practiceSheetTypeLabel(sheet)
}
