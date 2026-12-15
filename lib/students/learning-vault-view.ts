import { vaultWordKey } from '@/lib/lesson-vault/dictionary-form'
import { cardReviewStatus } from '@/lib/lesson-vault/review-status'
import type { LessonVaultCard, LessonVaultReviewStatus } from '@/lib/lesson-vault/types'
import type { StudentWordReviewEntry } from '@/lib/types'

/** Weaker vault status wins when the same word appears in more than one lesson. */
const STATUS_RANK: Record<LessonVaultReviewStatus, number> = {
  unchecked: 0,
  practising: 1,
  learned: 2,
  mastered: 3,
}

export type LearningVaultRow = {
  /** Dictionary / vault key for hide + status updates. */
  wordKey: string
  word: string
  status: LessonVaultReviewStatus
  lessonTitles: string[]
  imageUrl: string
  /** All vault card ids that share this word (Move / Hide updates these). */
  cardIds: string[]
  updatedAt: string
}

export type LearningVaultView = {
  unchecked: LearningVaultRow[]
  practising: LearningVaultRow[]
  learned: LearningVaultRow[]
  mastered: LearningVaultRow[]
  /** Typed Learning words with no matching vault card. */
  addedByYou: StudentWordReviewEntry[]
  /** Words still soft for next-class targets: NOT CHECKED + PRACTISING. */
  practiceWords: string[]
}

function normalizeHidden(hidden: readonly string[]): Set<string> {
  const out = new Set<string>()
  for (const raw of hidden) {
    const key = vaultWordKey(raw) || raw.trim().toLowerCase()
    if (key) out.add(key)
  }
  return out
}

function sortRowsNewestFirst(rows: LearningVaultRow[]): LearningVaultRow[] {
  return [...rows].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.word.localeCompare(b.word),
  )
}

/**
 * One row per vault word across all lessons.
 * Hidden keys drop out. Same word → weakest status; lesson titles collected.
 */
export function buildLearningVaultView(input: {
  cards: readonly LessonVaultCard[]
  hidden?: readonly string[]
  manualEntries?: readonly StudentWordReviewEntry[]
}): LearningVaultView {
  const hidden = normalizeHidden(input.hidden ?? [])
  const byKey = new Map<string, LearningVaultRow>()

  for (const card of input.cards) {
    const wordKey = vaultWordKey(card.word)
    if (!wordKey || hidden.has(wordKey)) continue
    const status = cardReviewStatus(card)
    const existing = byKey.get(wordKey)
    const lessonTitle = card.lessonTitle.trim()
    if (!existing) {
      byKey.set(wordKey, {
        wordKey,
        word: card.word.trim(),
        status,
        lessonTitles: lessonTitle ? [lessonTitle] : [],
        imageUrl: card.imageUrl.trim(),
        cardIds: [card.id],
        updatedAt: card.updatedAt,
      })
      continue
    }
    const nextStatus =
      STATUS_RANK[status] < STATUS_RANK[existing.status] ? status : existing.status
    const titles = [...existing.lessonTitles]
    if (lessonTitle && !titles.some((t) => t.toLowerCase() === lessonTitle.toLowerCase())) {
      titles.push(lessonTitle)
    }
    const preferThis =
      Date.parse(card.updatedAt) >= Date.parse(existing.updatedAt) ||
      (!existing.imageUrl && Boolean(card.imageUrl.trim()))
    byKey.set(wordKey, {
      wordKey,
      word: preferThis ? card.word.trim() || existing.word : existing.word,
      status: nextStatus,
      lessonTitles: titles,
      imageUrl: existing.imageUrl || card.imageUrl.trim(),
      cardIds: existing.cardIds.includes(card.id) ? existing.cardIds : [...existing.cardIds, card.id],
      updatedAt:
        Date.parse(card.updatedAt) >= Date.parse(existing.updatedAt) ? card.updatedAt : existing.updatedAt,
    })
  }

  const rows = sortRowsNewestFirst([...byKey.values()])
  const vaultKeys = new Set(rows.map((row) => row.wordKey))

  const addedByYou: StudentWordReviewEntry[] = []
  for (const entry of input.manualEntries ?? []) {
    const word = entry.word.trim()
    if (!word) continue
    const key = vaultWordKey(word) || word.toLowerCase()
    if (!key || hidden.has(key) || vaultKeys.has(key)) continue
    addedByYou.push(entry)
  }

  const unchecked = rows.filter((row) => row.status === 'unchecked')
  const practising = rows.filter((row) => row.status === 'practising')
  const learned = rows.filter((row) => row.status === 'learned')
  const mastered = rows.filter((row) => row.status === 'mastered')

  return {
    unchecked,
    practising,
    learned,
    mastered,
    addedByYou,
    practiceWords: [...unchecked, ...practising].map((row) => row.word),
  }
}

