import { sentenceAroundRange } from '@/lib/books/pdf-page-word-pick'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Whole-word match, allowing common page inflections (depends / peered / nervously). */
function wordBoundaryRe(word: string): RegExp {
  const base = escapeRegExp(word.trim())
  return new RegExp(`(?<![\\p{L}\\p{N}])${base}(?:s|es|ed|ing|ly)?(?![\\p{L}\\p{N}])`, 'iu')
}

function startsWithWordRe(word: string): RegExp {
  return new RegExp(`^${escapeRegExp(word)}(?:\\b|[\\s'’”)]|$)`, 'iu')
}

function isUsableExample(sentence: string, word: string): boolean {
  const compact = sentence.replace(/\s+/g, ' ').trim()
  if (!compact) return false
  if (compact.toLowerCase() === word.toLowerCase()) return false
  if (!/\s/.test(compact)) return false
  return wordBoundaryRe(word).test(compact)
}

/** Higher is better. Context-card examples beat headword labels and "What is…?" prompts. */
function scoreExample(sentence: string, word: string): number {
  const compact = sentence.replace(/\s+/g, ' ').trim()
  // Short line-level examples beat long OCR blobs that swallow half the page.
  if (compact.length > 110) return -1000
  let score = compact.length
  if (startsWithWordRe(word).test(compact)) score -= 40
  if (/\?\s*$/.test(compact)) score -= 80
  if (/^[Ww]hat\b|^[Hh]ow\b|^[Ww]hy\b|^[Ww]hich\b/.test(compact)) score -= 40
  if (/[.!]"?\s*$/.test(compact)) score += 25
  const tokens = compact.split(/\s+/).length
  if (tokens >= 5) score += 15
  return score
}

/**
 * Best example sentence on the page that contains `word` as a whole word.
 * Prefers a line / mid-sentence context-card example over prompts and headword labels.
 */
export function findExampleSentenceForWord(pageText: string, word: string): string {
  const needle = word.trim()
  if (!needle || !pageText.trim()) return ''
  const hasWord = wordBoundaryRe(needle)
  let best = ''
  let bestScore = Number.NEGATIVE_INFINITY

  const consider = (raw: string) => {
    if (!isUsableExample(raw, needle)) return
    const compact = raw.replace(/\s+/g, ' ').trim()
    const score = scoreExample(compact, needle)
    if (score > bestScore) {
      best = compact
      bestScore = score
    }
  }

  // Vocab pages are usually one idea per line — score those first.
  for (const rawLine of pageText.split(/\n+/)) consider(rawLine)

  const re = new RegExp(hasWord.source, 'giu')
  let match: RegExpExecArray | null
  while ((match = re.exec(pageText)) !== null) {
    const start = match.index
    const end = start + match[0]!.length
    consider(sentenceAroundRange(pageText, start, end))
  }
  return best
}

/** Join multi-page OCR/plain text, then pick one example sentence per headword. */
export function exampleSentencesForWords(
  pageTexts: readonly string[],
  words: readonly string[],
): Record<string, string> {
  const joined = pageTexts
    .map((t) => t.trim())
    .filter(Boolean)
    .join('\n')
  const out: Record<string, string> = {}
  for (const raw of words) {
    const word = raw.trim()
    if (!word) continue
    const key = word.toLowerCase()
    if (out[key]) continue
    const sentence = findExampleSentenceForWord(joined, word)
    if (sentence) out[key] = sentence
  }
  return out
}
