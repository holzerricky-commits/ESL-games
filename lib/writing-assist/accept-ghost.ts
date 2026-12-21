import type { LastCorrection } from '@/lib/writing-assist/autocorrect'
import type { CorrectionResult } from '@/lib/writing-assist/spell-engine'
import { runTriggerAutocorrect } from '@/lib/writing-assist/trigger-pipeline'

export type GhostAcceptResult = {
  text: string
  caret: number
  last: LastCorrection | null
}

/**
 * Accepting a suggestion behaves like typing the word and then a space, so the student
 * can keep typing the next word immediately:
 *  - at the end of the text: insert the suffix, then run the normal space pipeline
 *    (autocorrect, capitalization) so it matches hand-typed text;
 *  - before an existing space: finish the word and step past that space (no double space);
 *  - before punctuation, a newline, or more word characters: insert only the suffix.
 */
export function planGhostAccept(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  suffix: string,
  suggest: (word: string) => CorrectionResult | null,
): GhostAcceptResult {
  const withSuffix = value.slice(0, selectionStart) + suffix + value.slice(selectionEnd)
  const caret = selectionStart + suffix.length
  const following = withSuffix[caret]

  if (following === undefined) {
    return runTriggerAutocorrect(withSuffix, caret, ' ', suggest)
  }
  if (following === ' ') {
    return { text: withSuffix, caret: caret + 1, last: null }
  }
  return { text: withSuffix, caret, last: null }
}