export type WelcomeSoftWordTile = {
  wordKey: string
  word: string
  status: LessonVaultReviewStatus
  imageUrl: string
  /** Simplified Chinese gloss from LESSON VAULT when present. */
  chinese: string
  /** Source sentence from LESSON VAULT, used for the WELCOME Let’s talk cloze. */
  sentence: string
  /** Optional short English meaning, shown on the enlarged card back. */
  meaning?: string
}

export type WelcomePrepLetterMode = 'none' | 'some'

export type WelcomePrep = {
  wordKeys: string[]
  letterMode: WelcomePrepLetterMode
  showChinese: boolean
}

export function sanitizeWelcomePrep(raw: unknown): WelcomePrep | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const seen = new Set<string>()
  const wordKeys: string[] = []
  if (Array.isArray(o.wordKeys)) {
    for (const item of o.wordKeys) {
      if (typeof item !== 'string') continue
      const key = item.trim()
      if (!key || seen.has(key)) continue
      seen.add(key)
      wordKeys.push(key)
      if (wordKeys.length >= 3) break
    }
  }
  return {
    wordKeys,
    letterMode: o.letterMode === 'none' ? 'none' : 'some',
    showChinese: o.showChinese !== false,
  }
}

export type WelcomeTalkCloze = {
  before: string
  after: string
  word: string
}

export type WelcomeWarmupLessonRef = {
  bookId: string
  unitId: string
  lessonId: string
}

export type WelcomeWarmupClassWindow = {
  startMs: number
  endMs: number
}

/** Profile avatars and empty strings are not vault flashcard art. */
export function welcomeFlashcardImageUrl(raw: string | null | undefined): string {
  const url = (raw ?? '').trim()
  if (!url) return ''
  if (url.includes('/student-avatars/')) return ''
  return url
}

/**
 * Hidden warm-up caption: one `_` per letter, spaces kept so multi-word blanks stay readable.
 * Non-letters (apostrophe, hyphen) stay as themselves.
 */
export function welcomeWarmupLetterBlank(word: string): string {
  const trimmed = word.trim()
  if (!trimmed) return '___'
  let out = ''
  for (const ch of trimmed) {
    if (/\s/.test(ch)) out += ' '
    else if (/[A-Za-z]/.test(ch)) out += '_'
    else out += ch
  }
  return out.includes('_') ? out : '___'
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Split a vault sentence around the card word so WELCOME can show a gold blank. */
export function welcomeTalkCloze(sentence: string, word: string): WelcomeTalkCloze | null {
  const text = sentence.replace(/\s+/g, ' ').trim()
  const target = word.trim()
  if (!text || !target) return null
  const pattern = new RegExp(`(^|[^A-Za-z])(${escapeRegExp(target)})(?![A-Za-z])`, 'i')
  const match = pattern.exec(text)
  if (!match || match.index == null) return null
  const start = match.index + match[1].length
  const matched = match[2] ?? ''
  if (!matched) return null
  return {
    before: text.slice(0, start),
    after: text.slice(start + matched.length),
    word: matched,
  }
}

/** First warm-up card whose vault sentence contains that card’s word. */
export function pickWelcomeTalkCloze(
  tiles: readonly Pick<WelcomeSoftWordTile, 'word' | 'sentence'>[],
): WelcomeTalkCloze | null {
  for (const tile of tiles) {
    const cloze = welcomeTalkCloze(tile.sentence ?? '', tile.word)
    if (cloze) return cloze
  }
  return null
}

function preferWelcomeSentence(next: string, prev: string, word: string, preferNext: boolean): string {
  const a = next.trim()
  const b = prev.trim()
  const aHit = Boolean(welcomeTalkCloze(a, word))
  const bHit = Boolean(welcomeTalkCloze(b, word))
  if (aHit && !bHit) return a
  if (bHit && !aHit) return b
  if (preferNext) return a || b
  return b || a
}

type WelcomeSoftCandidate = WelcomeSoftWordTile & {
  updatedAt: string
  cardIds: string[]
  fromLastClass: boolean
}

function cardMatchesWelcomeLesson(
  card: LessonVaultCard,
  lesson: WelcomeWarmupLessonRef | null | undefined,
): boolean {
  if (!lesson) return false
  return (
    card.bookId === lesson.bookId &&
    card.unitId === lesson.unitId &&
    card.lessonId === lesson.lessonId
  )
}

function cardInWelcomeWindow(
  card: LessonVaultCard,
  window: WelcomeWarmupClassWindow | null | undefined,
): boolean {
  if (!window) return false
  const updated = Date.parse(card.updatedAt)
  const created = Date.parse(card.createdAt)
  const t = Number.isFinite(updated) ? updated : created
  return Number.isFinite(t) && t >= window.startMs && t <= window.endMs
}

function sortWelcomeSoftCandidates(rows: WelcomeSoftCandidate[]): WelcomeSoftCandidate[] {
  return [...rows].sort((a, b) => {
    const pic = Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl))
    if (pic !== 0) return pic
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.word.localeCompare(b.word)
  })
}

/**
 * Soft vault rows for WELCOME flashcards (NOT CHECKED + PRACTISING).
 * Prefers words from the last completed class (lesson pin and/or class time window),
 * pictured cards first, then falls back to other soft vault words. Cap defaults to 3.
 */
export function listWelcomeSoftWordTiles(input: {
  cards: readonly LessonVaultCard[]
  hidden?: readonly string[]
  cap?: number
  lastLesson?: WelcomeWarmupLessonRef | null
  lastClassWindow?: WelcomeWarmupClassWindow | null
}): WelcomeSoftWordTile[] {
  const cap = Math.max(0, input.cap ?? 3)
  if (cap === 0) return []

  const hidden = normalizeHidden(input.hidden ?? [])
  const byKey = new Map<string, WelcomeSoftCandidate>()

  for (const card of input.cards) {
    const wordKey = vaultWordKey(card.word)
    if (!wordKey || hidden.has(wordKey)) continue
    const status = cardReviewStatus(card)
    if (status !== 'unchecked' && status !== 'practising') continue

    const imageUrl = welcomeFlashcardImageUrl(card.imageUrl)
    const chinese = card.chinese.trim()
    const sentence = card.sentence.trim()
    const fromLastClass =
      cardMatchesWelcomeLesson(card, input.lastLesson) ||
      cardInWelcomeWindow(card, input.lastClassWindow)
    const existing = byKey.get(wordKey)
    if (!existing) {
      byKey.set(wordKey, {
        wordKey,
        word: card.word.trim(),
        status,
        imageUrl,
        chinese,
        sentence,
        updatedAt: card.updatedAt,
        cardIds: [card.id],
        fromLastClass,
      })
      continue
    }

    const nextStatus =
      STATUS_RANK[status] < STATUS_RANK[existing.status] ? status : existing.status
    const preferThis =
      Date.parse(card.updatedAt) >= Date.parse(existing.updatedAt) ||
      (!existing.imageUrl && Boolean(imageUrl))
    const mergedWord = preferThis ? card.word.trim() || existing.word : existing.word
    byKey.set(wordKey, {
      wordKey,
      word: mergedWord,
      status: nextStatus,
      imageUrl: existing.imageUrl || imageUrl,
      chinese: existing.chinese || chinese,
      sentence: preferWelcomeSentence(sentence, existing.sentence, mergedWord, preferThis),
      updatedAt:
        Date.parse(card.updatedAt) >= Date.parse(existing.updatedAt)
          ? card.updatedAt
          : existing.updatedAt,
      cardIds: existing.cardIds.includes(card.id)
        ? existing.cardIds
        : [...existing.cardIds, card.id],
      fromLastClass: existing.fromLastClass || fromLastClass,
    })
  }

  const soft = [...byKey.values()]
  const fromLast = soft.filter((row) => row.fromLastClass)
  const pool = fromLast.length > 0 ? fromLast : soft

  return sortWelcomeSoftCandidates(pool)
    .slice(0, cap)
    .map(({ wordKey, word, status, imageUrl, chinese, sentence }) => ({
      wordKey,
      word,
      status,
      imageUrl,
      chinese,
      sentence,
      meaning: welcomeMeaningForWord(input.cards, wordKey),
    }))
}

function welcomeMeaningForWord(cards: readonly LessonVaultCard[], wordKey: string): string {
  let meaning = ''
  let newest = -1
  for (const card of cards) {
    if (vaultWordKey(card.word) !== wordKey) continue
    const text = card.meaning.trim()
    if (!text) continue
    const t = Date.parse(card.updatedAt) || 0
    if (t >= newest) {
      meaning = text
      newest = t
    }
  }
  return meaning
}

/** Every non-hidden vault word, one tile per word, for PREPARE card swaps. */
export function listWelcomeVaultWordTiles(input: {
  cards: readonly LessonVaultCard[]
  hidden?: readonly string[]
}): WelcomeSoftWordTile[] {
  const hidden = normalizeHidden(input.hidden ?? [])
  const byKey = new Map<string, WelcomeSoftWordTile & { updatedAt: string }>()
  for (const card of input.cards) {
    const wordKey = vaultWordKey(card.word)
    if (!wordKey || hidden.has(wordKey)) continue
    const imageUrl = welcomeFlashcardImageUrl(card.imageUrl)
    const existing = byKey.get(wordKey)
    const updatedAt = card.updatedAt
    if (!existing) {
      byKey.set(wordKey, {
        wordKey,
        word: card.word.trim(),
        status: cardReviewStatus(card),
        imageUrl,
        chinese: card.chinese.trim(),
        sentence: card.sentence.trim(),
        meaning: card.meaning.trim(),
        updatedAt,
      })
      continue
    }
    const preferThis = Date.parse(updatedAt) >= Date.parse(existing.updatedAt) || (!existing.imageUrl && Boolean(imageUrl))
    byKey.set(wordKey, {
      wordKey,
      word: preferThis ? card.word.trim() || existing.word : existing.word,
      status: existing.status,
      imageUrl: existing.imageUrl || imageUrl,
      chinese: existing.chinese || card.chinese.trim(),
      sentence: existing.sentence || card.sentence.trim(),
      meaning: existing.meaning || card.meaning.trim(),
      updatedAt: preferThis ? updatedAt : existing.updatedAt,
    })
  }
  return [...byKey.values()]
    .sort((a, b) => a.word.localeCompare(b.word))
    .map(({ updatedAt: _updatedAt, ...tile }) => tile)
}

/** Prepared card keys when saved; otherwise the automatic last-class tiles. */
export function resolveWelcomePrepTiles(input: {
  prep?: WelcomePrep | null
  automatic: readonly WelcomeSoftWordTile[]
  vault: readonly WelcomeSoftWordTile[]
}): WelcomeSoftWordTile[] {
  const keys = input.prep?.wordKeys ?? []
  if (keys.length === 0) return [...input.automatic]
  const byKey = new Map(input.vault.map((tile) => [tile.wordKey, tile]))
  const picked: WelcomeSoftWordTile[] = []
  for (const key of keys) {
    const tile = byKey.get(key)
    if (tile) picked.push(tile)
  }
  return picked.length > 0 ? picked : [...input.automatic]
}

/** Soft vault words for WELCOME / wrap string lists. */
export function listWelcomeSoftWords(input: {
  cards: readonly LessonVaultCard[]
  hidden?: readonly string[]
  cap?: number
  lastLesson?: WelcomeWarmupLessonRef | null
  lastClassWindow?: WelcomeWarmupClassWindow | null
}): string[] {
  return listWelcomeSoftWordTiles(input).map((tile) => tile.word)
}

/** Next status when teacher taps Move on LEARNING (never jumps to MASTERED from here). */
export function learningMoveStatus(current: LessonVaultReviewStatus): LessonVaultReviewStatus {
  if (current === 'unchecked' || current === 'practising') return 'learned'
  return 'practising'
}

export function learningStatusLabel(status: LessonVaultReviewStatus): string {
  if (status === 'unchecked') return 'Not checked'
  if (status === 'practising') return 'Practising'
  if (status === 'learned') return 'Learned'
  return 'Mastered'
}
